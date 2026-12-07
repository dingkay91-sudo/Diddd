"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError, SubmitButton } from "@/components/form-bits";
import { createBlankReport } from "@/lib/actions/reports";
import { addDays, parseISODate, toISODate } from "@/lib/metrics";

function defaults(type: string, today: string): [string, string] {
  if (type === "monthly") {
    const d = parseISODate(today);
    return [toISODate(new Date(d.getFullYear(), d.getMonth() - 1, 1)), toISODate(new Date(d.getFullYear(), d.getMonth(), 0))];
  }
  // Last complete Monday–Sunday week
  const dow = (parseISODate(today).getDay() + 6) % 7;
  const lastMonday = addDays(today, -dow - 7);
  return [lastMonday, addDays(lastMonday, 6)];
}

export function NewReportForm({ clients, defaultClientId, today, aiConfigured }: { clients: { id: string; name: string }[]; defaultClientId?: string; today: string; aiConfigured: boolean }) {
  const router = useRouter();
  const [state, blankAction] = useActionState(createBlankReport, undefined);
  const [type, setType] = useState("weekly");
  const [[from, to], setRange] = useState(defaults("weekly", today));
  const [clientId, setClientId] = useState(defaultClientId ?? "");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    if (!clientId) return setError("Choose a client.");
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/reports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, report_type: type, period_start: from, period_end: to }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      router.push(`/reports/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
      setGenerating(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardContent className="pt-6">
        <form action={blankAction} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><FormError state={state} /></div>
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2">{error}</p>}
          <Field label="Client" name="client_id" state={state} className="sm:col-span-2" required>
            <NativeSelect id="client_id" name="client_id" value={clientId} onChange={(e) => setClientId(e.target.value)} required>
              <option value="">Choose a client…</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Report type" name="report_type" state={state}>
            <NativeSelect id="report_type" name="report_type" value={type} onChange={(e) => { setType(e.target.value); if (e.target.value !== "custom") setRange(defaults(e.target.value, today)); }}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom period</option>
            </NativeSelect>
          </Field>
          <div className="hidden sm:block" />
          <Field label="Period start" name="period_start" state={state}>
            <Input id="period_start" name="period_start" type="date" value={from} onChange={(e) => setRange([e.target.value, to])} required />
          </Field>
          <Field label="Period end" name="period_end" state={state}>
            <Input id="period_end" name="period_end" type="date" value={to} onChange={(e) => setRange([from, e.target.value])} required />
          </Field>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            The key-metrics table is always built from your logged data. AI writes the narrative only from recorded work, tests, decisions and communications — nothing is invented. You can edit everything before exporting.
          </p>
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <SubmitButton variant="outline" pendingText="Creating…">Start blank</SubmitButton>
            {aiConfigured && (
              <Button type="button" onClick={generate} disabled={generating}>
                {generating ? <Loader2 className="animate-spin" /> : <Sparkles />} {generating ? "Writing report…" : "Generate with AI"}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
