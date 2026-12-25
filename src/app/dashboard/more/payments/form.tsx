"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { PictureField } from "@/components/picture-field";
import { savePayments } from "@/lib/shop/actions";
import { cantSave } from "@/lib/shop/can-save";
import type { Shop } from "@/lib/shop/shop";
import { Section, SettingsForm } from "../../settings-form";

export function PaymentsForm({ shop, gcashQr, mayaQr }: { shop: Shop; gcashQr: string | null; mayaQr: string | null }) {
  const [state, action] = useActionState(savePayments, {});

  const field = (name: keyof Shop & string, label: string, more: Partial<React.ComponentProps<typeof Field>> = {}) => (
    <Field
      label={label}
      name={name}
      autoComplete="off"
      maxLength={80}
      defaultValue={state.typed?.[name] ?? String(shop[name] ?? "")}
      error={state.errors?.[name]}
      {...more}
    />
  );
  const wallet = (id: "gcash" | "maya", title: string, qr: string | null) => (
    <Section title={title}>
      <div className="grid gap-4 sm:grid-cols-2">
        {field(`${id}_number`, "Mobile number", { type: "tel", inputMode: "numeric", placeholder: "09XX XXX XXXX" })}
        {field(`${id}_name`, "Name on the account")}
      </div>
      <PictureField
        kind={`${id}_qr_url`}
        label={`${title} QR code`}
        hint={`Optional. Save your QR code from the ${title} app, then choose it here.`}
        url={qr}
        disabled={!!cantSave(shop)}
      />
    </Section>
  );

  return (
    <SettingsForm state={state} action={action} viewOnly={cantSave(shop)}>
      {wallet("gcash", "GCash", gcashQr)}
      {wallet("maya", "Maya", mayaQr)}
      <Section title="Bank">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("bank_name", "Bank")}
          {field("bank_account_name", "Name on the account")}
          {field("bank_account_number", "Account number", { inputMode: "numeric" })}
        </div>
      </Section>
    </SettingsForm>
  );
}
