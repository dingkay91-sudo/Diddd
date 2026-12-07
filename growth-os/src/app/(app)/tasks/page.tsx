import Link from "next/link";
import { Bell, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TaskList } from "@/components/shared/task-list";
import { TaskDialog } from "@/components/shared/forms";
import { ActionButton } from "@/components/shared/row-actions";
import { ProposalCard } from "@/components/assistant/proposal-card";
import { setFollowUpDone } from "@/lib/actions/journal";
import { setNextFollowUp } from "@/lib/actions/clients";
import { clientOptions, listTasks, openFollowUps, pendingProposals } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import { addDays } from "@/lib/metrics";
import { cn, formatDate, todayISO } from "@/lib/utils";

export const metadata = { title: "Tasks & Follow-ups" };

const VIEWS = [["open", "Open"], ["today", "Due today"], ["overdue", "Overdue"], ["week", "Next 7 days"], ["blocked", "Blocked"], ["completed", "Completed"]] as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; client?: string }> }) {
  const sp = await searchParams;
  const view = VIEWS.find(([v]) => v === sp.view)?.[0] ?? "open";
  const { supabase } = await requireUser();
  const today = todayISO();
  const [all, clients, followUps, proposals, campaigns, clientFollowUps] = await Promise.all([
    listTasks(supabase, { clientId: sp.client, includeCompleted: view === "completed", status: view === "completed" ? ["completed"] : view === "blocked" ? ["blocked"] : undefined }),
    clientOptions(supabase),
    openFollowUps(supabase),
    pendingProposals(supabase),
    supabase.from("campaigns").select("id, name").order("name"),
    supabase.from("clients").select("id, client_name, next_follow_up").is("archived_at", null).not("next_follow_up", "is", null).lte("next_follow_up", addDays(today, 7)).order("next_follow_up"),
  ]);
  const tasks = all.filter((t) => {
    if (view === "today") return t.due_date === today;
    if (view === "overdue") return !!t.due_date && t.due_date < today;
    if (view === "week") return !!t.due_date && t.due_date >= today && t.due_date <= addDays(today, 7);
    return true;
  });
  const opts = clients.map((c) => ({ id: c.id, name: c.client_name }));
  const campOpts = campaigns.data ?? [];
  const clientNames = new Map(clients.map((c) => [c.id, c.client_name]));
  const qs = (patch: Record<string, string>) => `/tasks?${new URLSearchParams({ ...(sp as Record<string, string>), ...patch }).toString()}`;

  return (
    <>
      <PageHeader title="Tasks & Follow-ups" description="Your commitments, follow-ups and AI suggestions awaiting approval." actions={<TaskDialog clients={opts} campaigns={campOpts} defaultClientId={sp.client} />} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1">
              {VIEWS.map(([v, l]) => (
                <Link key={v} href={qs({ view: v })} className={cn("rounded-md border px-2.5 py-1 text-xs", v === view ? "border-brand bg-brand/10 text-brand" : "border-border bg-white text-muted-foreground hover:text-navy")}>{l}</Link>
              ))}
            </div>
            <form className="ml-auto">
              <input type="hidden" name="view" value={view} />
              <select name="client" defaultValue={sp.client ?? ""} className="h-8 rounded-md border border-border bg-white px-2 text-xs" aria-label="Filter by client">
                <option value="">All clients</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.client_name}</option>)}
              </select>
              <button className="ml-1 h-8 rounded-md border border-border bg-white px-2 text-xs">Apply</button>
            </form>
          </div>
          <TaskList tasks={tasks} today={today} clients={opts} campaigns={campOpts} emptyText={view === "open" ? "No open tasks. Add one, or ask the assistant what to work on." : "Nothing in this view."} />
        </div>

        <div className="space-y-6">
          {proposals.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand" /> Awaiting your approval <Badge variant="warning">{proposals.length}</Badge></CardTitle>
                <CardDescription>Suggested by the AI assistant. Nothing is saved until you approve.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {proposals.map((p) => (
                  <ProposalCard key={p.id} proposal={{ id: p.id, kind: p.kind, summary: p.summary, payload: p.payload, status: p.status }} clientName={typeof p.payload.client_id === "string" ? clientNames.get(p.payload.client_id) : undefined} />
                ))}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Bell className="h-4 w-4 text-brand" /> Follow-ups</CardTitle>
              <CardDescription>Client check-ins due within 7 days and communications needing a reply.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(clientFollowUps.data ?? []).length === 0 && followUps.length === 0 && <p className="text-sm text-muted-foreground">No follow-ups due.</p>}
              {(clientFollowUps.data ?? []).map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-2 border-b border-border pb-3 last:border-0">
                  <div>
                    <Link href={`/clients/${c.id}`} className="text-sm font-medium text-navy hover:text-brand">{c.client_name}</Link>
                    <p className={cn("text-xs", c.next_follow_up! < today ? "font-medium text-destructive" : c.next_follow_up === today ? "font-medium text-warning" : "text-muted-foreground")}>
                      Check-in {c.next_follow_up! < today ? "overdue since" : "due"} {formatDate(c.next_follow_up)}
                    </p>
                  </div>
                  <ActionButton size="sm" variant="outline" action={setNextFollowUp.bind(null, c.id, null)}>Done</ActionButton>
                </div>
              ))}
              {followUps.map((f) => (
                <div key={f.id} className="flex items-start justify-between gap-2 border-b border-border pb-3 last:border-0">
                  <div className="min-w-0">
                    <Link href={`/clients/${f.client_id}?tab=communications`} className="text-sm font-medium text-navy hover:text-brand">{f.clients?.client_name}</Link>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{f.summary}</p>
                    <p className={cn("text-xs", f.follow_up_date && f.follow_up_date < today ? "font-medium text-destructive" : "text-muted-foreground")}>{f.follow_up_date ? `By ${formatDate(f.follow_up_date)}` : "No date set"}</p>
                  </div>
                  <ActionButton size="sm" variant="outline" action={setFollowUpDone.bind(null, f.id, true)}>Done</ActionButton>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
