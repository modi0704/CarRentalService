"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { signUp } from "@/lib/auth/actions";
import { passwordHint } from "@/lib/auth/schemas";
import { CheckEmail, ResendButton } from "../sent";

export function SignUpForm() {
  const [state, action] = useActionState(signUp, {});

  if (state.sentTo) {
    return (
      <CheckEmail email={state.sentTo}>
        <p className="mt-3 mb-6 text-row text-grey">
          Nothing there? Look in your spam folder. If you already have an account,{" "}
          <Link href="/login" className="font-bold text-blue-700 underline underline-offset-4">
            log in
          </Link>{" "}
          instead.
        </p>
        <ResendButton email={state.sentTo} />
      </CheckEmail>
    );
  }

  return (
    <>
      <h1 className="text-title">Create your account</h1>
      <p className="mt-1 mb-6 text-grey">For car rental shops and their team.</p>
      <form action={action} noValidate className="space-y-4">
        {state.problem && <Notice look="error">{state.problem}</Notice>}
        <Field
          label="Your name"
          name="name"
          autoComplete="name"
          defaultValue={state.typed?.name}
          error={state.errors?.name}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.typed?.email}
          error={state.errors?.email}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint={passwordHint}
          error={state.errors?.password}
        />
        <SubmitButton className="w-full">Create account</SubmitButton>
        <p className="text-row text-grey">
          By creating an account you agree to the{" "}
          <Link href="/terms" target="_blank" className="underline underline-offset-4">
            Terms
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" target="_blank" className="underline underline-offset-4">
            Privacy Policy
          </Link>
          .
        </p>
      </form>
      <p className="mt-6 text-center">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-blue-700 underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
