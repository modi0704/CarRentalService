"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { closePage, safely, stop } from "../billing/settle";
import { fieldErrors, typedIn, type FormState } from "../form";
import { explain } from "../problem";
import { createClient } from "../supabase/server";
import { getBills, requireAdmin } from "./admin";
import { contactSchema, foundingSchema, lockSchema, paidSchema, recordSchema, shopSchema, trialSchema } from "./schemas";

// The database checks again that this is the RentaKo owner, and writes down every change.

type Client = Awaited<ReturnType<typeof createClient>>;
type Reply = PromiseLike<{ error: { message: string; code?: string } | null }>;

const problems: Record<string, string> = {
  shop_closed: "The owner closed this shop, so nothing can be changed.",
  not_found: "This shop isn't here anymore.",
  no_trial: "This shop already paid for a plan, so it has no trial.",
  locked_by_rentako: "You locked this shop. Unlock it first.",
  payment_open: "The shop started a payment just now. Try again in a minute.",
  invoice_gone: "This bill was paid or cancelled in the meantime.",
  amount_changed: "The price has changed. Check the new amount, then try again.",
  nothing_to_pay: "There is nothing to pay for this now.",
  next_paid: "The shop already paid for what comes next.",
  too_many_cars: "The shop has more cars than this plan allows. Add extra cars.",
  too_many_people: "The shop has more people than this plan allows. It has to remove some first.",
};
const onField: Record<string, Record<string, string>> = {
  bad_price: { price: "Enter less than the normal price." },
  reference_used: { reference: "This number is already used for another payment." },
};
const paidJustNow = "The shop paid online just now, so nothing else was changed. Close this to see its new plan.";
const payingNow = "The shop is paying right now. Try again in a few minutes.";
const cantReach = "We can't reach PayMongo right now, so nothing was changed. Try again in a minute.";

/** Checks the form and who sent it, does the change, and explains a refusal. After a problem the form refreshes the page. */
async function change<Schema extends z.ZodObject>(
  form: FormData,
  schema: Schema,
  run: (supabase: Client, input: z.infer<Schema>) => Reply,
  /** Something that has to happen at PayMongo first. Gives a problem when that fails. */
  first?: (input: z.infer<Schema>) => Promise<string | undefined>,
): Promise<FormState> {
  await requireAdmin();
  const typed = typedIn(form, Object.keys(schema.shape));
  const input = schema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };
  const problem = await first?.(input.data);
  if (problem) return { typed, problem };
  const { error } = await run(await createClient(), input.data);
  if (error && onField[error.message]) return { typed, errors: onField[error.message] };
  if (error) return { typed, problem: problems[error.message] ?? explain(error) };
  revalidatePath("/admin", "layout");
  return {};
}

/** Cancels the payment a shop started and didn't finish, so it can't be paid anymore. */
async function cancelOpen({ shop }: { shop: string }) {
  const { open } = await getBills(shop);
  if (!open) return;
  const stopped = await safely(() => stop(open));
  return { failed: cantReach, busy: payingNow, paid: paidJustNow, stopped: undefined }[stopped];
}

export const extendTrial = async (form: FormData) =>
  change(form, trialSchema, (supabase, { shop, days }) => supabase.rpc("admin_extend_trial", { shop, days }));

export const setFoundingPrice = async (form: FormData) =>
  change(
    form,
    foundingSchema,
    (supabase, { shop, plan, price }) => supabase.rpc("admin_founding_price", { shop, plan, price }),
    cancelOpen, // it would still have the old price
  );

export const endFoundingPrice = async (form: FormData) =>
  change(form, shopSchema, (supabase, { shop }) => supabase.rpc("admin_founding_price", { shop }), cancelOpen);

export const lockShop = async (form: FormData) =>
  change(form, lockSchema, (supabase, { shop, reason }) => supabase.rpc("admin_lock", { shop, reason }), cancelOpen);

export const unlockShop = async (form: FormData) =>
  change(form, shopSchema, (supabase, { shop }) => supabase.rpc("admin_unlock", { shop }));

/** For the bill that is open at the shop, when the money came in another way. */
export async function markBillPaid(form: FormData): Promise<FormState> {
  let invoice = "";
  return change(
    form,
    paidSchema,
    (supabase, { how, reference }) => supabase.rpc("admin_mark_paid", { invoice, how, reference }),
    async ({ shop }) => {
      const { open } = await getBills(shop);
      if (!open || open.id !== form.get("bill")) return problems.invoice_gone;
      invoice = open.id;
      if (!open.checkout_id) return;
      const page = await safely(() => closePage(open.checkout_id!));
      return { failed: cantReach, busy: payingNow, paid: paidJustNow, closed: undefined }[page];
    },
  );
}

export async function saveContact(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const typed = typedIn(form, Object.keys(contactSchema.shape));
  const input = contactSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };
  const { messenger, email, company, address } = input.data;
  const { error } = await (await createClient()).rpc("admin_save_contact", {
    // The generated types don't know that these can be empty.
    new_messenger: messenger!,
    new_email: email!,
    new_company: company!,
    new_address: address!,
  });
  if (error) return { typed, problem: explain(error) };
  revalidatePath("/admin", "layout");
  return { savedAt: Date.now() };
}

export const recordPayment = async (form: FormData) =>
  change(form, recordSchema, (supabase, { shop, plan, cycle, extra, seen, how, reference }) =>
    supabase.rpc("admin_record_payment", {
      shop,
      want_plan: plan,
      want_cycle: cycle,
      want_extra: extra,
      seen,
      how,
      reference,
    }),
  );
