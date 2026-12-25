"use server";

import type { AuthError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { fieldErrors, text } from "../form";
import { loginClient } from "../supabase/login";
import { createClient } from "../supabase/server";
import { codeSchema, emailSchema, logInSchema, newPasswordSchema, passwordHint, signUpSchema } from "./schemas";
import { getUser, isSuperAdmin } from "./user";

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
  /** This account has a two-step code, so a new password needs it too. */
  needsCode?: boolean;
  done?: boolean;
};

function problemText(error: AuthError) {
  if (error.status === 429) return "Too many tries. Wait a few minutes, then try again.";
  console.error("Login service error:", error.code ?? error.name, error.status);
  return "Something went wrong on our side. Please try again.";
}

/** New owners set up their shop first. */
async function firstPage() {
  const supabase = await createClient();
  const { count } = await supabase.from("memberships").select("*", { count: "exact", head: true });
  if (count !== 0) return "/dashboard";
  return (await supabase.rpc("is_super_admin")).data ? "/admin" : "/welcome";
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = { name: text(form, "name"), email: text(form, "email") };
  const input = signUpSchema.safeParse({ ...typed, password: text(form, "password") });
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { name, email, password } = input.data;
  const login = await loginClient();
  const { error } = await login.signUp({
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

  const login = await loginClient();
  const { error } = await login.resend({ type: "signup", email: input.data.email });
  if (error) return { problem: problemText(error) };
  return { resent: true };
}

export async function confirmEmail(_: AuthState, form: FormData): Promise<AuthState> {
  const login = await loginClient();
  const { error } = await login.verifyOtp({ type: "email", token_hash: text(form, "token") });
  if (error?.status === 429) return { problem: problemText(error) };
  if (error) return { badLink: true };
  redirect(await firstPage());
}

export async function logIn(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = { email: text(form, "email") };
  const input = logInSchema.safeParse({ ...typed, password: text(form, "password") });
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const login = await loginClient();
  const { error } = await login.signInWithPassword(input.data);
  if (error?.code === "email_not_confirmed") return { typed, notConfirmed: true };
  if (error?.code === "invalid_credentials") return { typed, problem: "Wrong email or password." };
  if (error) return { typed, problem: problemText(error) };
  redirect(await firstPage());
}

export async function sendResetLink(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = { email: text(form, "email") };
  const input = emailSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const login = await loginClient();
  const { error } = await login.resetPasswordForEmail(input.data.email);
  if (error) return { typed, problem: problemText(error) };
  return { sentTo: input.data.email };
}

export async function setNewPassword(before: AuthState, form: FormData): Promise<AuthState> {
  const linkAccepted = before.linkAccepted;
  const { needsCode } = before;
  const input = newPasswordSchema.safeParse({ password: text(form, "password") });
  if (!input.success) return { linkAccepted, needsCode, errors: fieldErrors(input.error) };

  const login = await loginClient();
  // The link works once. After it is accepted, the login it created is used.
  if (!linkAccepted) {
    const { error } = await login.verifyOtp({
      type: "recovery",
      token_hash: text(form, "token"),
    });
    if (error?.status === 429) return { problem: problemText(error) };
    if (error) return { badLink: true };
  }

  if (before.needsCode) {
    const wrong = await checkCode(login, text(form, "code"));
    if (wrong) return { linkAccepted: true, needsCode: true, ...wrong };
  }

  const { error } = await login.updateUser({ password: input.data.password });
  if (error?.code === "insufficient_aal") return { linkAccepted: true, needsCode: true };
  if (error?.code === "same_password") {
    return { linkAccepted: true, errors: { password: "This is your old password. Choose a new one." } };
  }
  if (error?.code === "weak_password") return { linkAccepted: true, errors: { password: passwordHint } };
  if (error) return { linkAccepted: true, problem: problemText(error) };

  // Whoever else was logged in with the old password has to log in again.
  await login.signOut({ scope: "others" });
  return { done: true };
}

export async function logOut() {
  await (await loginClient()).signOut({ scope: "local" });
  redirect("/login");
}

// The code from an app on the phone. Only the RentaKo admin needs it.

type Login = Awaited<ReturnType<typeof loginClient>>;

/** Gives the errors when the code is wrong, or nothing when it's right. */
async function checkCode(login: Login, typed: string, phone?: string): Promise<AuthState | undefined> {
  const input = codeSchema.safeParse({ code: typed });
  if (!input.success) return { errors: fieldErrors(input.error) };
  const factorId = phone ?? (await login.mfa.listFactors()).data?.totp[0]?.id;
  if (!factorId) return { problem: "This account has no code yet. Log in again." };
  const { error } = await login.mfa.challengeAndVerify({ factorId, code: input.data.code });
  if (!error) return;
  if (error.code === "mfa_verification_failed")
    return { errors: { code: "This code is wrong or too old. Enter the newest one from the app." } };
  return { problem: problemText(error) };
}

export type CodeState = AuthState & {
  /** What the app on the phone needs to make codes for this account. */
  phone?: { id: string; picture: string; key: string; link: string };
};

/** First gives the picture to scan, on a phone that isn't connected yet. After that it checks the code. */
export async function adminCode({ phone }: CodeState, form: FormData): Promise<CodeState> {
  await getUser();
  if (!(await isSuperAdmin())) redirect("/dashboard");
  const login = await loginClient();

  if (form.has("connect")) {
    const { data: phones, error } = await login.mfa.listFactors();
    if (error) return { problem: problemText(error) };
    if (phones.totp.length) redirect("/login/code"); // connected in the meantime
    for (const { id } of phones.all) await login.mfa.unenroll({ factorId: id }); // started and never finished
    const made = await login.mfa.enroll({ factorType: "totp", issuer: "RentaKo", friendlyName: "Phone" });
    if (made.error) return { problem: problemText(made.error) };
    const { id, totp } = made.data;
    return { phone: { id, picture: totp.qr_code, key: totp.secret, link: totp.uri } };
  }

  const wrong = await checkCode(login, text(form, "code"), phone?.id);
  if (wrong) return { phone, ...wrong };
  redirect("/admin");
}
