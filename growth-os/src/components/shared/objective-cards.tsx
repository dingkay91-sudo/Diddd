import { Target } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { ObjectiveStatusBadge } from "@/components/status-badges";
import { OBJECTIVE_METRICS, labelOf } from "@/lib/constants";
import { evaluateObjective } from "@/lib/objectives";
import { num, type ClientObjective, type PerformanceLog } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { deleteObjective } from "@/lib/actions/objectives";
import { ObjectiveActualDialog, ObjectiveDialog } from "./forms";
import { DeleteButton } from "./row-actions";

const barColor: Record<string, string> = {
  achieved: "bg-success", on_track: "bg-success", at_risk: "bg-warning", behind: "bg-destructive", missed: "bg-destructive", no_data: "bg-border",
};

export function ObjectiveCards({ objectives, logs, today, clientId, editable = true }: { objectives: ClientObjective[]; logs: PerformanceLog[]; today: string; clientId: string; editable?: boolean }) {
  if (objectives.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="No measurable objectives"
        description="Add targets like '100 purchases', 'CPA ≤ 25' or 'ROAS ≥ 3'. Progress is tracked automatically from logged performance — or from business results you record."
        action={editable ? <ObjectiveDialog clientId={clientId} /> : undefined}
      />
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {objectives.map((o) => {
        const p = evaluateObjective(o, logs, today);
        const pct = p.progress !== null ? p.progress * 100 : p.status === "on_track" || p.status === "achieved" ? 100 : p.status === "at_risk" ? 70 : p.status === "no_data" ? 0 : 35;
        return (
          <Card key={o.id}>
            <CardContent className="space-y-3 pt-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {o.is_primary && <Badge variant="navy">Primary</Badge>}
                    <ObjectiveStatusBadge status={p.status} />
                  </div>
                  <p className="mt-2 font-medium text-navy">{o.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {labelOf(OBJECTIVE_METRICS, o.metric)} · {o.target_type === "cumulative" ? "reach" : o.target_type === "at_most" ? "≤" : "≥"} {num(o.target_value)?.toLocaleString()}
                    {o.period_start || o.period_end ? ` · ${formatDate(o.period_start)} – ${formatDate(o.period_end)}` : ""}
                  </p>
                </div>
                {editable && (
                  <div className="flex shrink-0 items-center">
                    <ObjectiveDialog clientId={clientId} objective={o} />
                    <DeleteButton action={deleteObjective.bind(null, o.id)} what="objective" />
                  </div>
                )}
              </div>
              <Progress value={pct} indicatorClassName={barColor[p.status]} />
              <p className="text-sm text-foreground">{p.explanation}</p>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {p.source === "manual"
                    ? `Recorded business result${o.manual_actual_updated_at ? ` · updated ${formatDate(o.manual_actual_updated_at)}` : ""}`
                    : "Measured from logged ad performance"}
                </span>
                {editable && p.source === "manual" && <ObjectiveActualDialog objective={o} />}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
