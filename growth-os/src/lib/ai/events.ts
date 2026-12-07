/** Newline-delimited JSON events streamed by /api/chat. */
export type ChatEvent =
  | { type: "conversation"; id: string }
  | { type: "text"; delta: string }
  | { type: "tool"; name: string; label: string }
  | { type: "proposal"; proposal: { id: string; kind: string; summary: string; payload: Record<string, unknown> } }
  | { type: "done"; messageId: string | null }
  | { type: "error"; message: string };
