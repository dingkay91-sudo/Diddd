"use client";
import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { Field, FormError, FormSuccess, SubmitButton } from "@/components/form-bits";
import { sendMagicLink, signIn } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [mode, setMode] = useState<"password" | "link">("password");
  const [pwState, pwAction] = useActionState(signIn, undefined);
  const [linkState, linkAction] = useActionState(sendMagicLink, undefined);
  const state = mode === "password" ? pwState : linkState;

  return (
    <form action={mode === "password" ? pwAction : linkAction} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next ?? "/"} />
      <FormError state={state} />
      <FormSuccess state={state} />
      <Field label="Email" name="email" state={state}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      {mode === "password" && (
        <Field label="Password" name="password" state={state}>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
      )}
      <SubmitButton className="w-full" pendingText={mode === "password" ? "Signing in…" : "Sending…"}>
        {mode === "password" ? "Sign in" : "Email me a sign-in link"}
      </SubmitButton>
      <button
        type="button"
        onClick={() => setMode(mode === "password" ? "link" : "password")}
        className="text-center text-xs text-muted-foreground hover:text-brand"
      >
        {mode === "password" ? "Use a magic link instead" : "Use password instead"}
      </button>
    </form>
  );
}
