import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isEmailAllowed, supabaseEnv } from "@/lib/env";

/** Supabase client bound to the signed-in user's session (RLS applies). */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = supabaseEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

export type AuthedContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string | null;
};

/**
 * Data-access-layer entry point. Verifies the JWT, enforces the email
 * allow-list and returns a user-scoped client. Redirects to /login otherwise.
 */
export const requireUser = cache(async (): Promise<AuthedContext> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) redirect("/login");
  const email = (claims.email as string | undefined) ?? null;
  if (!isEmailAllowed(email)) {
    await supabase.auth.signOut();
    redirect("/login?error=not_allowed");
  }
  return { supabase, userId: claims.sub, email };
});

/** Same as requireUser but returns null instead of redirecting (for route handlers). */
export async function getUserOrNull(): Promise<AuthedContext | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  const email = (claims.email as string | undefined) ?? null;
  if (!isEmailAllowed(email)) return null;
  return { supabase, userId: claims.sub, email };
}
