import { BookOpen, Lightbulb } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PriorityBadge } from "@/components/status-badges";
import { CHANGE_TYPES, DECISION_OUTCOMES, REC_STATUSES, labelOf } from "@/lib/constants";
import { deleteDecision } from "@/lib/actions/journal";
import type { AiRecommendation, OptimizationDecision } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { DecisionDialog, RecommendationStatusDialog } from "./forms";
import { DeleteButton } from "./row-actions";

type Opt = { id: string; name: string };

const outcomeVariant = { pending: "secondary", positive: "success", negative: "destructive", neutral: "outline", inconclusive: "warning" } as const;

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="grid gap-0.5 sm:grid-cols-[150px_1fr] sm:gap-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap text-sm">{value}</dd>
    </div>
  );
}

export function JournalList({ decisions, campaigns, clientId, today }: { decisions: OptimizationDecision[]; campaigns: Opt[]; clientId: string; today: string }) {
  if (decisions.length === 0) {
    return <EmptyState icon={BookOpen} title="Journal is empty" description="Log every meaningful change — budget, audience, creative, offer — with the reason and expected result. This becomes the assistant's memory." />;
  }
  const campName = new Map(campaigns.map((c) => [c.id, c.name]));
  return (
    <ol className="relative space-y-4 border-l border-border pl-5">
      {decisions.map((d) => (
        <li key={d.id} className="relative">
          <span className="absolute -left-[26px] top-5 h-2.5 w-2.5 rounded-full bg-brand ring-4 ring-background" />
          <Card>
            <CardContent className="space-y-3 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-navy">{formatDate(d.decision_date)}</span>
                    <Badge variant="outline">{labelOf(CHANGE_TYPES, d.change_type)}</Badge>
                    {d.is_test && <Badge variant="default">Test</Badge>}
                    <Badge variant={outcomeVariant[d.outcome]}>{labelOf(DECISION_OUTCOMES, d.outcome)}</Badge>
                    {d.campaign_id && <span>{campName.get(d.campaign_id) ?? "Campaign"}</span>}
                    {d.recommendation_id && <Badge variant="secondary">From recommendation</Badge>}
                  </div>
                  <p className="mt-2 font-medium text-navy">{d.what_changed}</p>
                </div>
                <div className="flex items-center">
                  <DecisionDialog clientId={clientId} decision={d} campaigns={campaigns} today={today} />
                  <DeleteButton action={deleteDecision.bind(null, d.id)} what="journal entry" />
                </div>
              </div>
              <dl className="space-y-2">
                <Row label="Why" value={d.why_changed} />
                <Row label="Before" value={d.previous_performance} />
                <Row label="Expected" value={d.expected_result} />
                <Row label="Actual result" value={d.actual_result} />
                <Row label="Lessons" value={d.lessons_learned} />
              </dl>
              {d.outcome === "pending" && d.review_date && (
                <p className={`text-xs ${d.review_date <= today ? "font-medium text-warning" : "text-muted-foreground"}`}>
                  Review {d.review_date <= today ? "due" : "scheduled"} {formatDate(d.review_date)}
                </p>
              )}
            </CardContent>
          </Card>
        </li>
      ))}
    </ol>
  );
}

const recVariant = { proposed: "default", accepted: "warning", implemented: "success", rejected: "secondary", dismissed: "secondary" } as const;

export function RecommendationList({ recs, campaigns }: { recs: AiRecommendation[]; campaigns: Opt[] }) {
  if (recs.length === 0) {
    return <EmptyState icon={Lightbulb} title="No recommendations recorded" description="Recommendations you approve from the AI assistant (or add yourself) are tracked here with their implementation status." />;
  }
  const campName = new Map(campaigns.map((c) => [c.id, c.name]));
  return (
    <div className="space-y-3">
      {recs.map((r) => (
        <Card key={r.id}>
          <CardContent className="space-y-3 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <PriorityBadge priority={r.priority} />
                  <Badge variant={recVariant[r.status]}>{labelOf(REC_STATUSES, r.status)}</Badge>
                  <span>{formatDate(r.created_at)}</span>
                  {r.campaign_id && <span>· {campName.get(r.campaign_id) ?? "Campaign"}</span>}
                  {r.implemented_at && <span>· Implemented {formatDate(r.implemented_at)}</span>}
                </div>
                <p className="mt-2 font-medium text-navy">{r.problem}</p>
              </div>
              <RecommendationStatusDialog rec={r} />
            </div>
            <dl className="space-y-2">
              <Row label="Evidence" value={r.evidence} />
              <Row label="Likely cause" value={r.likely_cause} />
              <Row label="Action" value={r.recommended_action} />
              <Row label="Why" value={r.rationale} />
              <Row label="Expected" value={r.expected_outcome} />
              <Row label="Monitor" value={[r.metric_to_monitor, r.review_timeframe].filter(Boolean).join(" · ") || null} />
              <Row label="Outcome" value={r.outcome_notes} />
            </dl>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
