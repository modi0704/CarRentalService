"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { stop, safely } from "../billing/settle";
import { getOpenPayment } from "../billing/billing";
import { fieldErrors, text, typedIn, type FormState } from "../form";
import { explain } from "../problem";
import { removePictures, uploadPicture } from "../supabase/files";
import { createClient } from "../supabase/server";
import type { Database } from "../supabase/types";
import {
  branchSchema,
  colorsSchema,
  createShopSchema,
  detailsSchema,
  inviteSchema,
  paymentsSchema,
  pictureKinds,
  rulesSchema,
  type PictureKind,
} from "./schemas";
import { getShop, pictureUrl } from "./shop";

// The database decides who may do what. These actions only explain a refusal.

const cantChange = "Only the shop owner can change this.";
const notInPlan = "This comes with the Premium plan.";

/** Errors about the shop's link. They belong under the link field. */
function slugError(error: PostgrestError) {
  if (error.message.includes("businesses_slug_key"))
    return "Another shop uses this link. Try adding your city at the end.";
  if (error.message.includes("businesses_slug_check")) return "This link can't be used. Try another one.";
  return null;
}

export async function createShop(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, ["name", "slug", "city"]);
  const input = createShopSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_shop", {
    shop_name: input.data.name,
    shop_slug: input.data.slug,
    shop_city: input.data.city,
  });
  if (error && error.message !== "already_has_shop") {
    const slug = slugError(error);
    return slug ? { typed, errors: { slug } } : { typed, problem: explain(error) };
  }
  redirect("/dashboard");
}

type Changes = Database["public"]["Tables"]["businesses"]["Update"];

async function change(changes: Changes) {
  const shop = await getShop();
  const supabase = await createClient();
  const { data, error } = await supabase.from("businesses").update(changes).eq("id", shop.id).select("id");
  if (!error && data.length) revalidatePath("/dashboard", "layout");
  return { shop, error, refused: !error && !data.length };
}

export async function saveDetails(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, ["name", "slug", "city", "messenger"]);
  const input = detailsSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { name, slug, city, messenger } = input.data;
  const { error, refused } = await change({ name, slug, base_city: city, messenger_url: messenger });
  if (refused) return { typed, problem: cantChange };
  if (error) {
    const slug = slugError(error);
    return slug ? { typed, errors: { slug } } : { typed, problem: explain(error) };
  }
  return { savedAt: Date.now() };
}

export async function savePayments(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, Object.keys(paymentsSchema.shape));
  const input = paymentsSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { error, refused } = await change(input.data);
  if (refused) return { typed, problem: cantChange };
  return error ? { typed, problem: explain(error) } : { savedAt: Date.now() };
}

export async function saveRules(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, [
    "fee_type",
    "fixed_fee",
    "percent_fee",
    "hold_hours",
    "cancel_rule",
    "cancel_hours",
    "deposit",
    "usual_deposit",
  ]);
  const input = rulesSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { data } = input;
  const { error, refused } = await change({
    reservation_fee_type: data.fee_type,
    reservation_fee_value: data.fee_type === "fixed" ? data.fixed_fee : data.percent_fee,
    hold_hours: data.hold_hours,
    cancel_rule: data.cancel_rule,
    cancel_hours: data.cancel_hours,
    usual_deposit: data.usual_deposit,
  });
  if (refused) return { typed, problem: cantChange };
  return error ? { typed, problem: explain(error) } : { savedAt: Date.now() };
}

export async function saveColors(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, Object.keys(colorsSchema.shape));
  const input = colorsSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { error, refused } = await change(input.data);
  if (refused) return { typed, problem: cantChange };
  if (error) return { typed, problem: error.message === "not_in_plan" ? notInPlan : explain(error) };
  return { savedAt: Date.now() };
}

/** Adds a branch, or changes the one with this id. Also moves the cars that were ticked or unticked. */
export async function saveBranch(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, Object.keys(branchSchema.shape));
  const input = branchSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const ids = z.array(z.uuid());
  const [cars_in, cars_out] = ["in", "out"].map((key) => ids.parse(form.getAll(key)));
  const id = text(form, "id") || undefined;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_branch", {
    branch: id,
    branch_name: input.data.name,
    branch_address: input.data.address ?? undefined,
    cars_in,
    cars_out,
  });
  if (error) {
    if (error.message.includes("branches_name")) return { typed, errors: { name: "You already have a branch with this name." } };
    const problem = {
      not_allowed: cantChange,
      not_in_plan: notInPlan,
      not_found: "This branch was removed.",
      too_many_branches: "You have 50 branches. That's the most you can add.",
    }[error.message];
    return { typed, problem: problem ?? explain(error) };
  }
  revalidatePath("/dashboard", "layout");
  if (!id) redirect("/dashboard/more/branches");
  return { savedAt: Date.now() };
}

