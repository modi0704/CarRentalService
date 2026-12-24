import { z } from "zod";
import { mobile, optional, words } from "../rules";

export const destinationSchema = z.object({
  destination: z.string().trim().min(2, "Enter where you're going.").max(120, "Use 120 characters or fewer."),
});
export const renterSchema = z.object({
  name: words("Enter your full name."),
  phone: mobile,
  contact: optional(z.string().min(3, "Too short.").max(120, "Use 120 characters or fewer.")),
});

/** "rk 2026 4821" becomes "RK-2026-4821". */
export const toCode = (input: string) => input.replace(/\D/g, "").replace(/^(\d{4})(\d+)$/, "RK-$1-$2");
export const findSchema = z.object({
  code: z
    .string()
    .transform(toCode)
    .pipe(z.string().regex(/^RK-\d{4}-\d{4,12}$/, "Enter the whole number, such as RK-2026-4821.")),
  phone: mobile,
});
export const bookingSchema = destinationSchema.extend(renterSchema.shape);
