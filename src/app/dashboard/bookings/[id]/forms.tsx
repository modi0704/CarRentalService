"use client";

import { useActionState } from "react";
import { AskFirst } from "@/components/ask-first";
import { buttonStyle, SubmitButton } from "@/components/button";
import { Choice } from "@/components/choice";
import { Field } from "@/components/field";
import { Notice } from "@/components/notice";
import { PopUpForm } from "@/components/pop-up-form";
import { TextBox } from "@/components/text-box";
import { Toast } from "@/components/toast";
import { methods } from "@/lib/booking/money";
import {
  approveReceipt,
  cancelBooking,
  endTrip,
  markPaid,
  recordBalance,
  recordDeposit,
  recordRefund,
  rejectReceipt,
  returnDeposit,
  saveNote,
  startTrip,
  undoDepositReturn,
  undoPayment,
  undoPickup,
  undoReturn,
} from "@/lib/bookings/actions";
import type { FormState } from "@/lib/form";
import { formatPeso } from "@/lib/money";

const wide = "w-full sm:w-auto";
const Id = ({ booking }: { booking: string }) => <input type="hidden" name="booking" value={booking} />;
const How = ({ label, state }: { label: string; state: FormState }) => (
  <Choice name="how" label={label} options={methods} defaultValue={state.typed?.how} error={state.errors?.how} pairs />
);

export function CheckReceipt({ booking, fee, cancelled }: { booking: string; fee: number; cancelled: boolean }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <PopUpForm
        button={cancelled ? "It arrived" : "Approve payment"}
        buttonStyle={buttonStyle("main", wide)}
        title={`Did the ${formatPeso(fee)} arrive?`}
        text={cancelled ? "It will be recorded as paid." : "The booking will be confirmed, and the renter can see it."}
        yes={cancelled ? "Yes, it arrived" : "Yes, approve"}
        done={cancelled ? "Payment recorded" : "Booking confirmed"}
        action={approveReceipt}
      >
        <Id booking={booking} />
      </PopUpForm>
      <PopUpForm
        button={cancelled ? "It didn't arrive" : "Reject"}
        buttonStyle={buttonStyle("danger", wide)}
        title={cancelled ? "Close this receipt?" : "Reject this payment?"}
        text={
          cancelled
            ? "Nothing has to be sent back then."
            : "The booking will be cancelled and other renters can book the car. This can't be undone."
        }
        yes={cancelled ? "It didn't arrive" : "Reject and cancel"}
        yesLook="final"
        done={cancelled ? "Receipt closed" : "Booking cancelled"}
        action={rejectReceipt}
      >
        {(state) => (
          <>
            <Id booking={booking} />
            {cancelled ? (
              <input type="hidden" name="reason" value="The payment didn't arrive." />
            ) : (
              <Field
                label="Reason"
                name="reason"
                maxLength={200}
                autoComplete="off"
                defaultValue={state.typed?.reason ?? "The payment didn't arrive."}
                hint="The renter sees this."
                error={state.errors?.reason}
              />
            )}
          </>
        )}
      </PopUpForm>
    </div>
  );
}

export const MarkPaid = ({ booking, fee }: { booking: string; fee: number }) => (
  <PopUpForm
    button="Mark as paid"
    buttonStyle={buttonStyle("second", wide)}
    title={`Received the ${formatPeso(fee)}?`}
    text="The booking will be confirmed."
    yes="Confirm booking"
    done="Booking confirmed"
    action={markPaid}
  >
    {(state) => (
      <>
        <Id booking={booking} />
        <How label="How did they pay?" state={state} />
      </>
    )}
  </PopUpForm>
);

