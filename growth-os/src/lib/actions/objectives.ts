"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { ObjectiveSchema, formToObject } from "@/lib/validation";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

export async function saveObjective(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = ObjectiveSchema.safeParse(formToObject(fd));
  if (!parsed.success) return validationError(parsed.error);
  const row = { ...parsed.data, manual_actual_updated_at: parsed.data.manual_actual !== null ? new Date().toISOString() : null };
  const { error } = id
    ? await supabase.from("client_objectives").update(row).eq("id", id)
    : await supabase.from("client_objectives").insert(row);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Objective saved." };
}

export async function updateObjectiveActual(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = z
    .object({ id: z.uuid(), manual_actual: z.coerce.number({ error: "Enter a number" }) })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return validationError(parsed.error);
  const { error } = await supabase
    .from("client_objectives")
    .update({ manual_actual: parsed.data.manual_actual, manual_actual_updated_at: new Date().toISOString() })
    .eq("id", parsed.data.id);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Result updated." };
}

export async function deleteObjective(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("client_objectives").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
