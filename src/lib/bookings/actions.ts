"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { fieldErrors, text, typedIn, type FormState } from "../form";
import { explain } from "../problem";
import { createClient } from "../supabase/server";
import type { Status } from "./bookings";
import {
  cancelSchema,
  depositSchema,
  noteSchema,
  paidSchema,
  paymentSchema,
  pickupSchema,
  rejectSchema,
  returnSchema,
} from "./schemas";

// The database decides who may do what and checks every amount. These actions
// only explain a refusal.

const refused: Record<string, string> = {
  not_found: "This booking isn't in your shop.",
  shop_locked: "Your shop is locked, so bookings can't be changed right now.",
  car_taken: "Another renter has this car on these dates, so this booking can't be confirmed anymore.",
  car_archived: "This car is archived. Bring it back first.",
  too_late: "These dates are already over.",
  car_is_out: "This car is still on another trip. Mark that one as returned first.",
  amount_changed: "The amounts changed in the meantime. Check them, then try again.",
  changed: "This booking changed in the meantime, so nothing was saved. Reload the page to see how it is now.",
};

type Client = Awaited<ReturnType<typeof createClient>>;

async function run(
  change: (supabase: Client) => PromiseLike<{ error: { message: string; code?: string } | null }>,
  /** What a refusal means here, when that isn't the usual. */
  meaning: Record<string, string> = {},
  /** For a step to another status: where the booking should be after it. */
  goal?: { booking: string; ends: Status[] },
): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await change(supabase);
  const refresh = () => {
    revalidatePath("/dashboard", "layout");
    return {};
  };
  if (!error) return refresh();
  // "Already done" means someone else was faster, or a double tap. The page then shows how it is now.
  // Unless the booking went somewhere else, such as when the renter just cancelled.
  if (error.message === "already_done") {
    if (!goal) return refresh();
    const { data } = await supabase.from("bookings").select("status").eq("id", goal.booking).maybeSingle();
    return data && goal.ends.includes(data.status) ? refresh() : { problem: refused.changed };
  }
  if (error.message === "amount_changed") refresh(); // the form then shows the new amounts
  if (error.message === "too_much") return { errors: { amount: "This is more than what's left." } };
  return { problem: meaning[error.message] ?? refused[error.message] ?? explain(error) };
}

function read<T>(schema: z.ZodType<T>, form: FormData, keys: string[]) {
  const typed = typedIn(form, keys);
  const input = schema.safeParse(typed);
  return input.success ? { typed, data: input.data } : { typed, errors: fieldErrors(input.error) };
}

const booking = (form: FormData) => text(form, "booking");

const step = (form: FormData, ends: Status[], change: Parameters<typeof run>[0], meaning?: Record<string, string>) =>
  run(change, meaning, { booking: booking(form), ends });
const paidFor: Status[] = ["confirmed", "active", "completed"];

/** The payment of a receipt has arrived. */
export async function approveReceipt(form: FormData) {
  return step(form, paidFor, (supabase) =>
    supabase.rpc("check_fee", { booking: booking(form), arrived: true }),
  );
}

/** It hasn't. Cancels the booking, unless the renter already did. */
export async function rejectReceipt(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(rejectSchema, form, ["reason"]);
  if (!data) return { typed, errors };
  return {
    typed,
    ...(await step(form, ["cancelled"], (supabase) =>
      supabase.rpc("check_fee", { booking: booking(form), arrived: false, why: data.reason }),
    )),
  };
}

/** Paid without a receipt here, such as in Messenger or in cash. */
export async function markPaid(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(paidSchema, form, ["how"]);
  if (!data) return { typed, errors };
  return {
    typed,
    ...(await step(form, paidFor, (supabase) =>
      supabase.rpc("check_fee", { booking: booking(form), arrived: true, how: data.how }),
    )),
  };
}

export async function cancelBooking(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(cancelSchema, form, ["reason", "fee"]);
  if (!data) return { typed, errors };
  return {
    typed,
    ...(await step(form, ["cancelled"], (supabase) =>
      supabase.rpc("cancel_booking", {
        booking: booking(form),
        why: data.reason,
        give_back_fee: data.fee === "back",
      }),
    )),
  };
}

const record = (kind: "balance" | "deposit" | "refund") => async (form: FormData): Promise<FormState> => {
  const { typed, data, errors } = read(paymentSchema, form, ["how", "amount"]);
  if (!data) return { typed, errors };
  return { typed, ...(await run((supabase) => supabase.rpc("record_payment", { booking: booking(form), kind, ...data }))) };
};
const kinds = { balance: record("balance"), deposit: record("deposit"), refund: record("refund") };

export async function recordBalance(form: FormData) {
  return kinds.balance(form);
}
export async function recordDeposit(form: FormData) {
  return kinds.deposit(form);
}
export async function recordRefund(form: FormData) {
  return kinds.refund(form);
}

export async function returnDeposit(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(depositSchema, form, ["back", "how", "kept", "reason"]);
  if (!data) return { typed, errors };
  const { kept, how, reason } = data;
  const result = await run((supabase) =>
    supabase.rpc("return_deposit", { booking: booking(form), how, kept, why: reason }),
  );
  if (result.errors) result.errors = { kept: "This is more than the deposit." };
  return { typed, ...result };
}

/** The renter has the car now. Also records the money that came in. */
export async function startTrip(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(pickupSchema, form, ["paid", "deposit", "paid_amount", "deposit_amount"]);
  if (!data) return { typed, errors };
  const result = await step(
    form,
    ["active", "completed"],
    (supabase) =>
      supabase.rpc("start_trip", {
        booking: booking(form),
        paid_how: data.paid,
        paid: data.paid_amount,
        deposit_how: data.deposit,
        deposit: data.deposit_amount,
      }),
    { car_taken: "It's too early. The car has another booking or blocked dates before this pickup." },
  );
  return { typed, ...result };
}

/** The car is back. */
export async function endTrip(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(returnSchema, form, [
    ...["paid", "back", "how", "kept", "reason"],
    ...["paid_amount", "deposit_amount"],
  ]);
  if (!data) return { typed, errors };
  const result = await step(form, ["completed"], (supabase) =>
    supabase.rpc("end_trip", {
      booking: booking(form),
      paid_how: data.paid,
      paid: data.paid_amount,
      deposit_how: data.how,
      deposit: data.deposit_amount,
      kept: data.kept,
      why: data.reason,
    }),
  );
  if (result.errors) result.errors = { kept: "This is more than the deposit." };
  return { typed, ...result };
}

export async function undoPickup(form: FormData) {
  return step(form, ["confirmed"], (supabase) =>
    supabase.rpc("undo_trip_step", { booking: booking(form), was: "active" }),
  );
}

export async function undoReturn(form: FormData) {
  return step(form, ["active"], (supabase) => supabase.rpc("undo_trip_step", { booking: booking(form), was: "completed" }), {
    car_taken: "This can't be undone. The car has a new booking or blocked dates now.",
    car_is_out: "This can't be undone. The car is on another trip now.",
  });
}

export async function saveNote(_: FormState, form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(noteSchema, form, ["note"]);
  if (!data) return { typed, errors };
  const result = await run((supabase) =>
    supabase.rpc("save_booking_note", { booking: booking(form), note: data.note }),
  );
  return result.problem ? { typed, ...result } : { savedAt: Date.now() };
}

export async function undoPayment(form: FormData) {
  return run((supabase) => supabase.rpc("undo_payment", { payment: text(form, "payment") }));
}

export async function undoDepositReturn(form: FormData) {
  return run((supabase) => supabase.rpc("undo_deposit_return", { booking: booking(form) }));
}
