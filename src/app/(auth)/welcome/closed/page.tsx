import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MessageRentaKo } from "@/components/message-rentako";
import { logOut } from "@/lib/auth/actions";
import { formatDate } from "@/lib/date";
import { deletedOn } from "@/lib/keep";
import { getShopEvenClosed } from "@/lib/shop/shop";
import { Download } from "../../../dashboard/more/data/download";
import { Reopen } from "./reopen";

export const metadata: Metadata = { title: "Shop closed", robots: { index: false } };

async function Closed() {
  const { name, isOwner, subscription } = await getShopEvenClosed();
  if (!subscription.closed_at) redirect("/dashboard");
  return (
    <>
      <h1 className="text-title break-words">{name} is closed</h1>
      {isOwner ? (
        <>
          <p className="mt-2 mb-6">
            Your booking page is off. You can still download your data until{" "}
            <strong>{formatDate(deletedOn(subscription.closed_at))}</strong>. After that everything is deleted.
          </p>
          <div className="grid gap-3">
            <Download />
            <Reopen />
            <MessageRentaKo look="text" />
          </div>
        </>
      ) : (
        <p className="mt-2">The owner closed this shop. Ask them if you still need something from it.</p>
      )}
      <form action={logOut} className="mt-6 text-center">
        <button className="min-h-11 px-1 text-row font-bold text-blue-700 underline-offset-4 hover:underline">Log out</button>
      </form>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-80" />}>
      <Closed />
    </Suspense>
  );
}
