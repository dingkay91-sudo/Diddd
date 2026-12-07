"use client";
import { useState, useTransition } from "react";
import { Check, Loader2, ShieldCheck, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { approveProposal, rejectProposal } from "@/lib/actions/proposals";

const KIND_LABEL: Record<string, string> = {
  create_task: "New task",
  recommendation: "New recommendation",
  journal_entry: "Journal entry",
  journal_result: "Journal result",
  create_objective: "New objective",
  update_client: "Client record update",
  log_communication: "Communication log",
  update_recommendation_status: "Recommendation status",
};

const FIELD_LABEL: Record<string, string> = {
  title: "Title", description: "Description", priority: "Priority", due_date: "Due", category: "Category",
  problem: "Problem", evidence: "Evidence", likely_cause: "Likely cause", recommended_action: "Action", rationale: "Why",
  expected_outcome: "Expected outcome", metric_to_monitor: "Monitor", review_timeframe: "Review in",
  decision_date: "Date", change_type: "Change type", is_test: "Test", what_changed: "What changed", why_changed: "Why",
  previous_performance: "Before", expected_result: "Expected", review_date: "Review on", actual_result: "Actual result",
  lessons_learned: "Lessons", outcome: "Outcome", metric: "Metric", target_type: "Target type", target_value: "Target",
  period_start: "From", period_end: "To", actual_source: "Measured from", notes: "Notes", comm_date: "Date", channel: "Channel",
  direction: "Direction", comm_type: "Type", summary: "Summary", follow_up_required: "Needs follow-up", follow_up_date: "Follow up by",
  status: "Status", outcome_notes: "Outcome notes",
};

const HIDDEN = new Set(["client_id", "campaign_id", "recommendation_id", "decision_id"]);

export type ProposalView = { id: string; kind: string; summary: string; payload: Record<string, unknown>; status?: string; error?: string | null };

function fmt(v: unknown) {
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (v === null || v === undefined || v === "") return null;
  return String(v);
}

export function ProposalCard({ proposal, clientName }: { proposal: ProposalView; clientName?: string }) {
  const [status, setStatus] = useState(proposal.status ?? "pending");
  const [error, setError] = useState<string | null>(proposal.error ?? null);
  const [pending, start] = useTransition();
  const entries =
    proposal.kind === "update_client"
      ? Object.entries((proposal.payload.changes as Record<string, unknown>) ?? {})
      : Object.entries(proposal.payload).filter(([k]) => !HIDDEN.has(k));

  const act = (fn: typeof approveProposal, next: string) =>
    start(async () => {
      const r = await fn(proposal.id);
      if (r.ok) {
        setStatus(next);
        setError(null);
      } else {
        setError(r.error);
        if (next === "approved") setStatus("failed");
      }
    });

  return (
    <div className="rounded-lg border border-brand/25 bg-brand/[0.03] p-3 text-sm">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-brand" />
        <span className="font-medium text-navy">{KIND_LABEL[proposal.kind] ?? proposal.kind}</span>
        {clientName && <span className="text-xs text-muted-foreground">· {clientName}</span>}
        <span className="ml-auto">
          {status === "pending" && <Badge variant="warning">Awaiting your approval</Badge>}
          {status === "approved" && <Badge variant="success">Approved & saved</Badge>}
          {status === "rejected" && <Badge variant="secondary">Rejected</Badge>}
          {status === "failed" && <Badge variant="destructive">Failed</Badge>}
        </span>
      </div>
      <dl className="space-y-1">
        {entries.map(([k, v]) => {
          const val = fmt(v);
          if (!val) return null;
          return (
            <div key={k} className="grid gap-x-3 sm:grid-cols-[120px_1fr]">
              <dt className="text-xs text-muted-foreground">{FIELD_LABEL[k] ?? k.replace(/_/g, " ")}</dt>
              <dd className="whitespace-pre-wrap">{val}</dd>
            </div>
          );
        })}
      </dl>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
      {status === "pending" && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" disabled={pending} onClick={() => act(approveProposal, "approved")}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />} Approve & save
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => act(rejectProposal, "rejected")}>
            <X /> Reject
          </Button>
        </div>
      )}
    </div>
  );
}
