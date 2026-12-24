"use client";

import { AskFirst } from "@/components/ask-first";
import { buttonStyle } from "@/components/button";
import { Choice } from "@/components/choice";
import { Field } from "@/components/field";
import { PopUpForm } from "@/components/pop-up-form";
import { methods } from "@/lib/booking/money";
import {
  approveReceipt,
  cancelBooking,
  markPaid,
  recordBalance,
  recordDeposit,
  recordRefund,
  rejectReceipt,
  returnDeposit,
  undoDepositReturn,
  undoPayment,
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

export const ReturnDeposit = ({ booking, amount }: { booking: string; amount: number }) => (
  <PopUpForm
    button="Return deposit"
    buttonStyle={buttonStyle("second", wide)}
    title={`Return the ${formatPeso(amount)} deposit`}
    yes="Save"
    done="Saved"
    action={returnDeposit}
  >
    {({ typed, errors }) => (
      <div className="group space-y-4">
        <Id booking={booking} />
        <Choice
          name="back"
          label="How much goes back?"
          options={{ all: "All of it", part: "Keep a part" }}
          defaultValue={typed?.back ?? "all"}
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
        <How label="How did you return it?" state={{ typed, errors }} />
      </div>
    )}
  </PopUpForm>
);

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
