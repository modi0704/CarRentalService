import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DoneToast } from "@/components/done";
import { requireAdmin } from "@/lib/admin/admin";
import { logOut } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: { default: "RentaKo admin", template: "%s | RentaKo admin" }, robots: { index: false } };

const link = "inline-flex min-h-11 items-center rounded-field px-3 text-row font-bold text-blue-700 hover:bg-page";

async function MyShop() {
  const { id } = await requireAdmin();
  const { data } = await (await createClient()).from("memberships").select("role").eq("user_id", id).limit(1);
  return !!data?.length && (
    <Link href="/dashboard" className={link}>
      My shop
    </Link>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="bg-white">
        <div className="mx-auto flex min-h-14 max-w-310 items-center gap-1 px-4 sm:px-6 lg:px-8">
          <Link href="/admin" className="mr-auto text-card font-extrabold text-blue-900">
            RentaKo admin
          </Link>
          <Suspense>
            <MyShop />
          </Suspense>
          <form action={logOut}>
            <button className={link}>Log out</button>
          </form>
        </div>
      </header>
      <main className="pb-12">
        <DoneToast>{children}</DoneToast>
      </main>
    </>
  );
}
