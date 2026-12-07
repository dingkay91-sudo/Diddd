"use client";
import { useTransition, type ReactNode } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Delete with a confirmation step. `action` is a server action bound to its arguments. */
export function DeleteButton({ action, what, label }: { action: () => Promise<void>; what: string; label?: ReactNode }) {
  return (
    <ConfirmButton
      trigger={label ?? <Trash2 className="text-muted-foreground" />}
      variant="ghost"
      size={label ? "sm" : "icon"}
      title={`Delete ${what}?`}
      description={`This permanently deletes the ${what}. This cannot be undone.`}
      confirmLabel="Delete"
      onConfirm={action}
    />
  );
}

/** Runs a bound server action immediately (non-destructive actions). */
export function ActionButton({ action, children, ...props }: ButtonProps & { action: () => Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <Button {...props} disabled={pending || props.disabled} onClick={() => start(() => action())}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {children}
    </Button>
  );
}

/** A select that fires a server action on change. */
export function ActionSelect({ value, options, onChangeAction, label }: { value: string; options: readonly (readonly [string, string])[]; onChangeAction: (v: string) => Promise<void>; label: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={label}
      value={value}
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value;
        start(() => onChangeAction(v));
      }}
      className="h-8 rounded-md border border-border bg-white px-2 text-xs disabled:opacity-50"
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>{l}</option>
      ))}
    </select>
  );
}
