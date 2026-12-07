"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { PerformanceLogSchema, formToObject } from "@/lib/validation";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

const ALLOWED_IMAGE = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export async function savePerformanceLog(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const raw = formToObject(fd);
  const screenshot = fd.get("screenshot");
  delete raw.screenshot;
  const parsed = PerformanceLogSchema.safeParse(raw);
  if (!parsed.success) return validationError(parsed.error);

  // Resolve client from the campaign (RLS guarantees ownership)
  const { data: campaign, error: cErr } = await supabase.from("campaigns").select("id, client_id").eq("id", parsed.data.campaign_id).single();
  if (cErr || !campaign) return { error: "Campaign not found." };

  let screenshot_path: string | undefined;
  if (screenshot instanceof File && screenshot.size > 0) {
    if (!ALLOWED_IMAGE.includes(screenshot.type)) return { error: "Screenshot must be PNG, JPEG, WebP or GIF." };
    if (screenshot.size > 10 * 1024 * 1024) return { error: "Screenshot must be under 10 MB." };
    const ext = screenshot.type.split("/")[1];
    const path = `${userId}/${campaign.id}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("screenshots").upload(path, screenshot, { contentType: screenshot.type });
    // The metrics are what matter; a failed upload shouldn't lose them.
    if (!upErr) screenshot_path = path;
    else console.error("[storage]", upErr.message);
  }

  const row = { ...parsed.data, client_id: campaign.client_id, ...(screenshot_path ? { screenshot_path } : {}) };
  const { error } = id
    ? await supabase.from("performance_logs").update(row).eq("id", id)
    : await supabase.from("performance_logs").insert(row);
  if (error) return dbError(error.message);

  // Optional: a campaign status change recorded in the same update
  const newStatus = fd.get("campaign_status");
  if (newStatus && typeof newStatus === "string") {
    const s = z.enum(["draft", "active", "paused", "completed", "under_review"]).safeParse(newStatus);
    if (s.success) await supabase.from("campaigns").update({ status: s.data }).eq("id", campaign.id);
  }

  revalidatePath("/", "layout");
  return { ok: true, message: screenshot instanceof File && screenshot.size > 0 && !screenshot_path ? "Metrics saved (screenshot upload failed — check the storage bucket)." : "Performance update saved." };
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