/** Its cars stay, without a branch. */
export async function removeBranch(form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("branches").delete().eq("id", text(form, "id")).select("id");
  if (error) return { problem: explain(error) };
  if (!data.length) return { problem: cantChange };
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/more/branches");
}

type PictureResult = { problem: string } | { url: string | null };

/** Saves a new picture, or removes it when no file is sent. */
export async function savePicture(whichOne: PictureKind, form: FormData): Promise<PictureResult> {
  const kind = z.enum(pictureKinds).parse(whichOne);
  const file = form.get("file");
  const shop = await getShop();
  if (!shop.isOwner) return { problem: cantChange };

  let path: string | null = null;
  if (file instanceof File) {
    const upload = await uploadPicture("shop-assets", shop.id, kind.replace("_url", "").replaceAll("_", "-"), file);
    if ("problem" in upload) return upload;
    path = upload.path;
  }

  const { error, refused } = await change({ [kind]: path });
  const failed = error || refused;
  const unused = failed ? path : shop[kind];
  if (unused) await removePictures("shop-assets", [unused]);
  if (error) return { problem: explain(error) };
  if (refused) return { problem: cantChange };
  return { url: pictureUrl(path) };
}

export type InviteState = FormState & { invited?: string };

export async function inviteAdmin(_: InviteState, form: FormData): Promise<InviteState> {
  const typed = typedIn(form, ["email"]);
  const input = inviteSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { email } = input.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_admin", { invite_email: email });
  if (error) {
    const email = {
      already_in_team: "This person is already in your team.",
      already_invited: "You already invited this email. It's in the list.",
    }[error.message];
    if (email) return { typed, errors: { email } };
    if (error.message === "not_allowed") return { typed, problem: cantChange };
    if (error.message === "team_full") return { typed, problem: "Your team is full." };
    return { typed, problem: explain(error) };
  }
  revalidatePath("/dashboard", "layout");
  return { invited: email, savedAt: Date.now() };
}

export async function cancelInvite(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("invites").delete().eq("id", text(form, "id"));
  if (error) throw new Error(explain(error));
  revalidatePath("/dashboard", "layout");
}

export async function removeAdmin(form: FormData) {
  const shop = await getShop();
  const supabase = await createClient();
  const { error } = await supabase
    .from("memberships")
    .delete()
    .eq("business_id", shop.id)
    .eq("user_id", text(form, "id"));
  if (error) throw new Error(explain(error));
  revalidatePath("/dashboard", "layout");
}

export async function acceptInvite(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { invite: text(form, "id") });
  if (error?.message === "invite_gone")
    return { problem: "This invite was cancelled. Ask the shop owner for a new one." };
  if (error?.message === "team_full")
    return { problem: "This shop's team is full. Ask the shop owner to make room." };
  if (error && error.message !== "already_has_shop") return { problem: explain(error) };
  redirect("/dashboard");
}

/** The booking page goes off. After 90 days the clean-up deletes everything. */
export async function closeShop(form: FormData): Promise<FormState> {
  const shop = await getShop();
  if (!shop.isOwner) return { problem: cantChange };
  if (text(form, "name").trim().toLowerCase() !== shop.name.toLowerCase())
    return { typed: typedIn(form, ["name"]), errors: { name: `Type ${shop.name} to be sure.` } };

  // Nobody may still pay for a plan of a closed shop.
  const open = await getOpenPayment();
  if (open) {
    const stopped = await safely(() => stop(open));
    if (stopped !== "stopped")
      return { problem: "You have a payment for your plan that is still going on. Finish it, or try again in a few minutes." };
  }
  const { error } = await (await createClient()).rpc("close_shop");
  if (error) {
    const problem = {
      not_allowed: cantChange,
      has_bookings: "You still have open bookings. Finish or cancel them first.",
      owes_renters: "Some renters still wait for you: a receipt to check, or money to give back. You see them under Bookings.",
      payment_open: "You just started a payment for your plan. Try again.",
    }[error.message];
    return { problem: problem ?? explain(error) };
  }
  revalidatePath("/dashboard", "layout");
  redirect("/welcome/closed");
}

export async function reopenShop(): Promise<FormState> {
  const { error } = await (await createClient()).rpc("reopen_shop");
  if (error) return { problem: error.message === "not_allowed" ? cantChange : explain(error) };
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}
