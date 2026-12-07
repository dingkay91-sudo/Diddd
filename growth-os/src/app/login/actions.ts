"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isEmailAllowed, isSupabaseConfigured } from "@/lib/env";
import type { FormState } from "@/components/form-bits";

const Schema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

function safeNext(next?: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return { error: "Supabase is not configured. Add the environment variables first." };
  const parsed = Schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  if (!isEmailAllowed(parsed.data.email)) return { error: "This email is not allowed to access this workspace." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) return { error: error.message === "Invalid login credentials" ? "Incorrect email or password." : error.message };
  redirect(safeNext(parsed.data.next));
}

export async function sendMagicLink(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return { error: "Supabase is not configured. Add the environment variables first." };
  const email = z.email().safeParse(formData.get("email"));
  if (!email.success) return { fieldErrors: { email: ["Enter a valid email"] } };
  if (!isEmailAllowed(email.data)) return { error: "This email is not allowed to access this workspace." };
  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${origin}/auth/callback`, shouldCreateUser: false },
  });
  if (error) return { error: error.message };
  return { ok: true, message: "Check your inbox for a sign-in link." };
}
