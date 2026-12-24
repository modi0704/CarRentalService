"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/button";
import { Notice } from "@/components/notice";
import { resendConfirmation } from "@/lib/auth/actions";

export function ResendButton({ email }: { email: string }) {
  const [state, action] = useActionState(resendConfirmation, {});
  if (state.resent) return <Notice look="good">We sent a new link.</Notice>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="email" value={email} />
      {state.problem && <Notice look="error">{state.problem}</Notice>}
      <SubmitButton look="second" className="w-full">
        Send the link again
      </SubmitButton>
    </form>
  );
}

export function CheckEmail({ email, children }: { email: string; children: React.ReactNode }) {
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG */}
      <img src="/icons/message.svg" alt="" width={56} height={56} />
      <h1 className="mt-3 text-title">Check your email</h1>
      <p className="mt-2">
        We sent a link to <strong className="break-words">{email}</strong>. It works for 1 hour.
      </p>
      {children}
    </div>
  );
}
