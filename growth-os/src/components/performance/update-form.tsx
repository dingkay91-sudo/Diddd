"use client";
import { useActionState, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Camera, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, Options } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Field, FormError, FormSuccess, SubmitButton } from "@/components/form-bits";
import { CommunicationDialog, DecisionDialog, ObjectiveDialog } from "@/components/shared/forms";
import { CAMPAIGN_STATUSES, DATA_SOURCES } from "@/lib/constants";
import { deriveFromInputs, METRIC_META, formatMetric } from "@/lib/metrics";
import { savePerformanceLog } from "@/lib/actions/performance";
import { resizeImage } from "@/lib/image-resize";
import { createClient as createBrowserSupabase } from "@/lib/supabase/client";
import { METRIC_KEYS, type MetricKey } from "@/lib/types";
import { cn } from "@/lib/utils";

type Camp = { id: string; name: string; client_id: string; status: string; platform: string };
type Extracted = { metrics: Record<MetricKey, number | null>; period_start: string | null; period_end: string | null; notes: string; row_used: string | null; platform_detected: string | null };

const GROUPS: { title: string; keys: MetricKey[] }[] = [
  { title: "Delivery", keys: ["spend", "impressions", "reach", "frequency", "cpm"] },
  { title: "Engagement", keys: ["link_clicks", "ctr", "cpc", "landing_page_views"] },
  { title: "Conversions", keys: ["leads", "cost_per_lead", "add_to_carts", "initiate_checkouts", "purchases", "cpa"] },
  { title: "Revenue", keys: ["revenue", "roas", "conversion_rate"] },
];
const DERIVABLE = new Set<MetricKey>(["frequency", "cpm", "ctr", "cpc", "cost_per_lead", "cpa", "roas", "conversion_rate"]);

