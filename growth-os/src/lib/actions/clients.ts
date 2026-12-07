"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { ClientSchema, formToObject } from "@/lib/validation";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

export async function saveClient(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = ClientSchema.safeParse(formToObject(fd, ["ad_platforms"]));
  if (!parsed.success) return validationError(parsed.error);

  let clientId = id;
  if (id) {
    const { error } = await supabase.from("clients").update(parsed.data).eq("id", id);
    if (error) return dbError(error.message);
  } else {
    const { data, error } = await supabase.from("clients").insert(parsed.data).select("id").single();
    if (error) return dbError(error.message);
    clientId = data.id;
  }
  revalidatePath("/", "layout");
  redirect(`/clients/${clientId}`);
}

export async function setClientArchived(id: string, archived: boolean) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("clients").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/** Permanent delete (UI requires typed confirmation). Cascades to all client data. */
export async function deleteClient(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/clients");
}

export async function setNextFollowUp(id: string, date: string | null) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  if (date !== null) z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(date);
  const { error } = await supabase.from("clients").update({ next_follow_up: date }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
