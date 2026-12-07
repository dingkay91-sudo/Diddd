"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { CommunicationSchema, DecisionSchema, RecommendationSchema, formToObject } from "@/lib/validation";
import type { FormState } from "@/components/form-bits";
import { dbError, validationError } from "./util";

// ---- Campaign journal (optimization decisions) ------------------------------
export async function saveDecision(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = DecisionSchema.safeParse(formToObject(fd));
  if (!parsed.success) return validationError(parsed.error);
  const { error } = id
    ? await supabase.from("optimization_decisions").update(parsed.data).eq("id", id)
    : await supabase.from("optimization_decisions").insert(parsed.data);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Journal entry saved." };
}

export async function deleteDecision(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("optimization_decisions").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

// ---- Recommendations -------------------------------------------------------
export async function saveRecommendation(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = RecommendationSchema.safeParse(formToObject(fd));
  if (!parsed.success) return validationError(parsed.error);
  const { error } = await supabase.from("ai_recommendations").insert(parsed.data);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Recommendation saved." };
}

export async function updateRecommendation(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = z
    .object({
      id: z.uuid(),
      status: z.enum(["proposed", "accepted", "implemented", "rejected", "dismissed"]),
      outcome_notes: z.string().max(5000).optional().transform((v) => (v?.trim() ? v.trim() : null)),
    })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return validationError(parsed.error);
  const { data: current } = await supabase.from("ai_recommendations").select("implemented_at").eq("id", parsed.data.id).single();
  const { error } = await supabase
    .from("ai_recommendations")
    .update({
      status: parsed.data.status,
      outcome_notes: parsed.data.outcome_notes,
      implemented_at: parsed.data.status === "implemented" ? (current?.implemented_at ?? new Date().toISOString()) : null,
    })
    .eq("id", parsed.data.id);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Recommendation updated." };
}

// ---- Client communications -------------------------------------------------
export async function saveCommunication(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = CommunicationSchema.safeParse(formToObject(fd));
  if (!parsed.success) return validationError(parsed.error);
  const { error } = await supabase.from("client_communications").insert(parsed.data);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Communication logged." };
}

export async function setFollowUpDone(id: string, done: boolean) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("client_communications").update({ follow_up_done: done }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function deleteCommunication(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("client_communications").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
