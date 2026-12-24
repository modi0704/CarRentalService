"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { fieldErrors, text, typedIn, type FormState } from "../form";
import { explain } from "../problem";
import { createClient } from "../supabase/server";
import { cancelSchema, depositSchema, paidSchema, paymentSchema, rejectSchema } from "./schemas";

// The database decides who may do what and checks every amount. These actions
// only explain a refusal.

const refused: Record<string, string> = {
  not_found: "This booking isn't in your shop.",
  shop_locked: "Your shop is locked, so bookings can't be changed right now.",
  car_taken: "Another renter has this car on these dates, so this booking can't be confirmed anymore.",
  car_archived: "This car is archived. Bring it back first.",
  too_late: "These dates are already over.",
};

type Client = Awaited<ReturnType<typeof createClient>>;

async function run(
  change: (supabase: Client) => PromiseLike<{ error: { message: string; code?: string } | null }>,
): Promise<FormState> {
  const { error } = await change(await createClient());
  // "Already done" means someone else was faster, or a double tap. The page then shows how it is now.
  if (!error || error.message === "already_done") {
    revalidatePath("/dashboard", "layout");
    return {};
  }
  if (error.message === "too_much") return { errors: { amount: "This is more than what's left." } };
  return { problem: refused[error.message] ?? explain(error) };
}

function read<T>(schema: z.ZodType<T>, form: FormData, keys: string[]) {
  const typed = typedIn(form, keys);
  const input = schema.safeParse(typed);
  return input.success ? { typed, data: input.data } : { typed, errors: fieldErrors(input.error) };
}

const booking = (form: FormData) => text(form, "booking");

/** The payment of a receipt has arrived. */
export async function approveReceipt(form: FormData) {
  return run((supabase) => supabase.rpc("check_fee", { booking: booking(form), arrived: true }));
}

/** It hasn't. Cancels the booking, unless the renter already did. */
export async function rejectReceipt(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(rejectSchema, form, ["reason"]);
  if (!data) return { typed, errors };
  return {
    typed,
    ...(await run((supabase) =>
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
    ...(await run((supabase) => supabase.rpc("check_fee", { booking: booking(form), arrived: true, how: data.how }))),
  };
}

export async function cancelBooking(form: FormData): Promise<FormState> {
  const { typed, data, errors } = read(cancelSchema, form, ["reason", "fee"]);
  if (!data) return { typed, errors };
  return {
    typed,
    ...(await run((supabase) =>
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

export async function undoPayment(form: FormData) {
  return run((supabase) => supabase.rpc("undo_payment", { payment: text(form, "payment") }));
}

export async function undoDepositReturn(form: FormData) {
  return run((supabase) => supabase.rpc("undo_deposit_return", { booking: booking(form) }));
}
