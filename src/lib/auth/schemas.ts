import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const passwordHint = "At least 8 characters, with a letter and a number.";

const newPassword = z
  .string()
  .min(8, passwordHint)
  .max(72, "Use 72 characters or fewer.")
  .regex(/[a-zA-Z]/, passwordHint)
  .regex(/[0-9]/, passwordHint);

export const signUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80, "Use a shorter name."),
  email,
  password: newPassword,
});

export const logInSchema = z.object({ email, password: z.string().min(1, "Enter your password.") });
export const emailSchema = z.object({ email });
export const newPasswordSchema = z.object({ password: newPassword });
export const codeSchema = z.object({
  code: z
    .string()
    .transform((typed) => typed.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "Enter the 6 numbers from the app.")),
});
