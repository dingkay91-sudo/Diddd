import "server-only";
import { z } from "zod";
import type { FormState } from "@/components/form-bits";

export function validationError(err: z.ZodError): FormState {
  const flat = z.flattenError(err);
  return {
    error: flat.formErrors[0] ?? "Please fix the highlighted fields.",
    fieldErrors: flat.fieldErrors as Record<string, string[]>,
  };
}

export function dbError(message: string): FormState {
  console.error("[db]", message);
  return { error: `Could not save: ${message}` };
}

export class ActionError extends Error {}
