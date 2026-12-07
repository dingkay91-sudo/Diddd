"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Bot, ImagePlus, Loader2, Square, Wrench, X } from "lucide-react";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { resizeImage } from "@/lib/image-resize";
import type { ChatEvent } from "@/lib/ai/events";
import type { ToolActivity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProposalCard, type ProposalView } from "./proposal-card";

type Msg = { id: string; role: "user" | "assistant"; content: string; tool_activity: ToolActivity[]; proposals?: ProposalView[]; error?: string };

const SUGGESTIONS = [
  "Give me an update on all my clients.",
  "What should I work on today?",
  "Which campaigns are wasting money right now?",
  "Why are we getting clicks but no purchases?",
  "What have we tried already, and what worked?",
  "Is each client progressing towards their objective?",
];

const CLIENT_SUGGESTIONS = [
  "Analyze this client's campaigns.",
  "Should I increase the budget?",
  "What is causing the high cost per acquisition?",
  "Which creatives should I test next?",
  "What should I do next for this client?",
  "Generate this client's weekly report.",
];

export function Chat({
  conversationId,
  initialMessages,
  initialProposals,
  clientId,
  campaignId,
  focusLabel,
  aiConfigured,
}: {
  conversationId: string | null;
  initialMessages: Msg[];
  initialProposals: ProposalView[];
  clientId?: string;
  campaignId?: string;
  focusLabel?: string;
  aiConfigured: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [orphanProposals] = useState(initialProposals);
  const [input, setInput] = useState("");
  const [images, setImages] = useState<{ media_type: "image/jpeg" | "image/png"; data: string; previewUrl: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  async function addImages(files: FileList | null) {
    if (!files) return;
    const next = [...images];
    for (const f of Array.from(files).slice(0, 3 - images.length)) {
      if (!f.type.startsWith("image/")) continue;
      try {
        next.push(await resizeImage(f));
      } catch {
        /* ignore unreadable image */
      }
    }
    setImages(next);
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    const sentImages = images;
    setImages([]);
    const userMsg: Msg = { id: `u-${Date.now()}`, role: "user", content: message + (sentImages.length ? `\n\n[${sentImages.length} image${sentImages.length > 1 ? "s" : ""} attached]` : ""), tool_activity: [] };
    const asstId = `a-${Date.now()}`;
    setMessages((m) => [...m, userMsg, { id: asstId, role: "assistant", content: "", tool_activity: [], proposals: [] }]);
    setBusy(true);
    setStatus("Thinking…");
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let newConversation: string | null = null;
    const patch = (fn: (m: Msg) => Msg) => setMessages((ms) => ms.map((m) => (m.id === asstId ? fn(m) : m)));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: conversationId ?? undefined,
          message,
          clientId,
          campaignId,
          images: sentImages.map(({ media_type, data }) => ({ media_type, data })),
        }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
        patch((m) => ({ ...m, error: err.error ?? "Request failed" }));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as ChatEvent;
          if (ev.type === "conversation" && !conversationId) newConversation = ev.id;
          else if (ev.type === "text") {
            setStatus(null);
            patch((m) => ({ ...m, content: m.content + ev.delta }));
          } else if (ev.type === "tool") {
            setStatus(`${ev.label}…`);
            patch((m) => ({ ...m, tool_activity: [...m.tool_activity, { name: ev.name, label: ev.label }] }));
          } else if (ev.type === "proposal") {
            patch((m) => ({ ...m, proposals: [...(m.proposals ?? []), { ...ev.proposal, status: "pending" }] }));
          } else if (ev.type === "error") {
            patch((m) => ({ ...m, error: ev.message }));
          }
        }
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) patch((m) => ({ ...m, error: "Connection lost. Try again." }));
    } finally {
      setBusy(false);
      setStatus(null);
      abortRef.current = null;
      if (newConversation) {
        const qs = new URLSearchParams({ c: newConversation });
        if (clientId) qs.set("client", clientId);
        router.replace(`/assistant?${qs.toString()}`);
      } else router.refresh();
    }
  }

  const empty = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-4">
        {empty ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center pt-8 text-center sm:pt-16">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand/10 text-brand"><Bot className="h-6 w-6" /></div>
            <h2 className="text-lg font-semibold text-navy">{focusLabel ? `Ask about ${focusLabel}` : "Your media buying strategist"}</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Reads your clients, campaigns, performance history and journal before answering. It never changes live campaigns, and anything it wants to save waits for your approval.
            </p>
            {!aiConfigured && (
              <p className="mt-4 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">No AI key is set on the server (GEMINI_API_KEY or ANTHROPIC_API_KEY). The assistant is unavailable until one is.</p>
            )}
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {(clientId ? CLIENT_SUGGESTIONS : SUGGESTIONS).map((s) => (
                <button key={s} disabled={!aiConfigured} onClick={() => send(s)} className="rounded-lg border border-border bg-white px-3 py-2.5 text-left text-sm text-foreground transition-colors hover:border-brand/40 hover:bg-brand/5 disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
            {orphanProposals.length > 0 && (
              <div className="mt-8 w-full space-y-2 text-left">
                {orphanProposals.map((p) => <ProposalCard key={p.id} proposal={p} />)}
              </div>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 pt-2">
            {messages.map((m) => (
              <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                {m.role === "user" ? (
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-navy px-4 py-2.5 text-sm text-white">{m.content}</div>
                ) : (
                  <div className="w-full space-y-3">
                    {m.tool_activity.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {dedupe(m.tool_activity).map((t) => (
                          <span key={t.label} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                            <Wrench className="h-3 w-3" /> {t.label}
                          </span>
                        ))}
                      </div>
                    )}
                    {m.content && <div className="rounded-2xl rounded-bl-md border border-border bg-white px-4 py-3"><Markdown>{m.content}</Markdown></div>}
                    {m.proposals?.map((p) => <ProposalCard key={p.id} proposal={p} />)}
                    {m.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{m.error}</p>}
                  </div>
                )}
              </div>
            ))}
            {orphanProposals.map((p) => <ProposalCard key={p.id} proposal={p} />)}
            {status && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {status}</div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <form
        className="mx-auto w-full max-w-3xl"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        {images.length > 0 && (
          <div className="mb-2 flex gap-2">
            {images.map((img, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.previewUrl} alt="Attachment" className="h-14 w-14 rounded-md border border-border object-cover" />
                <button type="button" aria-label="Remove image" onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute -right-1.5 -top-1.5 rounded-full bg-navy p-0.5 text-white">
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 rounded-xl border border-border bg-white p-2 shadow-sm focus-within:border-brand/50">
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addImages(e.target.files); e.target.value = ""; }} />
          <Button type="button" variant="ghost" size="icon" aria-label="Attach screenshot" disabled={busy || images.length >= 3} onClick={() => fileRef.current?.click()}>
            <ImagePlus />
          </Button>
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder={aiConfigured ? "Ask about a client, a campaign, or what to do today…" : "AI is not configured"}
            disabled={!aiConfigured}
            rows={1}
            className="max-h-40 min-h-[40px] resize-none border-0 shadow-none focus-visible:ring-0"
          />
          {busy ? (
            <Button type="button" size="icon" variant="outline" aria-label="Stop" onClick={() => abortRef.current?.abort()}><Square /></Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Send" disabled={!input.trim() || !aiConfigured}><ArrowUp /></Button>
          )}
        </div>
        <p className="mt-1.5 text-center text-[11px] text-muted-foreground">Enter to send · Shift+Enter for a new line · AI can be wrong — check numbers against your ad platform.</p>
      </form>
    </div>
  );
}

function dedupe(a: ToolActivity[]) {
  const seen = new Set<string>();
  return a.filter((t) => (seen.has(t.label) ? false : (seen.add(t.label), true)));
}
