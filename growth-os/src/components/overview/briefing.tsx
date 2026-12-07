"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PriorityBadge } from "@/components/status-badges";
import type { Briefing } from "@/lib/ai/briefing";

function Section({ title, children, show }: { title: string; children: React.ReactNode; show: boolean }) {
  if (!show) return null;
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
      {children}
    </div>
  );
}

export function BriefingCard({ briefing, generatedAt, aiConfigured }: { briefing: Briefing | null; generatedAt: string | null; aiConfigured: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/briefing", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Failed to generate briefing");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand" /> Daily AI briefing</CardTitle>
          <CardDescription>
            {generatedAt ? `Generated ${new Date(generatedAt).toLocaleString("en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })} from your recorded data` : "Built only from data recorded in this workspace."}
          </CardDescription>
        </div>
        {aiConfigured && (
          <Button size="sm" variant={briefing ? "outline" : "default"} onClick={generate} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : briefing ? <RefreshCw /> : <Sparkles />}
            {loading ? "Analysing…" : briefing ? "Refresh" : "Generate today's briefing"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-5">
        {!aiConfigured && <p className="text-sm text-muted-foreground">Set GEMINI_API_KEY (free) or ANTHROPIC_API_KEY on the server to enable AI briefings. The rule-based action list below works without it.</p>}
        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {aiConfigured && !briefing && !loading && <p className="text-sm text-muted-foreground">No briefing yet today. Generate one to get a prioritised view of your clients.</p>}
        {loading && !briefing && <div className="h-24 animate-pulse rounded-lg bg-muted" />}
        {briefing && (
          <>
            <p className="text-[0.95rem] font-medium leading-relaxed text-navy">{briefing.headline}</p>
            <div className="grid gap-5 lg:grid-cols-2">
              <Section title="Prioritise today" show={briefing.priorities.length > 0}>
                <ol className="space-y-2">
                  {briefing.priorities.map((p, i) => (
                    <li key={i} className="flex gap-2 text-sm">
                      <span className="mt-0.5 shrink-0"><PriorityBadge priority={p.urgency === "critical" ? "urgent" : p.urgency} /></span>
                      <span><span className="font-medium text-navy">{p.action}</span>{p.client ? <span className="text-muted-foreground"> · {p.client}</span> : null}<span className="block text-xs text-muted-foreground">{p.reason}</span></span>
                    </li>
                  ))}
                </ol>
              </Section>
              <Section title="Needs immediate attention" show={briefing.immediate_attention.length > 0}>
                <ul className="space-y-2">
                  {briefing.immediate_attention.map((a, i) => (
                    <li key={i} className="text-sm"><span className="font-medium text-navy">{a.client}:</span> {a.issue}<span className="block text-xs text-muted-foreground">{a.why}</span></li>
                  ))}
                </ul>
              </Section>
              <Section title="Campaign problems to investigate" show={briefing.investigate.length > 0}>
                <ul className="space-y-2">
                  {briefing.investigate.map((a, i) => (
                    <li key={i} className="text-sm"><span className="font-medium text-navy">{a.client}{a.campaign ? ` · ${a.campaign}` : ""}:</span> {a.problem}<span className="block text-xs text-muted-foreground">{a.evidence}</span></li>
                  ))}
                </ul>
              </Section>
              <Section title="Recent activity" show={briefing.recent_activity.length > 0}>
                <ul className="space-y-1.5">
                  {briefing.recent_activity.map((a, i) => <li key={i} className="text-sm"><span className="font-medium text-navy">{a.client}:</span> {a.summary}</li>)}
                </ul>
              </Section>
              <Section title="Outstanding follow-ups" show={briefing.follow_ups.length > 0}>
                <ul className="space-y-1.5">
                  {briefing.follow_ups.map((a, i) => <li key={i} className="text-sm"><span className="font-medium text-navy">{a.client}:</span> {a.item}</li>)}
                </ul>
              </Section>
              <Section title="Opportunities to explore" show={briefing.opportunities.length > 0}>
                <ul className="space-y-2">
                  {briefing.opportunities.map((a, i) => <li key={i} className="text-sm"><span className="font-medium text-navy">{a.client}:</span> {a.idea}<span className="block text-xs text-muted-foreground">{a.rationale}</span></li>)}
                </ul>
              </Section>
            </div>
            {briefing.data_gaps.length > 0 && (
              <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-warning">Needs updating</h4>
                <ul className="list-disc space-y-0.5 pl-5 text-sm">{briefing.data_gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
