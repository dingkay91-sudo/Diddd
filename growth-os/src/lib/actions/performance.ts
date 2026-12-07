"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { PerformanceLogSchema, formToObject } from "@/lib/validation";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

export async function savePerformanceLog(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const raw = formToObject(fd);
  const screenshotPath = typeof raw.screenshot_path === "string" && raw.screenshot_path ? raw.screenshot_path : null;
  const confirmed = raw.confirmed === "on";
  const newStatus = raw.campaign_status;
  for (const k of ["screenshot_path", "confirmed", "campaign_status", "client_id"]) delete raw[k];
  const parsed = PerformanceLogSchema.safeParse(raw);
  if (!parsed.success) return validationError(parsed.error);

  if (parsed.data.data_source === "screenshot_extracted" && !confirmed) {
    return { error: "Confirm that you've checked the extracted values against the screenshot before saving.", fieldErrors: { confirmed: ["Required"] } };
  }
  // Screenshots are uploaded by the browser into the user's own folder (storage RLS enforces it).
  if (screenshotPath && !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[\w.-]+$/.test(screenshotPath)) return { error: "Invalid screenshot path." };
  if (screenshotPath && !screenshotPath.startsWith(`${userId}/`)) return { error: "Invalid screenshot path." };

  // Resolve client from the campaign (RLS guarantees ownership)
  const { data: campaign, error: cErr } = await supabase.from("campaigns").select("id, client_id").eq("id", parsed.data.campaign_id).single();
  if (cErr || !campaign) return { error: "Campaign not found." };

  const row = { ...parsed.data, client_id: campaign.client_id, ...(screenshotPath ? { screenshot_path: screenshotPath } : {}) };
  const { error } = id
    ? await supabase.from("performance_logs").update(row).eq("id", id)
    : await supabase.from("performance_logs").insert(row);
  if (error) return dbError(error.message);

  // Optional: a campaign status change recorded in the same update (tracking only)
  if (typeof newStatus === "string" && newStatus) {
    const s = z.enum(["draft", "active", "paused", "completed", "under_review"]).safeParse(newStatus);
    if (s.success) await supabase.from("campaigns").update({ status: s.data }).eq("id", campaign.id);
  }

  revalidatePath("/", "layout");
  return { ok: true, message: "Performance update saved." };
}

export async function deletePerformanceLog(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { data } = await supabase.from("performance_logs").select("screenshot_path").eq("id", id).single();
  const { error } = await supabase.from("performance_logs").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if (data?.screenshot_path) await supabase.storage.from("screenshots").remove([data.screenshot_path]);
  revalidatePath("/", "layout");
}
