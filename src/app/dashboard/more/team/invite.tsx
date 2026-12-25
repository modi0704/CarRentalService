"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { inviteAdmin } from "@/lib/shop/actions";

export function InviteForm({ full, max, waiting }: { full: boolean; max: number | null; waiting: string[] }) {
  const [state, action] = useActionState(inviteAdmin, {});
  return (
    <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
      <div>
        <h2 className="text-section">Invite someone</h2>
        <p className="mt-0.5 text-row text-grey">
          They can work on bookings and cars. Only you can change the settings and team.
        </p>
      </div>
      {state.invited && waiting.includes(state.invited) && (
        <Notice look="good">Invite ready. Tap &quot;Copy invite&quot; above and send it to {state.invited}.</Notice>
      )}
      {full ? (
        <Notice look="info">
          {max === 1
            ? "Your plan is for 1 person."
            : `Your team is full. Your plan allows ${max} people, waiting invites included.`}{" "}
          <Link href="/dashboard/plan" className="underline underline-offset-4">
            See plans
          </Link>
        </Notice>
      ) : (
        <form action={action} noValidate className="space-y-4">
          {state.problem && <Notice look="error">{state.problem}</Notice>}
          <Field
            label="Their email"
            name="email"
            type="email"
            autoComplete="off"
            defaultValue={state.typed?.email}
            error={state.errors?.email}
          />
          <SubmitButton className="w-full sm:w-48">Invite</SubmitButton>
        </form>
      )}
    </section>
  );
}
