"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { CampaignSchema, formToObject } from "@/lib/validation";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

export async function saveCampaign(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = CampaignSchema.safeParse(formToObject(fd));
  if (!parsed.success) return validationError(parsed.error);
  let campaignId = id;
  if (id) {
    const { error } = await supabase.from("campaigns").update(parsed.data).eq("id", id);
    if (error) return dbError(error.message);
  } else {
    const { data, error } = await supabase.from("campaigns").insert(parsed.data).select("id").single();
    if (error) return dbError(error.message);
    campaignId = data.id;
  }
  revalidatePath("/", "layout");
  redirect(`/campaigns/${campaignId}`);
}

const Status = z.enum(["draft", "active", "paused", "completed", "under_review"]);

/** Updates the status stored in this app only — it never touches the live ad account. */
export async function setCampaignStatus(id: string, status: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const s = Status.parse(status);
  const { error } = await supabase.from("campaigns").update({ status: s }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function deleteCampaign(id: string, clientId: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("campaigns").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect(`/clients/${clientId}?tab=campaigns`);
}
