"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/button";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { acceptInvite, createShop } from "@/lib/shop/actions";
import { toSlug } from "@/lib/shop/schemas";

type Invite = { id: string; shop_name: string };

export function Welcome({ invites, host }: { invites: Invite[]; host: string }) {
  const [ownShop, setOwnShop] = useState(false);
  if (ownShop || !invites.length) return <CreateShop host={host} />;

  return (
    <>
      <h1 className="text-title">You&apos;re invited</h1>
      <p className="mt-2 mb-6">Help run a shop on RentaKo: its bookings, cars and payments.</p>
      <div className="space-y-3">
        {invites.map((invite) => (
          <Join key={invite.id} {...invite} />
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOwnShop(true)}
        className="mt-3 min-h-11 w-full font-bold text-blue-700 underline-offset-4 hover:underline"
      >
        Set up my own shop instead
      </button>
    </>
  );
}

function Join({ id, shop_name }: Invite) {
  const [state, action] = useActionState(acceptInvite, {});
  return (
    <form action={action} className="space-y-3">
      {state.problem && <Notice look="error">{state.problem}</Notice>}
      <input type="hidden" name="id" value={id} />
      <SubmitButton className="w-full py-2">Join {shop_name}</SubmitButton>
    </form>
  );
}

function CreateShop({ host }: { host: string }) {
  const [state, action] = useActionState(createShop, {});
  const [name, setName] = useState("");
  const [slug, setSlug] = useState<string>(); // undefined: still follows the name

  return (
    <>
      <h1 className="text-title">Set up your shop</h1>
      <p className="mt-1 mb-6 text-grey">Free for 14 days. No card needed.</p>
      <form action={action} noValidate className="space-y-4">
        {state.problem && <Notice look="error">{state.problem}</Notice>}
        <Field
          label="Shop name"
          name="name"
          autoComplete="organization"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={state.errors?.name}
        />
        <Field
          label="Your booking page link"
          name="slug"
          before={`${host}/`}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          value={slug ?? toSlug(name)}
          onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
          hint="Renters will open this link to book. You can change it later."
          error={state.errors?.slug}
        />
        <Field
          label="City"
          name="city"
          autoComplete="address-level2"
          maxLength={80}
          defaultValue={state.typed?.city}
          error={state.errors?.city}
        />
        <SubmitButton className="w-full">Start free trial</SubmitButton>
      </form>
    </>
  );
}
