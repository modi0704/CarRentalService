import { z } from "zod";

// Form checks that more than one form uses.

/** An empty box becomes null, so the database knows it isn't filled in. */
export const optional = (schema: z.ZodType<string, string>) =>
  z
    .string()
    .trim()
    .transform((value) => value || null)
    .pipe(schema.nullable());

export const words = (empty: string) => z.string().trim().min(2, empty).max(80, "Use 80 characters or fewer.");

const toNumber = (value: string) => Number(value.replace(/[₱,\s]/g, "") || NaN);
const between = (min: number, max: number, message: string) =>
  z.number(message).int("Use a whole number.").min(min, message).max(max, message);

export const wholeNumber = (min: number, max: number, message: string) =>
  z.string().transform(toNumber).pipe(between(min, max, message));

export const optionalNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .transform((value) => (value.trim() ? toNumber(value) : null))
    .pipe(between(min, max, message).nullable());

/** "+63 917 123 4567" becomes "09171234567". */
export const toMobile = (input: string) => input.replace(/[\s()-]/g, "").replace(/^(\+?63)(?=9)/, "0");
const mobileNumber = z.string().regex(/^09\d{9}$/, "Enter an 11-digit mobile number.");
export const mobile = z.string().transform(toMobile).pipe(mobileNumber);
export const optionalMobile = z
  .string()
  .transform((value) => toMobile(value) || null)
  .pipe(mobileNumber.nullable());
