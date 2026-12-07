"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { applyProposal } from "@/lib/proposals";
import type { AiProposal } from "@/lib/types";

export type ProposalResult = { ok: true; resultId: string } | { ok: false; error: string };

/** The user approved an AI proposal: validate again, then write it. */
export async function approveProposal(id: string): Promise<ProposalResult> {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { data, error } = await supabase.from("ai_proposals").select("*").eq("id", id).single();
  if (error || !data) return { ok: false, error: "Proposal not found." };
  const proposal = data as AiProposal;
  if (proposal.status !== "pending") return { ok: false, error: `Already ${proposal.status}.` };
  try {
    const resultId = await applyProposal(supabase, proposal.kind, proposal.payload, proposal.conversation_id);
    await supabase.from("ai_proposals").update({ status: "approved", result_id: resultId, resolved_at: new Date().toISOString() }).eq("id", id);
    revalidatePath("/", "layout");
    return { ok: true, resultId };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to apply";
    await supabase.from("ai_proposals").update({ status: "failed", error: message, resolved_at: new Date().toISOString() }).eq("id", id);
    return { ok: false, error: message };
  }
}

export async function rejectProposal(id: string): Promise<ProposalResult> {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("ai_proposals").update({ status: "rejected", resolved_at: new Date().toISOString() }).eq("id", id).eq("status", "pending");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, resultId: id };
}
