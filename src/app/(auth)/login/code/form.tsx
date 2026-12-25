"use client";

import { useActionState } from "react";
import { SubmitButton, buttonStyle } from "@/components/button";
import { CopyButton } from "@/components/copy-button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { adminCode } from "@/lib/auth/actions";

export function CodeForm({ connected }: { connected: boolean }) {
  const [{ phone, problem, errors }, action] = useActionState(adminCode, {});

  if (!connected && !phone)
    return (
      <>
        <h1 className="text-title">Protect your admin account</h1>
        <p className="mt-2">
          This account can change every shop. From now on you log in with your password and a code from your phone.
        </p>
        <p className="mt-3 mb-6">
          Install <strong>Google Authenticator</strong> on your phone first. Another app that makes login codes is fine too.
        </p>
        <form action={action} className="space-y-4">
          {problem && <Notice look="error">{problem}</Notice>}
          <input type="hidden" name="connect" value="yes" />
          <SubmitButton className="w-full">Connect my phone</SubmitButton>
        </form>
      </>
    );

  return (
    <>
      <h1 className="text-title">{phone ? "Connect your phone" : "Enter your code"}</h1>
      {phone ? (
        <div className="mt-2 mb-6 space-y-4">
          <p>In the app, add an account and scan this picture.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- made for this account, never saved */}
          <img src={phone.picture} alt="Picture to scan with the app" className="mx-auto size-48 rounded-field border border-line bg-white p-2" />
          <div className="space-y-3 rounded-field bg-page p-3.5 text-row">
            <p>Is the app on this same phone? Then you can&apos;t scan it. Open the app from here, or copy the key into it.</p>
            <a href={phone.link} className={buttonStyle("second", "w-full")}>
              Open the app
            </a>
            <div className="flex items-center justify-between gap-2">
              <code className="min-w-0 break-all">{phone.key}</code>
              <CopyButton text={phone.key}>Copy</CopyButton>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-2 mb-6">Open the app on your phone. It shows a new code for RentaKo every 30 seconds.</p>
      )}
      <form action={action} noValidate className="space-y-4">
        {problem && <Notice look="error">{problem}</Notice>}
        <Field
          label="6-number code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          autoFocus={!phone}
          error={errors?.code}
        />
        <SubmitButton className="w-full">{phone ? "Finish" : "Continue"}</SubmitButton>
      </form>
      {!phone && (
        <p className="mt-4 text-row text-grey">
          New phone, or lost it? The RentaKo guide for going online tells you how to connect a new one.
        </p>
      )}
    </>
  );
}
