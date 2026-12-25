"use client";

import { useActionState } from "react";
import { ButtonLink, SubmitButton } from "@/components/button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { setNewPassword } from "@/lib/auth/actions";
import { passwordHint } from "@/lib/auth/schemas";
import { useToken } from "../token";

export function NewPasswordForm() {
  const token = useToken();
  const [state, action] = useActionState(setNewPassword, {});

  if (state.done) {
    return (
      <>
        <h1 className="text-title">Password changed</h1>
        <p className="mt-2 mb-6">You&apos;re logged in. Use your new password next time.</p>
        <ButtonLink href="/dashboard" className="w-full">
          Go to dashboard
        </ButtonLink>
      </>
    );
  }

  if (state.badLink || token === "") {
    return (
      <>
        <h1 className="text-title">This link doesn&apos;t work</h1>
        <p className="mt-2 mb-6">It&apos;s too old or was already used. Ask for a new one.</p>
        <ButtonLink href="/forgot-password" className="w-full">
          Get a new link
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      <h1 className="mb-6 text-title">Choose a new password</h1>
      <form action={action} noValidate className="space-y-4">
        {state.problem && <Notice look="error">{state.problem}</Notice>}
        <input type="hidden" name="token" value={token ?? ""} />
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint={passwordHint}
          error={state.errors?.password}
        />
        {state.needsCode && (
          <Field
            label="Code from your phone"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            hint="This account needs it for a new password. Type your new password again too."
            error={state.errors?.code}
          />
        )}
        <SubmitButton className="w-full">Save password</SubmitButton>
      </form>
    </>
  );
}
