"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fieldErrors, text, typedIn, type FormState } from "../form";
import { createClient } from "../supabase/server";
import type { Database } from "../supabase/types";
import {
  createShopSchema,
  detailsSchema,
  inviteSchema,
  paymentsSchema,
  pictureKinds,
  pictureType,
  rulesSchema,
  type PictureKind,
} from "./schemas";
import { getShop, pictureUrl } from "./shop";

// The database decides who may do what. These actions only explain a refusal.

const oops = "Something went wrong on our side. Please try again.";
const cantChange = "Only the shop owner can change this.";

function log(error: { code?: string; message: string }) {
  console.error("Shop change failed:", error.code, error.message);
  return oops;
}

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
    return slug ? { typed, errors: { slug } } : { typed, problem: log(error) };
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
    return slug ? { typed, errors: { slug } } : { typed, problem: log(error) };
  }
  return { savedAt: Date.now() };
}

export async function savePayments(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, Object.keys(paymentsSchema.shape));
  const input = paymentsSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { error, refused } = await change(input.data);
  if (refused) return { typed, problem: cantChange };
  return error ? { typed, problem: log(error) } : { savedAt: Date.now() };
}

export async function saveRules(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, ["fee_type", "fixed_fee", "percent_fee", "hold_hours", "cancel_rule", "cancel_hours"]);
  const input = rulesSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const { data } = input;
  const { error, refused } = await change({
    reservation_fee_type: data.fee_type,
    reservation_fee_value: data.fee_type === "fixed" ? data.fixed_fee : data.percent_fee,
    hold_hours: data.hold_hours,
    cancel_rule: data.cancel_rule,
    cancel_hours: data.cancel_hours,
  });
  if (refused) return { typed, problem: cantChange };
  return error ? { typed, problem: log(error) } : { savedAt: Date.now() };
}

type PictureResult = { problem: string } | { url: string | null };

/** Saves a new picture, or removes it when no file is sent. */
export async function savePicture(whichOne: PictureKind, form: FormData): Promise<PictureResult> {
  const kind = z.enum(pictureKinds).parse(whichOne);
  const file = form.get("file");
  const shop = await getShop();
  if (!shop.isOwner) return { problem: cantChange };
  const { storage } = await createClient();
  const files = storage.from("shop-assets");

  let path: string | null = null;
  if (file instanceof File) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = pictureType(bytes);
    if (!type) return { problem: "This file isn't a picture. Choose a JPG or PNG." };
    path = `${shop.id}/${kind.replace("_url", "").replaceAll("_", "-")}-${crypto.randomUUID()}.${type}`;
    const { error } = await files.upload(path, bytes, {
      contentType: type === "jpg" ? "image/jpeg" : `image/${type}`,
      cacheControl: "31536000", // a new picture always gets a new name
    });
    if (error) return { problem: log(error) };
  }

  const { error, refused } = await change({ [kind]: path });
  const failed = error || refused;
  const unused = failed ? path : shop[kind];
  if (unused) await files.remove([unused]);
  if (error) return { problem: log(error) };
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
    return { typed, problem: log(error) };
  }
  revalidatePath("/dashboard", "layout");
  return { invited: email, savedAt: Date.now() };
}

export async function cancelInvite(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("invites").delete().eq("id", text(form, "id"));
  if (error) throw new Error(log(error));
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
  if (error) throw new Error(log(error));
  revalidatePath("/dashboard", "layout");
}

export async function acceptInvite(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { invite: text(form, "id") });
  if (error?.message === "invite_gone")
    return { problem: "This invite was cancelled. Ask the shop owner for a new one." };
  if (error?.message === "team_full")
    return { problem: "This shop's team is full. Ask the shop owner to make room." };
  if (error && error.message !== "already_has_shop") return { problem: log(error) };
  redirect("/dashboard");
}
