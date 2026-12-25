"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { AskFirst } from "@/components/ask-first";
import { buttonStyle, SubmitButton } from "@/components/button";
import { Choice } from "@/components/choice";
import { useDone } from "@/components/done";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { PopUpForm } from "@/components/pop-up-form";
import { Select } from "@/components/select";
import {
  endFoundingPrice,
  extendTrial,
  lockShop,
  markBillPaid,
  recordPayment,
  setFoundingPrice,
  unlockShop,
} from "@/lib/admin/actions";
import { byHand } from "@/lib/admin/schemas";
import type { FormState } from "@/lib/form";
import { formatPeso } from "@/lib/money";

const small = "w-full px-1! sm:w-auto sm:px-5!";
const second = buttonStyle("second", small);
const Shop = ({ id }: { id: string }) => <input type="hidden" name="shop" value={id} />;

const HowPaid = ({ state }: { state: FormState }) => (
  <>
    <Choice name="how" label="How did they pay?" options={byHand} defaultValue={state.typed?.how} error={state.errors?.how} pairs />
    <Field
      label="Reference number"
      name="reference"
      maxLength={60}
      autoComplete="off"
      defaultValue={state.typed?.reference}
      hint="Optional. It can't be used for two payments."
      error={state.errors?.reference}
    />
  </>
);

/** "until": the new last day for each number of days. */
export const ExtendTrial = ({ shop, until }: { shop: string; until: Record<string, string> }) => (
  <PopUpForm
    button="Extend trial"
    buttonStyle={second}
    title="Give more free days"
    yes="Extend trial"
    done="Trial extended"
    action={extendTrial}
  >
    {(state) => (
      <>
        <Shop id={shop} />
        <Choice
          name="days"
          label="How many?"
          options={Object.fromEntries(Object.entries(until).map(([days, date]) => [days, `${days} days, until ${date}`]))}
          defaultValue={state.typed?.days}
          error={state.errors?.days}
          stacked
        />
      </>
    )}
  </PopUpForm>
);

export const FoundingPrice = ({
  shop,
  plans,
  plan,
  price,
}: {
  shop: string;
  /** The names with their normal prices. */
  plans: Record<string, string>;
  plan?: string;
  price?: number;
}) => (
  <PopUpForm
    button="Founding price"
    buttonStyle={second}
    title="Founding price"
    text="A lower price for life, for one plan. A year costs 10 months."
    yes="Save price"
    done="Founding price saved"
    action={setFoundingPrice}
  >
    {(state) => (
      <>
        <Shop id={shop} />
        <Select
          label="Plan"
          name="plan"
          options={plans}
          empty="Choose a plan"
          defaultValue={state.typed?.plan ?? plan}
          error={state.errors?.plan}
        />
        <Field
          label="Price a month"
          name="price"
          before="₱"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={state.typed?.price ?? price}
          error={state.errors?.price}
        />
      </>
    )}
  </PopUpForm>
);

export const EndFoundingPrice = ({ shop }: { shop: string }) => (
  <AskFirst
    button="Remove"
    title="Remove the founding price?"
    text="The shop pays the normal price from its next payment."
    yes="Remove it"
    no="Keep it"
    done="Founding price removed"
    action={endFoundingPrice}
  >
    <Shop id={shop} />
  </AskFirst>
);

export const Lock = ({ shop }: { shop: string }) => (
  <PopUpForm
    button="Lock shop"
    buttonStyle={buttonStyle("danger", small)}
    title="Lock this shop?"
    text="Renters can't book there, and the team can only look. Confirmed bookings stay. Paying doesn't open it, only you can."
    yes="Lock shop"
    yesLook="final"
    no="Don't lock"
    done="Shop locked"
    action={lockShop}
  >
    {(state) => (
      <>
        <Shop id={shop} />
        <Field
          label="Reason"
          name="reason"
          maxLength={200}
          autoComplete="off"
          defaultValue={state.typed?.reason}
          hint="The shop sees this."
          error={state.errors?.reason}
        />
      </>
    )}
  </PopUpForm>
);

export const Unlock = ({ shop, then }: { shop: string; then: string }) => (
  <PopUpForm
    button="Unlock shop"
    buttonStyle={buttonStyle("main", small)}
    title="Unlock this shop?"
    text={then}
    yes="Unlock shop"
    done="Shop unlocked"
    action={unlockShop}
  >
    <Shop id={shop} />
  </PopUpForm>
);

export const MarkPaid = ({ shop, bill, amount }: { shop: string; bill: string; amount: number }) => (
  <PopUpForm
    button="Mark as paid"
    buttonStyle={buttonStyle("main", "w-full sm:w-auto")}
    title={`Received the ${formatPeso(amount)}?`}
    text="Check that the money arrived. The plan starts right away."
    yes="Mark as paid"
    done="Payment recorded"
    action={markBillPaid}
  >
    {(state) => (
      <>
        <Shop id={shop} />
        <input type="hidden" name="bill" value={bill} />
        <HowPaid state={state} />
      </>
    )}
  </PopUpForm>
);

/** Not in TypeScript's own list yet. */
type WithNavigation = Window & { navigation?: { entries(): { url: string }[]; currentEntry: { index: number } } };

export function RecordPayment({ amount, ...fields }: { shop: string; plan: string; cycle: string; extra: number; amount: number }) {
  const router = useRouter();
  const say = useDone();
  const [state, send] = useActionState(async (_: FormState, form: FormData): Promise<FormState> => {
    const failed: FormState = { problem: "That didn't work. Check your internet, then try again." };
    const result = await recordPayment(form).catch(() => failed);
    if (result.problem) router.refresh();
    if (result.errors || result.problem) return result;
    say("Payment recorded");
    // Usually the shop's page is the one before this. Going back to it keeps "Back" there right.
    const shop = `/admin/shops/${fields.shop}`;
    const { navigation } = window as WithNavigation;
    const before = navigation?.entries()[navigation.currentEntry.index - 1];
    if (before && new URL(before.url).pathname === shop) router.back();
    else router.replace(shop);
    return {};
  }, {});
  return (
    <form action={send} noValidate className="space-y-4 border-t border-line pt-4">
      {Object.entries({ ...fields, seen: amount }).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <HowPaid state={state} />
      {state.problem && <Notice look="error">{state.problem}</Notice>}
      <SubmitButton className="w-full">{`Record ${formatPeso(amount)}`}</SubmitButton>
    </form>
  );
}