export const Cancel = ({ booking, fee, rule }: { booking: string; fee: number | null; rule: string }) => (
  <PopUpForm
    button="Cancel booking"
    buttonStyle={buttonStyle("danger", wide)}
    title="Cancel this booking?"
    text="Other renters can book the car again. This can't be undone."
    yes="Cancel booking"
    yesLook="final"
    no="Keep booking"
    done="Booking cancelled"
    action={cancelBooking}
  >
    {(state) => (
      <>
        <Id booking={booking} />
        <Field
          label="Reason"
          name="reason"
          maxLength={200}
          autoComplete="off"
          defaultValue={state.typed?.reason}
          hint="The renter sees this."
          error={state.errors?.reason}
        />
        {fee ? (
          <Choice
            name="fee"
            label={`The ${formatPeso(fee)} reservation fee`}
            options={{ back: "Give it back", keep: "Keep it" }}
            defaultValue={state.typed?.fee}
            hint={rule}
            error={state.errors?.fee}
            pairs
          />
        ) : (
          <input type="hidden" name="fee" value="none" />
        )}
      </>
    )}
  </PopUpForm>
);

const records = {
  balance: { button: "Record payment", title: "Record a payment", label: "Amount received", ask: "How did they pay?", action: recordBalance },
  deposit: { button: "Deposit received", title: "Deposit received", label: "Amount received", ask: "How did they pay?", action: recordDeposit },
  refund: { button: "Refund sent", title: "Refund sent", label: "Amount sent", ask: "How did you send it?", action: recordRefund },
};

/** For money that came in or went out. The full amount is already filled in. */
export function Record({ kind, booking, amount }: { kind: keyof typeof records; booking: string; amount: number }) {
  const { button, title, label, ask, action } = records[kind];
  return (
    <PopUpForm
      button={button}
      buttonStyle={buttonStyle(kind === "refund" ? "main" : "second", wide)}
      title={title}
      yes="Save"
      done="Saved"
      action={action}
    >
      {(state) => (
        <>
          <Id booking={booking} />
          <Field
            label={label}
            name="amount"
            inputMode="numeric"
            before="₱"
            maxLength={12}
            autoComplete="off"
            defaultValue={state.typed?.amount ?? amount.toLocaleString("en-PH")}
            error={state.errors?.amount}
          />
          <How label={ask} state={state} />
        </>
      )}
    </PopUpForm>
  );
}

const back = { all: "All of it", part: "Keep a part" };
const backOrLater: Record<string, string> = { ...back, later: "Later" };

/** How much of the deposit goes back, and how. What belongs to one choice only shows with that choice. */
const DepositBack = ({ amount, later, typed, errors }: FormState & { amount: number; later?: boolean }) => (
  <div className="group space-y-4">
    <Choice
      name="back"
      label={later ? `Give back the ${formatPeso(amount)} deposit?` : "How much goes back?"}
      options={later ? backOrLater : back}
      defaultValue={typed?.back ?? (later ? undefined : "all")}
      error={errors?.back}
      pairs
    />
    <div className="hidden space-y-4 group-has-[[value=part]:checked]:block">
      <Field
        label="Amount you keep"
        name="kept"
        inputMode="numeric"
        before="₱"
        maxLength={12}
        autoComplete="off"
        defaultValue={typed?.kept}
        error={errors?.kept}
      />
      <Field
        label="Reason"
        name="reason"
        maxLength={200}
        autoComplete="off"
        defaultValue={typed?.reason}
        hint="The renter sees this, such as: scratch on the rear bumper."
        error={errors?.reason}
      />
    </div>
    <div className={later ? "hidden group-has-[[value=all]:checked]:block group-has-[[value=part]:checked]:block" : ""}>
      <How label="How did you return it?" state={{ typed, errors }} />
    </div>
  </div>
);

export const ReturnDeposit = ({ booking, amount }: { booking: string; amount: number }) => (
  <PopUpForm
    button="Return deposit"
    buttonStyle={buttonStyle("second", wide)}
    title={`Return the ${formatPeso(amount)} deposit`}
    yes="Save"
    done="Saved"
    action={returnDeposit}
  >
    {(state) => (
      <>
        <Id booking={booking} />
        <DepositBack amount={amount} {...state} />
      </>
    )}
  </PopUpForm>
);

