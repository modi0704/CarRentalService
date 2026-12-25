"use server";

import type { AuthError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { fieldErrors, text } from "../form";
import { createClient } from "../supabase/server";
import { emailSchema, logInSchema, newPasswordSchema, passwordHint, signUpSchema } from "./schemas";

export type AuthState = {
  /** One message per field. */
  errors?: Record<string, string>;
  /** A problem that isn't about one field. */
  problem?: string;
  /** What was typed, so the form isn't emptied after an error. Never the password. */
  typed?: { name?: string; email?: string };
  sentTo?: string;
  resent?: boolean;
  notConfirmed?: boolean;
  badLink?: boolean;
  /** The email link was accepted, only the password is still missing. */
  linkAccepted?: boolean;
  done?: boolean;
};

function problemText(error: AuthError) {
  if (error.status === 429) return "Too many tries. Wait a few minutes, then try again.";
  console.error("Login service error:", error.code ?? error.name, error.status);
  return "Something went wrong on our side. Please try again.";
}

/** New owners set up their shop first. */
async function firstPage(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { count } = await supabase.from("memberships").select("*", { count: "exact", head: true });
  if (count !== 0) return "/dashboard";
  return (await supabase.rpc("is_super_admin")).data ? "/admin" : "/welcome";
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = { name: text(form, "name"), email: text(form, "email") };
  const input = signUpSchema.safeParse({ ...typed, password: text(form, "password") });
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { name, email, password } = input.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: name } },
  });
  if (error?.code === "weak_password") return { typed, errors: { password: passwordHint } };
  // Someone already uses this email. The next screen covers that case
  // without telling strangers who has an account.
  if (error && error.code !== "user_already_exists") return { typed, problem: problemText(error) };
  return { sentTo: email };
}

export async function resendConfirmation(_: AuthState, form: FormData): Promise<AuthState> {
  const input = emailSchema.safeParse({ email: text(form, "email") });
  if (!input.success) return { errors: fieldErrors(input.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: input.data.email });
  if (error) return { problem: problemText(error) };
  return { resent: true };
}

export async function confirmEmail(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: text(form, "token") });
  if (error?.status === 429) return { problem: problemText(error) };
  if (error) return { badLink: true };
  redirect(await firstPage(supabase));
}

export async function logIn(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = { email: text(form, "email") };
  const input = logInSchema.safeParse({ ...typed, password: text(form, "password") });
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error?.code === "email_not_confirmed") return { typed, notConfirmed: true };
  if (error?.code === "invalid_credentials") return { typed, problem: "Wrong email or password." };
  if (error) return { typed, problem: problemText(error) };
  redirect(await firstPage(supabase));
}

export async function sendResetLink(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = { email: text(form, "email") };
  const input = emailSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data.email);
  if (error) return { typed, problem: problemText(error) };
  return { sentTo: input.data.email };
}

export async function setNewPassword(before: AuthState, form: FormData): Promise<AuthState> {
  const linkAccepted = before.linkAccepted;
  const input = newPasswordSchema.safeParse({ password: text(form, "password") });
  if (!input.success) return { linkAccepted, errors: fieldErrors(input.error) };

  const supabase = await createClient();
  // The link works once. After it is accepted, the login it created is used.
  if (!linkAccepted) {
    const { error } = await supabase.auth.verifyOtp({
      type: "recovery",
      token_hash: text(form, "token"),
    });
    if (error?.status === 429) return { problem: problemText(error) };
    if (error) return { badLink: true };
  }

  const { error } = await supabase.auth.updateUser({ password: input.data.password });
  if (error?.code === "same_password") {
    return { linkAccepted: true, errors: { password: "This is your old password. Choose a new one." } };
  }
  if (error?.code === "weak_password") return { linkAccepted: true, errors: { password: passwordHint } };
  if (error) return { linkAccepted: true, problem: problemText(error) };

  // Whoever else was logged in with the old password has to log in again.
  await supabase.auth.signOut({ scope: "others" });
  return { done: true };
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
