"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, Options } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormSection, SubmitButton } from "@/components/form-bits";
import { CLIENT_STATUSES, PLATFORMS } from "@/lib/constants";
import { saveClient } from "@/lib/actions/clients";
import type { Client } from "@/lib/types";

export function ClientForm({ client }: { client?: Client }) {
  const [state, action] = useActionState(saveClient, undefined);
  const v = (k: keyof Client) => {
    const x = client?.[k];
    return x === null || x === undefined ? "" : String(x);
  };
  return (
    <form action={action} className="rounded-xl border border-border bg-white p-5 sm:p-6">
      {client && <input type="hidden" name="id" value={client.id} />}
      <FormError state={state} />
      <FormSection title="Client" description="Who you work with and how to reach them.">
        <Field label="Client name" name="client_name" state={state} required>
          <Input id="client_name" name="client_name" defaultValue={v("client_name")} required />
        </Field>
        <Field label="Business name" name="business_name" state={state}>
          <Input id="business_name" name="business_name" defaultValue={v("business_name")} />
        </Field>
        <Field label="Industry" name="industry" state={state}>
          <Input id="industry" name="industry" defaultValue={v("industry")} />
        </Field>
        <Field label="Status" name="status" state={state}>
          <NativeSelect id="status" name="status" defaultValue={client?.status ?? "active"}>
            <Options items={CLIENT_STATUSES} />
          </NativeSelect>
        </Field>
        <Field label="Contact person" name="contact_name" state={state}>
          <Input id="contact_name" name="contact_name" defaultValue={v("contact_name")} />
        </Field>
        <Field label="Contact email" name="contact_email" state={state}>
          <Input id="contact_email" name="contact_email" type="email" defaultValue={v("contact_email")} />
        </Field>
        <Field label="Contact phone / WhatsApp" name="contact_phone" state={state}>
          <Input id="contact_phone" name="contact_phone" defaultValue={v("contact_phone")} />
        </Field>
        <Field label="Website / landing page" name="website" state={state}>
          <Input id="website" name="website" defaultValue={v("website")} placeholder="https://" />
        </Field>
        <Field label="Social media accounts" name="social_accounts" state={state} className="sm:col-span-2">
          <Textarea id="social_accounts" name="social_accounts" defaultValue={v("social_accounts")} rows={2} placeholder="Instagram: @… · TikTok: @…" />
        </Field>
      </FormSection>

      <FormSection title="Offer & audience" description="What is being advertised, to whom, where.">
        <Field label="Product or service advertised" name="product_service" state={state} className="sm:col-span-2">
          <Textarea id="product_service" name="product_service" defaultValue={v("product_service")} rows={2} />
        </Field>
        <Field label="Product price" name="product_price" state={state}>
          <Input id="product_price" name="product_price" inputMode="decimal" defaultValue={v("product_price")} />
        </Field>
        <Field label="Currency" name="currency" state={state} hint="3-letter code, e.g. USD, GBP, NGN">
          <Input id="currency" name="currency" defaultValue={client?.currency ?? "USD"} maxLength={3} />
        </Field>
        <Field label="Offer description" name="offer_description" state={state} className="sm:col-span-2">
          <Textarea id="offer_description" name="offer_description" defaultValue={v("offer_description")} rows={2} />
        </Field>
        <Field label="Target audience" name="target_audience" state={state} className="sm:col-span-2">
          <Textarea id="target_audience" name="target_audience" defaultValue={v("target_audience")} rows={2} />
        </Field>
        <Field label="Target location" name="target_location" state={state}>
          <Input id="target_location" name="target_location" defaultValue={v("target_location")} />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Advertising platforms</span>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {PLATFORMS.map(([val, label]) => (
              <label key={val} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="ad_platforms" value={val} defaultChecked={client?.ad_platforms?.includes(val)} className="h-4 w-4 accent-[#3563F5]" />
                {label}
              </label>
            ))}
          </div>
        </div>
      </FormSection>

      <FormSection title="Commercials & contract">
        <Field label="Monthly management fee" name="monthly_fee" state={state}>
          <Input id="monthly_fee" name="monthly_fee" inputMode="decimal" defaultValue={v("monthly_fee")} />
        </Field>
        <Field label="Monthly ad budget" name="ad_budget" state={state}>
          <Input id="ad_budget" name="ad_budget" inputMode="decimal" defaultValue={v("ad_budget")} />
        </Field>
        <Field label="Contract start" name="contract_start" state={state}>
          <Input id="contract_start" name="contract_start" type="date" defaultValue={v("contract_start")} />
        </Field>
        <Field label="Contract end" name="contract_end" state={state}>
          <Input id="contract_end" name="contract_end" type="date" defaultValue={v("contract_end")} />
        </Field>
        <Field label="Service duration" name="service_duration" state={state} hint="e.g. 3 months, rolling monthly">
          <Input id="service_duration" name="service_duration" defaultValue={v("service_duration")} />
        </Field>
        <Field label="Next follow-up" name="next_follow_up" state={state}>
          <Input id="next_follow_up" name="next_follow_up" type="date" defaultValue={v("next_follow_up")} />
        </Field>
      </FormSection>

      <FormSection title="Objectives & context" description="The assistant reads these before every recommendation.">
        <Field label="Primary business objective" name="primary_objective" state={state} className="sm:col-span-2">
          <Textarea id="primary_objective" name="primary_objective" defaultValue={v("primary_objective")} rows={2} />
        </Field>
        <Field label="Secondary objectives" name="secondary_objectives" state={state} className="sm:col-span-2">
          <Textarea id="secondary_objectives" name="secondary_objectives" defaultValue={v("secondary_objectives")} rows={2} />
        </Field>
        <Field label="Target KPIs" name="target_kpis" state={state} className="sm:col-span-2" hint="Add measurable targets in the Objectives tab for automatic tracking.">
          <Textarea id="target_kpis" name="target_kpis" defaultValue={v("target_kpis")} rows={2} />
        </Field>
        <Field label="Current challenges" name="current_challenges" state={state} className="sm:col-span-2">
          <Textarea id="current_challenges" name="current_challenges" defaultValue={v("current_challenges")} rows={2} />
        </Field>
        <Field label="Client expectations" name="client_expectations" state={state} className="sm:col-span-2">
          <Textarea id="client_expectations" name="client_expectations" defaultValue={v("client_expectations")} rows={2} />
        </Field>
        <Field label="Important notes" name="notes" state={state} className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={v("notes")} rows={3} />
        </Field>
      </FormSection>

      <div className="flex justify-end gap-2 pt-4">
        <Button variant="outline" asChild>
          <Link href={client ? `/clients/${client.id}` : "/clients"}>Cancel</Link>
        </Button>
        <SubmitButton>{client ? "Save changes" : "Create client"}</SubmitButton>
      </div>
    </form>
  );
}
