"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { ReportSchema } from "@/lib/validation";
import { getClient } from "@/lib/data";
import { keyMetricsMarkdown } from "@/lib/reports";
import { listLogs } from "@/lib/data";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

const D = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Required");

/** Creates a report without AI: key metrics from logs, other sections blank. */
export async function createBlankReport(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = z
    .object({ client_id: z.uuid({ error: "Choose a client" }), report_type: z.enum(["weekly", "monthly", "custom"]), period_start: D, period_end: D })
    .refine((d) => d.period_end >= d.period_start, { path: ["period_end"], message: "End must be after start" })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;
  const client = await getClient(supabase, d.client_id);
  const [logs, { data: campaigns }] = await Promise.all([
    listLogs(supabase, { clientId: d.client_id }),
    supabase.from("campaigns").select("id, name").eq("client_id", d.client_id),
  ]);
  const { data, error } = await supabase
    .from("reports")
    .insert({
      ...d,
      title: `${d.report_type === "weekly" ? "Weekly" : d.report_type === "monthly" ? "Monthly" : "Performance"} report · ${client.client_name} · ${d.period_start} – ${d.period_end}`,
      sections: { objective: client.primary_objective ?? "", key_metrics: keyMetricsMarkdown(logs, campaigns ?? [], d.period_start, d.period_end, client.currency) },
    })
    .select("id")
    .single();
  if (error) return dbError(error.message);
  revalidatePath("/reports");
  redirect(`/reports/${data.id}`);
}

export async function saveReport(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const id = z.uuid().parse(fd.get("id"));
  const parsed = ReportSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return validationError(parsed.error);
  const { title, status, ...sections } = parsed.data;
  const clean = Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, v ?? ""]));
  const { error } = await supabase.from("reports").update({ title, status, sections: clean }).eq("id", id);
  if (error) return dbError(error.message);
  revalidatePath("/reports");
  revalidatePath(`/reports/${id}`);
  return { ok: true, message: "Report saved." };
}

export async function deleteReport(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("reports").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/reports");
  redirect("/reports");
}
