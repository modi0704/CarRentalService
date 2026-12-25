"use client";

import { useActionState } from "react";
import { Choice } from "@/components/choice";
import { Field } from "@/components/field";
import { saveRules } from "@/lib/shop/actions";
import { cantSave } from "@/lib/shop/can-save";
import type { Shop } from "@/lib/shop/shop";
import { Section, SettingsForm } from "../../settings-form";

export function RulesForm({ shop }: { shop: Shop }) {
  const [state, action] = useActionState(saveRules, {});
  const { typed, errors } = state;
  const isFixed = shop.reservation_fee_type === "fixed";

  return (
    <SettingsForm state={state} action={action} viewOnly={cantSave(shop)}>
      <Section title="Reservation fee" text="What a renter pays to reserve a car. It counts toward the total.">
        <Choice
          name="fee_type"
          label="Type of fee"
          options={{ fixed: "Same amount every time", percent: "Percent of the rent" }}
          defaultValue={typed?.fee_type ?? shop.reservation_fee_type}
        />
        <div className="hidden group-has-[[value=fixed]:checked]:block">
          <Field
            label="Amount"
            name="fixed_fee"
            inputMode="numeric"
            before="₱"
            defaultValue={typed?.fixed_fee ?? (isFixed ? shop.reservation_fee_value : 500)}
            error={errors?.fixed_fee}
          />
        </div>
        <div className="hidden group-has-[[value=percent]:checked]:block">
          <Field
            label="Percent"
            name="percent_fee"
            inputMode="numeric"
            after="%"
            defaultValue={typed?.percent_fee ?? (isFixed ? 20 : shop.reservation_fee_value)}
            hint="Example: 20% of a ₱3,600 rental is ₱720."
            error={errors?.percent_fee}
          />
        </div>
      </Section>
      <Section title="Time to pay">
        <Field
          label="Keep the car for"
          name="hold_hours"
          inputMode="numeric"
          after="hours"
          defaultValue={typed?.hold_hours ?? shop.hold_hours}
          hint="No payment by then? The car is free for others again."
          error={errors?.hold_hours}
        />
      </Section>
      <Section title="If a renter cancels">
        <Choice
          name="cancel_rule"
          label="Reservation fee"
          options={{ non_refundable: "No refund", refundable_before: "Refund if cancelled early" }}
          defaultValue={typed?.cancel_rule ?? shop.cancel_rule}
        />
        <div className="hidden group-has-[[value^=refundable]:checked]:block">
          <Field
            label="Cancel at least"
            name="cancel_hours"
            inputMode="numeric"
            after="hours before pickup"
            defaultValue={typed?.cancel_hours ?? shop.cancel_hours ?? 24}
            hint="You send the refund yourself. RentaKo only keeps a record."
            error={errors?.cancel_hours}
          />
        </div>
      </Section>
      <Section title="Security deposit" text="Money you hold during the rental and give back when the car returns.">
        <Choice
          name="deposit"
          label="Do you ask for one?"
          options={{ no: "No deposit", yes: "Ask for a deposit" }}
          defaultValue={typed?.deposit ?? (shop.usual_deposit === null ? "no" : "yes")}
        />
        <div className="hidden group-has-[[value=yes]:checked]:block">
          <Field
            label="Usual amount"
            name="usual_deposit"
            inputMode="numeric"
            before="₱"
            defaultValue={typed?.usual_deposit ?? shop.usual_deposit?.toLocaleString("en-PH") ?? ""}
            hint="Used for all your cars. You can set another amount on a car."
            error={errors?.usual_deposit}
          />
        </div>
      </Section>
    </SettingsForm>
  );
}
