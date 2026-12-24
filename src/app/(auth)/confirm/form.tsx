"use client";

import { useActionState } from "react";
import { ButtonLink, SubmitButton } from "@/components/button";
import { Notice } from "@/components/notice";
import { confirmEmail } from "@/lib/auth/actions";
import { useToken } from "../token";

// A button, not automatic: some mail apps open links by themselves to scan
// them, and that would use up the one-time link before the owner taps it.
export function ConfirmForm() {
  const token = useToken();
  const [state, action] = useActionState(confirmEmail, {});

  if (state.badLink || token === "") {
    return (
      <>
        <h1 className="text-title">This link doesn&apos;t work</h1>
        <p className="mt-2 mb-6">
          It&apos;s too old or was already used. Log in. If your email isn&apos;t confirmed yet, you can get a new link
          there.
        </p>
        <ButtonLink href="/login" className="w-full">
          Log in
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      <h1 className="text-title">Almost done</h1>
      <p className="mt-2 mb-6">Confirm your email to open your dashboard.</p>
      <form action={action} className="space-y-4">
        {state.problem && <Notice look="error">{state.problem}</Notice>}
        <input type="hidden" name="token" value={token ?? ""} />
        <SubmitButton className="w-full">Confirm my email</SubmitButton>
      </form>
    </>
  );
}