/** Money that should come in now. "Not paid yet" is fine too: it stays open on the booking. */
const Received = ({ name, label, amount, state }: { name: string; label: string; amount: number; state: FormState }) => (
  <>
    <input type="hidden" name={`${name}_amount`} value={amount} />
    {amount > 0 ? (
      <Choice
        name={name}
        label={`${label}: ${formatPeso(amount)}`}
        options={{ ...methods, later: "Not paid yet" }}
        defaultValue={state.typed?.[name]}
        error={state.errors?.[name]}
        pairs
      />
    ) : (
      <input type="hidden" name={name} value="later" />
    )}
  </>
);

export const PickUp = ({
  booking,
  text,
  toPay,
  deposit,
  main,
}: {
  booking: string;
  text: string;
  toPay: number;
  deposit: number;
  /** It's about time, so this is the next step. */
  main: boolean;
}) => (
  <PopUpForm
    button="Car picked up"
    buttonStyle={buttonStyle(main ? "main" : "second", wide)}
    title="Does the renter have the car?"
    text={text}
    yes="Yes, picked up"
    done="Trip started"
    action={startTrip}
  >
    {(state) => (
      <>
        <Id booking={booking} />
        <Received name="paid" label="Left to pay" amount={toPay} state={state} />
        <Received name="deposit" label="Security deposit" amount={deposit} state={state} />
      </>
    )}
  </PopUpForm>
);

export const Return = ({ booking, toPay, deposit }: { booking: string; toPay: number; deposit: number }) => (
  <PopUpForm
    button="Car returned"
    buttonStyle={buttonStyle("main", wide)}
    title="Is the car back?"
    text="The trip ends, and renters can book the car again."
    yes="Yes, returned"
    done="Trip completed"
    action={endTrip}
  >
    {(state) => (
      <>
        <Id booking={booking} />
        <Received name="paid" label="Left to pay" amount={toPay} state={state} />
        <input type="hidden" name="deposit_amount" value={deposit} />
        {deposit > 0 ? (
          <DepositBack amount={deposit} later {...state} />
        ) : (
          <input type="hidden" name="back" value="later" />
        )}
      </>
    )}
  </PopUpForm>
);

export const UndoPickup = ({ booking }: { booking: string }) => (
  <AskFirst
    button="Undo pickup"
    title="Undo the pickup?"
    text="Use this if you tapped it by mistake. Payments you recorded stay."
    yes="Undo"
    no="Keep it"
    done="Undone"
    action={undoPickup}
  >
    <Id booking={booking} />
  </AskFirst>
);

export const UndoReturn = ({ booking }: { booking: string }) => (
  <AskFirst
    button="Undo"
    title="Undo the return?"
    text="Use this if you tapped it by mistake. The booking will be on trip again. Payments you recorded stay."
    yes="Undo"
    no="Keep it"
    done="Undone"
    action={undoReturn}
  >
    <Id booking={booking} />
  </AskFirst>
);

/** For the team only. */
export function Note({ booking, note }: { booking: string; note: string | null }) {
  const [state, action] = useActionState(saveNote, {});
  return (
    <form action={action} className="space-y-3">
      <Id booking={booking} />
      <TextBox
        label="Your notes"
        name="note"
        rows={2}
        maxLength={1000}
        defaultValue={state.typed?.note ?? note ?? ""}
        hint="Only your team sees this."
        error={state.errors?.note}
      />
      {state.problem && <Notice look="error">{state.problem}</Notice>}
      <SubmitButton look="second" className={wide}>
        Save note
      </SubmitButton>
      <Toast at={state.savedAt}>Saved</Toast>
    </form>
  );
}

export const UndoPayment = ({ payment, text }: { payment: string; text: string }) => (
  <AskFirst
    button="Undo"
    title="Undo this record?"
    text={text}
    yes="Undo"
    no="Keep it"
    done="Undone"
    action={undoPayment}
  >
    <input type="hidden" name="payment" value={payment} />
  </AskFirst>
);

export const UndoDepositReturn = ({ booking }: { booking: string }) => (
  <AskFirst
    button="Undo"
    title="Undo the deposit return?"
    text="Use this if it was recorded by mistake. The deposit will show as not returned yet."
    yes="Undo"
    no="Keep it"
    done="Undone"
    action={undoDepositReturn}
  >
    <Id booking={booking} />
  </AskFirst>
);
