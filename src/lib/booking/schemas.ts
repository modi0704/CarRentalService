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
export const bookingSchema = destinationSchema.extend(renterSchema.shape);
