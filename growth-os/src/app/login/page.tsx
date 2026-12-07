import type { Metadata } from "next";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const configured = isSupabaseConfigured();
  return (
    <main className="flex min-h-screen items-center justify-center bg-navy p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-xl font-bold text-white">D</div>
          <div>
            <h1 className="text-lg font-semibold tracking-wide text-white">DIDI GROWTH OS</h1>
            <p className="text-sm text-white/60">Private workspace — sign in to continue</p>
          </div>
        </div>
        <div className="rounded-xl bg-white p-6 shadow-xl">
          {error === "not_allowed" && (
            <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">That account is not allowed to use this workspace.</p>
          )}
          {error === "auth_callback" && (
            <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">The sign-in link was invalid or expired.</p>
          )}
          {configured ? (
            <LoginForm next={next} />
          ) : (
            <div className="space-y-2 text-sm text-foreground">
              <p className="font-medium text-navy">Setup required</p>
              <p className="text-muted-foreground">
                Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>.env.local</code> (see README), then restart the app.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
