import Link from "next/link";
import { MessageSquarePlus } from "lucide-react";
import { Chat } from "@/components/assistant/chat";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/shared/row-actions";
import { deleteConversation } from "@/lib/actions/chat";
import { listConversations, pendingProposals } from "@/lib/data";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/supabase/server";
import type { ChatMessage } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

export const metadata = { title: "AI Assistant" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string; client?: string; campaign?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const conversations = await listConversations(supabase);
  const active = sp.c && conversations.find((c) => c.id === sp.c) ? sp.c : null;

  let messages: ChatMessage[] = [];
  let proposals: Awaited<ReturnType<typeof pendingProposals>> = [];
  if (active) {
    const { data } = await supabase.from("chat_messages").select("*").eq("conversation_id", active).order("created_at");
    messages = (data ?? []) as ChatMessage[];
    proposals = await pendingProposals(supabase, active);
  }
  // Attach each proposal to the assistant reply that produced it.
  const assistantMsgs = messages.filter((m) => m.role === "assistant");
  const byMessage = new Map<string, typeof proposals>();
  const orphans: typeof proposals = [];
  for (const p of proposals) {
    const owner = assistantMsgs.find((m) => m.created_at >= p.created_at);
    if (owner) byMessage.set(owner.id, [...(byMessage.get(owner.id) ?? []), p]);
    else orphans.push(p);
  }

  const activeConv = conversations.find((c) => c.id === active);
  const clientId = sp.client ?? activeConv?.client_id ?? undefined;
  let focusLabel: string | undefined;
  if (clientId) {
    const { data } = await supabase.from("clients").select("client_name").eq("id", clientId).maybeSingle();
    focusLabel = data?.client_name;
  }

  return (
    <div className="-my-6 flex h-[calc(100dvh-3.5rem)] gap-6 py-4 lg:-my-8 lg:h-dvh lg:py-6">
      <aside className="hidden w-64 shrink-0 flex-col gap-3 md:flex">
        <Button asChild>
          <Link href={clientId && !active ? `/assistant?client=${clientId}` : "/assistant"}><MessageSquarePlus /> New conversation</Link>
        </Button>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {conversations.length === 0 && <p className="px-2 text-xs text-muted-foreground">No conversations yet.</p>}
          {conversations.map((c) => (
            <div key={c.id} className={cn("group flex items-center rounded-lg", c.id === active ? "bg-white shadow-sm ring-1 ring-border" : "hover:bg-white/60")}>
              <Link href={`/assistant?c=${c.id}`} className="min-w-0 flex-1 px-3 py-2">
                <p className="truncate text-sm text-navy">{c.title}</p>
                <p className="truncate text-[11px] text-muted-foreground">{c.clients?.client_name ? `${c.clients.client_name} · ` : ""}{formatDate(c.updated_at)}</p>
              </Link>
              <div className="opacity-0 group-hover:opacity-100">
                <DeleteButton action={deleteConversation.bind(null, c.id)} what="conversation" />
              </div>
            </div>
          ))}
        </div>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-navy">{activeConv?.title ?? "AI Assistant"}</h1>
            {focusLabel && <p className="text-xs text-muted-foreground">Focused on {focusLabel}</p>}
          </div>
          <Button asChild variant="outline" size="sm" className="md:hidden"><Link href="/assistant">New</Link></Button>
        </div>
        <Chat
          key={active ?? `new-${clientId ?? ""}`}
          conversationId={active}
          clientId={clientId}
          campaignId={sp.campaign}
          focusLabel={focusLabel}
          aiConfigured={isAiConfigured()}
          initialProposals={orphans}
          initialMessages={messages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            tool_activity: m.tool_activity ?? [],
            proposals: byMessage.get(m.id)?.map((p) => ({ id: p.id, kind: p.kind, summary: p.summary, payload: p.payload, status: p.status, error: p.error })),
          }))}
        />
      </section>
    </div>
  );
}
