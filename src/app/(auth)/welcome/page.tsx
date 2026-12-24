import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logOut } from "@/lib/auth/actions";
import { getUser } from "@/lib/auth/user";
import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { Welcome } from "./form";

export const metadata: Metadata = { title: "Set up your shop", robots: { index: false } };

async function Start() {
  const user = await getUser();
  const supabase = await createClient();
  const [shops, invites] = await Promise.all([
    supabase.from("memberships").select("business_id").eq("user_id", user.id).limit(1),
    supabase.rpc("my_invites"),
  ]);
  if (shops.data?.length) redirect("/dashboard");
  if (shops.error || invites.error) throw new Error("Could not load your account.");

  return (
    <>
      <Welcome invites={invites.data} host={new URL(siteUrl()).host} />
      <form action={logOut} className="mt-6 text-center text-row text-grey">
        <span className="break-words">{user.email}</span>{" "}
        <button className="min-h-11 px-1 font-bold text-blue-700 underline-offset-4 hover:underline">Log out</button>
      </form>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-120" />}>
      <Start />
    </Suspense>
  );
}
