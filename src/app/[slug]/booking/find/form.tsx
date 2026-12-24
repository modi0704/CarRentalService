"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { openBooking } from "@/lib/booking/actions";

export function FindForm({ slug }: { slug: string }) {
  const [{ typed, errors, problem }, action] = useActionState(openBooking, {});
  return (
    <form action={action} noValidate className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
      <input type="hidden" name="slug" value={slug} />
      <Field
        label="Booking number"
        name="code"
        maxLength={24}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        defaultValue={typed?.code}
        hint="Such as RK-2026-4821."
        error={errors?.code}
      />
      <Field
        label="Mobile number"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={20}
        defaultValue={typed?.phone}
        hint="The one you booked with."
        error={errors?.phone}
      />
      {problem && <Notice look="error">{problem}</Notice>}
      <SubmitButton className="w-full">Open my booking</SubmitButton>
    </form>
  );
}
