"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { logIn } from "@/lib/auth/actions";
import { ResendButton } from "../sent";

export function LogInForm() {
  const [state, action] = useActionState(logIn, {});

  return (
    <>
      <h1 className="mb-6 text-title">Log in</h1>
      {state.notConfirmed && state.typed?.email && (
        <div className="mb-6 space-y-3">
          <Notice look="error">Confirm your email first. Open the link we sent you.</Notice>
          <ResendButton email={state.typed.email} />
        </div>
      )}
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
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={state.errors?.password}
        />
        <Link
          href="/forgot-password"
          className="-my-1 inline-flex min-h-11 items-center font-bold text-blue-700 underline-offset-4 hover:underline"
        >
          Forgot password?
        </Link>
        <SubmitButton className="w-full">Log in</SubmitButton>
      </form>
      <p className="mt-6 text-center">
        New here?{" "}
        <Link href="/signup" className="font-bold text-blue-700 underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
