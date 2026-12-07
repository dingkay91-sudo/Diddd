"use client";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import { FormError, SubmitButton, type FormState } from "@/components/form-bits";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/**
 * A dialog wrapping a server-action form. Closes on success; the server
 * action's revalidatePath refreshes the page data.
 */
export function ActionDialog({
  trigger,
  triggerVariant = "outline",
  triggerSize = "sm",
  title,
  description,
  action,
  submitLabel = "Save",
  wide,
  children,
}: {
  trigger: ReactNode;
  triggerVariant?: ButtonProps["variant"];
  triggerSize?: ButtonProps["size"];
  title: string;
  description?: string;
  action: Action;
  submitLabel?: string;
  wide?: boolean;
  children: (state: FormState) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [instance, setInstance] = useState(0);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setInstance((i) => i + 1);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={triggerVariant} size={triggerSize} type="button">{trigger}</Button>
      </DialogTrigger>
      <DialogContent className={wide ? "max-w-2xl" : undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogForm key={instance} action={action} submitLabel={submitLabel} onDone={() => setOpen(false)}>
          {children}
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}

function DialogForm({ action, submitLabel, onDone, children }: { action: Action; submitLabel: string; onDone: () => void; children: (s: FormState) => ReactNode }) {
  const [state, formAction] = useActionState(action, undefined);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError state={state} />
      <div className="grid gap-4 sm:grid-cols-2">{children(state)}</div>
      <div className="flex justify-end gap-2">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
