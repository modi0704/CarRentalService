import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logOut } from "@/lib/auth/actions";
import { getUser, isSuperAdmin } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { CodeForm } from "./form";

export const metadata: Metadata = { title: "Enter your code", robots: { index: false } };

async function Code() {
  const user = await getUser();
  if (!(await isSuperAdmin())) redirect("/dashboard");
  if (user.gaveCode) redirect("/admin");
  const { data, error } = await (await createClient()).auth.mfa.listFactors();
  if (error) throw new Error(`Could not load the account: ${error.message}`);
  return (
    <>
      <CodeForm connected={data.totp.length > 0} />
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
      <Code />
    </Suspense>
  );
}
