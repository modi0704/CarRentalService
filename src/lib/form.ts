import type { z } from "zod";

/** What a form gets back after it is sent. */
export type FormState = {
  /** One message per field. */
  errors?: Record<string, string>;
  /** A problem that isn't about one field. */
  problem?: string;
  /** What was typed, so the form isn't emptied after an error. */
  typed?: Record<string, string>;
  /** Set when it was saved. A new number each time. */
  savedAt?: number;
};

export const text = (form: FormData, key: string) => String(form.get(key) ?? "");

export const typedIn = (form: FormData, keys: readonly string[]) =>
  Object.fromEntries(keys.map((key) => [key, text(form, key)]));

export function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}