export function PerformanceUpdateForm({ clients, campaigns, defaultClientId, defaultCampaignId, today, userId, aiConfigured }: { clients: { id: string; name: string }[]; campaigns: Camp[]; defaultClientId?: string; defaultCampaignId?: string; today: string; userId: string; aiConfigured: boolean }) {
  const [state, action] = useActionState(savePerformanceLog, undefined);
  const [clientId, setClientId] = useState(defaultClientId ?? (defaultCampaignId ? campaigns.find((c) => c.id === defaultCampaignId)?.client_id : "") ?? "");
  const [campaignId, setCampaignId] = useState(defaultCampaignId ?? "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [source, setSource] = useState("platform_reported");
  const [periodStart, setPeriodStart] = useState(today);
  const [periodEnd, setPeriodEnd] = useState(today);
  const [extracted, setExtracted] = useState<Extracted | null>(null);
  const [image, setImage] = useState<{ media_type: "image/jpeg" | "image/png"; data: string; previewUrl: string } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const pathRef = useRef<HTMLInputElement>(null);

  const clientCampaigns = campaigns.filter((c) => c.client_id === clientId);
  const campaign = campaigns.find((c) => c.id === campaignId);

  // Reset the form after a successful save (adjusting state during render, not in an effect).
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state?.ok) {
      setValues({});
      setExtracted(null);
      setImage(null);
      setSource("platform_reported");
      setFormKey((k) => k + 1);
    }
  }

  const calc = useMemo(() => {
    const n: Partial<Record<MetricKey, number | null>> = {};
    for (const k of METRIC_KEYS) n[k] = values[k] ? Number(values[k]) : null;
    return deriveFromInputs(n);
  }, [values]);

  async function onImage(file: File | undefined) {
    setExtractError(null);
    setExtracted(null);
    if (!file) return setImage(null);
    try {
      setImage(await resizeImage(file));
    } catch {
      setExtractError("Could not read that image.");
    }
  }

  async function extract() {
    if (!image) return;
    setExtracting(true);
    setExtractError(null);
    try {
      const res = await fetch("/api/screenshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: { media_type: image.media_type, data: image.data }, campaignName: campaign?.name, platform: campaign?.platform }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Extraction failed");
      const ex = data as Extracted;
      setExtracted(ex);
      const next: Record<string, string> = {};
      for (const k of METRIC_KEYS) if (ex.metrics[k] !== null && ex.metrics[k] !== undefined) next[k] = String(ex.metrics[k]);
      setValues(next);
      setSource("screenshot_extracted");
      if (ex.period_start) setPeriodStart(ex.period_start);
      if (ex.period_end) setPeriodEnd(ex.period_end);
    } catch (e) {
      setExtractError(e instanceof Error ? e.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  }

  /** Upload the (resized) screenshot straight to private storage, then submit. */
  async function beforeSubmit(fd: FormData) {
    setUploadNote(null);
    if (image && campaignId) {
      try {
        const blob = await (await fetch(image.previewUrl)).blob();
        const path = `${userId}/${campaignId}/${Date.now()}.jpg`;
        const { error } = await createBrowserSupabase().storage.from("screenshots").upload(path, blob, { contentType: "image/jpeg" });
        if (error) setUploadNote(`Screenshot not stored (${error.message}); metrics will still be saved.`);
        else fd.set("screenshot_path", path);
      } catch {
        setUploadNote("Screenshot not stored; metrics will still be saved.");
      }
    }
    return action(fd);
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <form key={formKey} action={beforeSubmit} className="space-y-6">
        <FormError state={state} />
        <FormSuccess state={state} />
        {uploadNote && <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{uploadNote}</p>}

        <Card>
          <CardHeader><CardTitle>1 · What is this update for?</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Client" name="client_id" state={state} required>
              <NativeSelect id="client_id" name="client_id" value={clientId} onChange={(e) => { setClientId(e.target.value); setCampaignId(""); }} required>
                <option value="">Choose a client…</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Campaign" name="campaign_id" state={state} required>
              <NativeSelect id="campaign_id" name="campaign_id" value={campaignId} onChange={(e) => setCampaignId(e.target.value)} required disabled={!clientId}>
                <option value="">{clientId ? (clientCampaigns.length ? "Choose a campaign…" : "No campaigns for this client") : "Choose a client first"}</option>
                {clientCampaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Period start" name="period_start" state={state} required>
              <Input id="period_start" name="period_start" type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
            </Field>
            <Field label="Period end" name="period_end" state={state} required hint="Same as start for a single day. Daily logs give the best comparisons.">
              <Input id="period_end" name="period_end" type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
            </Field>
            <Field label="Creative (optional)" name="creative_label" state={state} hint="Label to compare creatives, e.g. 'UGC v2'">
              <Input id="creative_label" name="creative_label" />
            </Field>
            <Field label="Data source" name="data_source" state={state}>
              <NativeSelect id="data_source" name="data_source" value={source} onChange={(e) => setSource(e.target.value)}>
                <Options items={DATA_SOURCES} />
              </NativeSelect>
            </Field>
            {clientId && clientCampaigns.length === 0 && (
              <p className="text-sm text-muted-foreground sm:col-span-2">
                <Link className="text-brand underline" href={`/campaigns/new?client=${clientId}`}>Create a campaign</Link> for this client first.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2 · Screenshot (optional)</CardTitle>
            <CardDescription>Upload an ads manager screenshot. {aiConfigured ? "Claude extracts the visible numbers for you to check — nothing is saved until you confirm." : "AI extraction is unavailable (no API key); the screenshot will still be stored."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-white px-3 py-2 text-sm hover:bg-muted">
                <Camera className="h-4 w-4" /> {image ? "Change image" : "Choose image"}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => onImage(e.target.files?.[0])} />
              </label>
              {image && aiConfigured && (
                <Button type="button" variant="navy" size="sm" onClick={extract} disabled={extracting}>
                  {extracting ? <Loader2 className="animate-spin" /> : <Sparkles />} {extracting ? "Reading screenshot…" : "Extract metrics with AI"}
                </Button>
              )}
            </div>
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image.previewUrl} alt="Screenshot preview" className="max-h-72 rounded-lg border border-border" />
            )}
            {extractError && <p className="text-sm text-destructive">{extractError}</p>}
            {extracted && (
              <div className="rounded-lg border border-brand/30 bg-brand/5 p-3 text-sm">
                <p className="font-medium text-navy">Extracted {Object.keys(values).length} value(s) — highlighted below. Check each against the screenshot.</p>
                {extracted.row_used && <p className="mt-1 text-muted-foreground">Row used: {extracted.row_used}</p>}
                {extracted.notes && <p className="mt-1 text-muted-foreground">{extracted.notes}</p>}
                {!extracted.period_start && <p className="mt-1 text-warning">No date range detected — set the period above.</p>}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>3 · Metrics</CardTitle>
            <CardDescription>Enter only what you have. Blank ratios are calculated automatically when their inputs exist — never guessed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.title}</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {g.keys.map((k) => {
                    const isExtracted = extracted?.metrics[k] !== null && extracted?.metrics[k] !== undefined;
                    const auto = !values[k] && DERIVABLE.has(k) ? calc[k] : null;
                    return (
                      <Field key={k} label={`${METRIC_META[k].label}${METRIC_META[k].format === "pct" ? " (%)" : ""}`} name={k} state={state}>
                        <Input
                          id={k}
                          name={k}
                          inputMode="decimal"
                          value={values[k] ?? ""}
                          onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                          placeholder={auto !== null && auto !== undefined ? `calc: ${formatMetric(k, auto)}` : ""}
                          className={cn(isExtracted && "border-brand bg-brand/5")}
                        />
                      </Field>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>4 · Notes & status</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Notes about this period / changes made" name="notes" state={state} className="sm:col-span-2" hint="To record a deliberate change with expected results, use 'Log a campaign change' as well.">
              <Textarea id="notes" name="notes" rows={3} />
            </Field>
            <Field label="Update campaign status (optional)" name="campaign_status" state={state} hint="Tracking only — the live campaign is not changed.">
              <NativeSelect id="campaign_status" name="campaign_status" defaultValue="">
                <option value="">Keep {campaign ? `"${CAMPAIGN_STATUSES.find(([v]) => v === campaign.status)?.[1] ?? campaign.status}"` : "current"}</option>
                {CAMPAIGN_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </NativeSelect>
            </Field>
          </CardContent>
        </Card>

        <input ref={pathRef} type="hidden" name="screenshot_path" />
        {source === "screenshot_extracted" && (
          <label className={cn("flex items-start gap-2 rounded-lg border p-3 text-sm", state?.fieldErrors?.confirmed ? "border-destructive bg-destructive/5" : "border-border bg-white")}>
            <input type="checkbox" name="confirmed" className="mt-0.5 h-4 w-4 accent-[#3563F5]" />
            <span>I&apos;ve checked the extracted values against the screenshot and corrected any mistakes.</span>
          </label>
        )}
        <div className="flex justify-end">
          <SubmitButton size="lg"><CheckCircle2 /> Save performance update</SubmitButton>
        </div>
      </form>

      <aside className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Also record</CardTitle>
            <CardDescription>{clientId ? "For the selected client" : "Choose a client to enable these"}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-2">
            {clientId ? (
              <>
                <DecisionDialog clientId={clientId} campaigns={clientCampaigns} defaultCampaignId={campaignId || undefined} today={today} />
                <CommunicationDialog clientId={clientId} today={today} />
                <ObjectiveDialog clientId={clientId} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Campaign changes, client feedback and new objectives.</p>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
