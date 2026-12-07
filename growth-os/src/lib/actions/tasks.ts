"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { TaskSchema, formToObject } from "@/lib/validation";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

export async function saveTask(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = TaskSchema.safeParse(formToObject(fd));
  if (!parsed.success) return validationError(parsed.error);
  const { error } = id
    ? await supabase.from("tasks").update(parsed.data).eq("id", id)
    : await supabase.from("tasks").insert({ ...parsed.data, source: "manual" });
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Task updated." : "Task added." };
}

export async function setTaskStatus(id: string, status: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const s = z.enum(["pending", "in_progress", "completed", "blocked"]).parse(status);
  const { error } = await supabase.from("tasks").update({ status: s }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function deleteTask(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
