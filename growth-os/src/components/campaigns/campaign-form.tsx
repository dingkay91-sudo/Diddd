"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, Options } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormSection, SubmitButton } from "@/components/form-bits";
import { CAMPAIGN_STATUSES, PLATFORMS } from "@/lib/constants";
import { saveCampaign } from "@/lib/actions/campaigns";
import type { Campaign } from "@/lib/types";

export function CampaignForm({ campaign, clients, defaultClientId }: { campaign?: Campaign; clients: { id: string; client_name: string }[]; defaultClientId?: string }) {
  const [state, action] = useActionState(saveCampaign, undefined);
  const [platform, setPlatform] = useState<string>(campaign?.platform ?? "meta");
  const v = (k: keyof Campaign) => (campaign?.[k] === null || campaign?.[k] === undefined ? "" : String(campaign[k]));
  return (
    <form action={action} className="rounded-xl border border-border bg-white p-5 sm:p-6">
      {campaign && <input type="hidden" name="id" value={campaign.id} />}
      <FormError state={state} />
      <FormSection title="Campaign">
        <Field label="Client" name="client_id" state={state} required>
          <NativeSelect id="client_id" name="client_id" defaultValue={campaign?.client_id ?? defaultClientId ?? ""} required>
            <option value="">Choose a client…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.client_name}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Campaign name" name="name" state={state} required>
          <Input id="name" name="name" defaultValue={v("name")} required />
        </Field>
        <Field label="Platform" name="platform" state={state}>
          <NativeSelect id="platform" name="platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <Options items={PLATFORMS} />
          </NativeSelect>
        </Field>
        {platform === "other" ? (
          <Field label="Platform name" name="platform_other" state={state}>
            <Input id="platform_other" name="platform_other" defaultValue={v("platform_other")} />
          </Field>
        ) : (
          <div className="hidden sm:block" />
        )}
        <Field label="Campaign objective" name="objective" state={state} hint="e.g. Sales, Leads, Traffic">
          <Input id="objective" name="objective" defaultValue={v("objective")} />
        </Field>
        <Field label="Status" name="status" state={state} hint="Tracking only — this never changes the live ad account.">
          <NativeSelect id="status" name="status" defaultValue={campaign?.status ?? "draft"}><Options items={CAMPAIGN_STATUSES} /></NativeSelect>
        </Field>
        <Field label="Start date" name="start_date" state={state}>
          <Input id="start_date" name="start_date" type="date" defaultValue={v("start_date")} />
        </Field>
        <Field label="End date" name="end_date" state={state}>
          <Input id="end_date" name="end_date" type="date" defaultValue={v("end_date")} />
        </Field>
        <Field label="Daily budget" name="daily_budget" state={state}>
          <Input id="daily_budget" name="daily_budget" inputMode="decimal" defaultValue={v("daily_budget")} />
        </Field>
        <Field label="Total budget" name="total_budget" state={state}>
          <Input id="total_budget" name="total_budget" inputMode="decimal" defaultValue={v("total_budget")} />
        </Field>
      </FormSection>
      <FormSection title="Setup & strategy">
        <Field label="Optimization goal" name="optimization_goal" state={state} hint="e.g. Purchases, Leads, Landing page views">
          <Input id="optimization_goal" name="optimization_goal" defaultValue={v("optimization_goal")} />
        </Field>
        <Field label="Creative type" name="creative_type" state={state} hint="e.g. UGC video, carousel, static">
          <Input id="creative_type" name="creative_type" defaultValue={v("creative_type")} />
        </Field>
        <Field label="Target audience" name="target_audience" state={state} className="sm:col-span-2">
          <Textarea id="target_audience" name="target_audience" defaultValue={v("target_audience")} rows={2} />
        </Field>
        <Field label="Offer being advertised" name="offer" state={state} className="sm:col-span-2">
          <Textarea id="offer" name="offer" defaultValue={v("offer")} rows={2} />
        </Field>
        <Field label="Landing page / destination" name="landing_page" state={state} className="sm:col-span-2">
          <Input id="landing_page" name="landing_page" defaultValue={v("landing_page")} />
        </Field>
        <Field label="Campaign strategy" name="strategy" state={state} className="sm:col-span-2">
          <Textarea id="strategy" name="strategy" defaultValue={v("strategy")} rows={4} />
        </Field>
        <Field label="Notes" name="notes" state={state} className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={v("notes")} rows={2} />
        </Field>
      </FormSection>
      <div className="flex justify-end gap-2 pt-4">
        <Button variant="outline" asChild><Link href={campaign ? `/campaigns/${campaign.id}` : "/campaigns"}>Cancel</Link></Button>
        <SubmitButton>{campaign ? "Save changes" : "Create campaign"}</SubmitButton>
      </div>
    </form>
  );
}
