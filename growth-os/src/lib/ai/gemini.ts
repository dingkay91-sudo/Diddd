import "server-only";
import { z } from "zod";
import type { ImageInput } from "./images";

/**
 * Google Gemini, used when no Anthropic key is set (or AI_PROVIDER=gemini).
 * Talks to Gemini's OpenAI-compatible endpoint with plain fetch, so no extra
 * dependency is needed. The free tier works without billing.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

export class GeminiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// ---- OpenAI-style message shapes (only what we use) ------------------------
type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export interface GeminiToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
  [extra: string]: unknown; // e.g. extra_content.google.thought_signature — passed back untouched
}
export type GeminiMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string | ContentPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: GeminiToolCall[]; [extra: string]: unknown }
  | { role: "tool"; tool_call_id: string; content: string };

export interface GeminiTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export function userContent(text: string, images: ImageInput[] = []): ContentPart[] {
  return [
    ...images.map((img) => ({ type: "image_url" as const, image_url: { url: `data:${img.media_type};base64,${img.data}` } })),
    { type: "text" as const, text },
  ];
}

/** Remove JSON-schema keywords Gemini's schema subset rejects. */
export function cleanSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(cleanSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "additionalProperties" || k === "$schema" || k === "eager_input_streaming") continue;
    out[k] = cleanSchema(v);
  }
  return out;
}

/** Convert Anthropic-style tool definitions to OpenAI function tools. */
export function toGeminiTools(tools: { name: string; description?: string; input_schema: unknown }[]): GeminiTool[] {
  return tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description ?? "", parameters: cleanSchema(t.input_schema) as Record<string, unknown> },
  }));
}

async function chatCompletion(body: Record<string, unknown>, signal?: AbortSignal) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError(401, "GEMINI_API_KEY is not set.");
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: GEMINI_MODEL, ...body }),
      signal,
    });
    if (res.ok) {
      const json = (await res.json()) as { choices?: { message: GeminiMessage & { role: "assistant" }; finish_reason?: string }[] };
      const choice = json.choices?.[0];
      if (!choice) throw new GeminiError(502, "Gemini returned an empty response.");
      return choice;
    }
    const text = await res.text().catch(() => "");
    lastErr = new GeminiError(res.status, text.slice(0, 500));
    // Retry briefly on rate limits and server errors.
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  throw lastErr;
}

/** One assistant turn, optionally with tools. */
export function geminiTurn(messages: GeminiMessage[], tools: GeminiTool[] | undefined, signal?: AbortSignal) {
  return chatCompletion({ messages, ...(tools?.length ? { tools, tool_choice: "auto" } : {}) }, signal);
}

/**
 * Structured output: asks Gemini for JSON matching `schema`, then validates it.
 * Returns null when the answer can't be parsed into the schema.
 */
export async function geminiParse<T>(opts: { system: string; text: string; images?: ImageInput[]; schema: z.ZodType<T>; name: string }): Promise<T | null> {
  const jsonSchema = cleanSchema(z.toJSONSchema(opts.schema, { target: "openapi-3.0" }));
  const choice = await chatCompletion({
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: userContent(opts.text, opts.images) },
    ],
    response_format: { type: "json_schema", json_schema: { name: opts.name, schema: jsonSchema } },
  });
  const raw = typeof choice.message.content === "string" ? choice.message.content : "";
  const json = raw.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  try {
    const parsed = opts.schema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function geminiErrorMessage(err: GeminiError): string {
  if (err.status === 400 && /api key/i.test(err.message)) return "The Gemini API key is invalid. Check GEMINI_API_KEY.";
  if (err.status === 401 || err.status === 403) return "The Gemini API key is invalid or not allowed. Check GEMINI_API_KEY.";
  if (err.status === 404) return `The Gemini model "${GEMINI_MODEL}" was not found. Check GEMINI_MODEL.`;
  if (err.status === 429) return "Gemini's free-tier limit was reached. Wait a minute (or until tomorrow for the daily limit) and try again.";
  if (err.status >= 500) return "Gemini is having trouble right now. Try again shortly.";
  return `The AI request was rejected (${err.status}).`;
}
