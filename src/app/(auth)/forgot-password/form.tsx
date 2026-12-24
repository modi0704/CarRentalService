"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { sendResetLink } from "@/lib/auth/actions";
import { CheckEmail } from "../sent";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(sendResetLink, {});

  if (state.sentTo) {
    return (
      <CheckEmail email={state.sentTo}>
        <p className="mt-3 text-row text-grey">
          Nothing there? Look in your spam folder, and check that this is the email you signed up with.
        </p>
      </CheckEmail>
    );
  }

  return (
    <>
      <h1 className="text-title">Forgot your password?</h1>
      <p className="mt-1 mb-6 text-grey">Enter your email. We&apos;ll send you a link to choose a new one.</p>
      <form action={action} noValidate className="space-y-4">
        {state.problem && <Notice look="error">{state.problem}</Notice>}
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.typed?.email}
          error={state.errors?.email}
        />
        <SubmitButton className="w-full">Send link</SubmitButton>
      </form>
      <p className="mt-6 text-center">
        <Link href="/login" className="font-bold text-blue-700 underline-offset-4 hover:underline">
          Back to log in
        </Link>
      </p>
    </>
  );
}
