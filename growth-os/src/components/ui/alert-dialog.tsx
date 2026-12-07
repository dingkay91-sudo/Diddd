"use client";
import * as React from "react";
import * as A from "@radix-ui/react-alert-dialog";
import { Button } from "./button";

/**
 * Confirmation gate for destructive actions. Renders a trigger button; the
 * action only runs after the user confirms.
 */
export function ConfirmButton({
  trigger,
  title,
  description,
  confirmLabel = "Confirm",
  onConfirm,
  variant = "outline",
  size = "sm",
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  variant?: "outline" | "destructive" | "ghost" | "secondary";
  size?: "sm" | "default" | "icon";
}) {
  const [pending, setPending] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  return (
    <A.Root open={open} onOpenChange={setOpen}>
      <A.Trigger asChild>
        <Button variant={variant} size={size} type="button">
          {trigger}
        </Button>
      </A.Trigger>
      <A.Portal>
        <A.Overlay className="fixed inset-0 z-50 bg-navy/40" />
        <A.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-white p-6 shadow-xl">
          <A.Title className="text-lg font-semibold text-navy">{title}</A.Title>
          <A.Description className="mt-2 text-sm text-muted-foreground">{description}</A.Description>
          <div className="mt-6 flex justify-end gap-2">
            <A.Cancel asChild>
              <Button variant="outline" disabled={pending}>Cancel</Button>
            </A.Cancel>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } finally {
                  setPending(false);
                }
              }}
            >
              {pending ? "Working…" : confirmLabel}
            </Button>
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  );
}
