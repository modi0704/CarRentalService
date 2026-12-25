"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isClock } from "../booking/trip";
import { fromManila } from "../date";
import { fieldErrors, text, typedIn, type FormState } from "../form";
import { explain } from "../problem";
import { createClient } from "../supabase/server";
import { reasons, type Reason } from "./words";

const refused: Record<string, string> = {
  not_found: "This car isn't in your shop.",
  shop_locked: "Your shop is locked, so dates can't be blocked right now.",
  car_archived: "This car is archived. Bring it back first.",
  car_taken: "This car already has a booking or blocked dates in that time. Choose other dates.",
  bad_dates: "Choose dates that aren't over yet, 90 days or less.",
};

const clock = z.string().refine(isClock, "Choose the dates.").transform(fromManila);
const schema = z.object({
  car: z.uuid("Choose a car."),
  from: clock,
  until: clock,
  why: z.enum(Object.keys(reasons) as [Reason], "Choose one."),
  note: z.string().trim().max(200, "Use 200 characters or fewer."),
});

/** Keeps a car away from renters, such as for a walk-in customer. */
export async function blockDates(form: FormData): Promise<FormState> {
  const typed = typedIn(form, ["car", "from", "until", "why", "note"]);
  const { data, error: wrong } = schema.safeParse(typed);
  if (!data) return { typed, errors: fieldErrors(wrong) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("block_dates", {
    car: data.car,
    block_from: data.from.toISOString(),
    block_until: data.until.toISOString(),
    why: data.why,
    note: data.note,
  });
  if (error) return { typed, problem: refused[error.message] ?? explain(error) };
  revalidatePath("/dashboard", "layout");
  return { savedAt: Date.now() };
}

export async function unblockDates(form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("unblock_dates", { block: text(form, "block") });
  // "Already done": someone else removed it first.
  if (error && error.message !== "already_done") return { problem: refused[error.message] ?? explain(error) };
  revalidatePath("/dashboard", "layout");
  return {};
}
