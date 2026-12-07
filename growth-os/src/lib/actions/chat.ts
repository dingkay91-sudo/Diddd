"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";

export async function deleteConversation(id: string) {
  const { supabase } = await requireUser();
  z.uuid().parse(id);
  const { error } = await supabase.from("chat_conversations").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/assistant");
  redirect("/assistant");
}
