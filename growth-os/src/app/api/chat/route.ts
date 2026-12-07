import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { getUserOrNull } from "@/lib/supabase/server";
import { AI_NOT_CONFIGURED, FALLBACK, MODEL, aiErrorMessage, aiProvider, getAnthropic, isAiConfigured } from "@/lib/ai/client";
import { type GeminiMessage, geminiTurn, toGeminiTools, userContent } from "@/lib/ai/gemini";
import { ASSISTANT_SYSTEM } from "@/lib/ai/prompts";
import { TOOLS, TOOL_LABELS, executeTool } from "@/lib/ai/tools";
import { ImageInput } from "@/lib/ai/images";
import type { ToolActivity } from "@/lib/types";
import type { ChatEvent } from "@/lib/ai/events";
import { todayISO } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 300;

const Body = z.object({
  conversationId: z.uuid().optional(),
  message: z.string().trim().min(1).max(20000),
  clientId: z.uuid().optional(),
  campaignId: z.uuid().optional(),
  images: z.array(ImageInput).max(3).optional(),
});

const MAX_ITERATIONS = 12;
const HISTORY_LIMIT = 40;

export async function POST(req: Request) {
  const ctx = await getUserOrNull();
  if (!ctx) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAiConfigured()) return Response.json({ error: AI_NOT_CONFIGURED }, { status: 503 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  const body = parsed.data;
  const sb = ctx.supabase;
  const today = todayISO();

  // ---- Conversation & history ---------------------------------------------
  let conversationId = body.conversationId;
  if (conversationId) {
    const { data } = await sb.from("chat_conversations").select("id").eq("id", conversationId).maybeSingle();
    if (!data) return Response.json({ error: "Conversation not found" }, { status: 404 });
  } else {
    const { data, error } = await sb
      .from("chat_conversations")
      .insert({ title: body.message.slice(0, 80), client_id: body.clientId ?? null })
      .select("id")
      .single();
    if (error) return Response.json({ error: error.message }, { status: 500 });
    conversationId = data.id;
  }

  const { data: history } = await sb
    .from("chat_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);

  const imageNote = body.images?.length ? `\n\n[${body.images.length} image${body.images.length > 1 ? "s" : ""} attached]` : "";
  await sb.from("chat_messages").insert({ conversation_id: conversationId, role: "user", content: body.message + imageNote });

  const priorTurns = (history ?? [])
    .reverse()
    .filter((m) => m.content.trim().length > 0)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  while (priorTurns.length && priorTurns[0].role !== "user") priorTurns.shift();
  const messages: Anthropic.Beta.BetaMessageParam[] = [...priorTurns];
  messages.push({
    role: "user",
    content: [
      ...(body.images ?? []).map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.media_type, data: img.data } })),
      { type: "text" as const, text: body.message },
    ],
  });

  // ---- Per-request context (after the cached prefix) -----------------------
  const { data: directory } = await sb.from("clients").select("id, client_name, status, archived_at").order("client_name");
  let focus = "";
  if (body.clientId) {
    const c = directory?.find((d) => d.id === body.clientId);
    if (c) focus += `\nThe user opened this chat from client "${c.client_name}" (client_id ${c.id}).`;
  }
  if (body.campaignId) {
    const { data: k } = await sb.from("campaigns").select("id, name").eq("id", body.campaignId).maybeSingle();
    if (k) focus += `\nThey are looking at campaign "${k.name}" (campaign_id ${k.id}).`;
  }
  const dynamicContext = [
    `Today is ${today}.`,
    `Client directory (id · name · status): ${
      directory?.length
        ? directory.map((d) => `${d.id} · ${d.client_name} · ${d.archived_at ? "archived" : d.status}`).join("; ")
        : "no clients have been added yet"
    }.`,
    focus.trim(),
  ]
    .filter(Boolean)
    .join("\n");

  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: ASSISTANT_SYSTEM, cache_control: { type: "ephemeral" } },
    { type: "text", text: dynamicContext },
  ];

  const provider = aiProvider();
  const encoder = new TextEncoder();
  const toolCtx = { ...ctx, today, conversationId: conversationId! };

  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: ChatEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      let assistantText = "";
      const activity: ToolActivity[] = [];
      send({ type: "conversation", id: conversationId! });

      try {
        if (provider === "gemini") {
          // ---- Gemini: same tools, non-streaming turns -----------------------
          const gMessages: GeminiMessage[] = [
            { role: "system", content: `${ASSISTANT_SYSTEM}\n\n${dynamicContext}` },
            ...priorTurns,
            { role: "user", content: userContent(body.message, body.images) },
          ];
          const gTools = toGeminiTools(TOOLS);
          for (let i = 0; i < MAX_ITERATIONS; i++) {
            const choice = await geminiTurn(gMessages, gTools, req.signal);
            const msg = choice.message;
            const text = typeof msg.content === "string" ? msg.content : "";
            if (text.trim()) {
              const delta = assistantText && !assistantText.endsWith("\n") ? `\n\n${text}` : text;
              assistantText += delta;
              send({ type: "text", delta });
            }
            const calls = msg.tool_calls ?? [];
            if (calls.length === 0) {
              if (choice.finish_reason === "length") send({ type: "error", message: "The response was cut off. Try a narrower question." });
              break;
            }
            gMessages.push(msg);
            for (const call of calls) {
              const label = TOOL_LABELS[call.function.name] ?? call.function.name;
              send({ type: "tool", name: call.function.name, label });
              activity.push({ name: call.function.name, label });
              let input: unknown = {};
              try {
                input = call.function.arguments ? JSON.parse(call.function.arguments) : {};
              } catch {
                input = {};
              }
              const out = await executeTool(call.function.name, input, toolCtx);
              if (out.proposal) send({ type: "proposal", proposal: out.proposal });
              gMessages.push({ role: "tool", tool_call_id: call.id, content: out.isError ? `Error: ${out.content}` : out.content });
            }
            if (i === MAX_ITERATIONS - 1) send({ type: "error", message: "Stopped after many steps. Ask a follow-up to continue." });
          }
        } else {
        const anthropic = getAnthropic();
        let retries = 0;
        for (let i = 0; i < MAX_ITERATIONS; i++) {
          let separated = assistantText.length === 0;
          const s = anthropic.beta.messages.stream(
            {
              model: MODEL,
              max_tokens: 32000,
              system,
              tools: TOOLS,
              messages,
              thinking: { type: "adaptive" },
              output_config: { effort: "high" },
              ...FALLBACK,
            },
            { signal: req.signal },
          );
          s.on("text", (delta) => {
            if (!separated) {
              separated = true;
              if (!assistantText.endsWith("\n")) {
                assistantText += "\n\n";
                send({ type: "text", delta: "\n\n" });
              }
            }
            assistantText += delta;
            send({ type: "text", delta });
          });

          let msg: Anthropic.Beta.BetaMessage;
          try {
            msg = await s.finalMessage();
            retries = 0;
          } catch (e) {
            // Unparseable tool input or a dropped connection: re-issue the turn (capped).
            if (e instanceof Anthropic.APIError || req.signal.aborted || retries++ >= 2) throw e;
            continue;
          }

          if (msg.stop_reason === "refusal") {
            const note = "\n\nI can't help with that request as phrased. Try rephrasing it around your campaign data.";
            assistantText += note;
            send({ type: "text", delta: note });
            break;
          }
          if (msg.stop_reason === "pause_turn") {
            messages.push({ role: "assistant", content: msg.content as Anthropic.Beta.BetaContentBlockParam[] });
            continue;
          }
          const toolUses = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
          if (toolUses.length === 0) break;
          if (msg.stop_reason === "max_tokens") {
            send({ type: "error", message: "The response was cut off. Try a narrower question." });
            break;
          }

          messages.push({ role: "assistant", content: msg.content as Anthropic.Beta.BetaContentBlockParam[] });
          const results = await Promise.all(
            toolUses.map(async (tu) => {
              const label = TOOL_LABELS[tu.name] ?? tu.name;
              send({ type: "tool", name: tu.name, label });
              activity.push({ name: tu.name, label });
              const out = await executeTool(tu.name, tu.input, toolCtx);
              if (out.proposal) send({ type: "proposal", proposal: out.proposal });
              return { type: "tool_result" as const, tool_use_id: tu.id, content: out.content, ...(out.isError ? { is_error: true } : {}) };
            }),
          );
          messages.push({ role: "user", content: results });
          if (i === MAX_ITERATIONS - 1) send({ type: "error", message: "Stopped after many steps. Ask a follow-up to continue." });
        }
        }
      } catch (e) {
        if (!req.signal.aborted) {
          console.error("[chat]", e);
          send({ type: "error", message: aiErrorMessage(e) });
        }
      }

      let messageId: string | null = null;
      if (assistantText.trim() || activity.length) {
        const { data } = await sb
          .from("chat_messages")
          .insert({ conversation_id: conversationId, role: "assistant", content: assistantText.trim(), tool_activity: activity })
          .select("id")
          .single();
        messageId = data?.id ?? null;
      }
      await sb.from("chat_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId!);
      try {
        send({ type: "done", messageId });
        controller.close();
      } catch {
        // client went away
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
