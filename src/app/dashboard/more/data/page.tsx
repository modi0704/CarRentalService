import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { formatDate } from "@/lib/date";
import { closedShopDays, deletedOn, idPhotosKept } from "@/lib/keep";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../page-frame";
import { CloseShop } from "./close";
import { Download } from "./download";

export const metadata: Metadata = { title: "Your data" };

const card = "space-y-4 rounded-card border border-line bg-white p-4 sm:p-5";

async function Data() {
  const { isOwner, name } = await getShop();
  if (!isOwner)
    return (
      <div className={card}>
        <Notice look="info">Only the shop owner can download the data.</Notice>
      </div>
    );
  await io();
  return (
    <>
      <section className={card}>
        <div>
          <h2 className="text-section">Download your data</h2>
          <p className="mt-1">
            One Excel file with your bookings, payments, cars and blocked dates. It opens in Excel and Google Sheets.
          </p>
        </div>
        <Download />
        <p className="text-row text-grey">
          It has your renters&apos; names and numbers, so keep it safe. Photos aren&apos;t in it. {idPhotosKept}
        </p>
      </section>
      <section className={card}>
        <div>
          <h2 className="text-section">Close your shop</h2>
          <p className="mt-1">
            Your booking page goes off right away. You have {closedShopDays} days to download your data or open the shop
            again. After that everything is deleted.
          </p>
        </div>
        <CloseShop name={name} until={formatDate(deletedOn(new Date().toISOString()))} />
      </section>
    </>
  );
}

export default function Page() {
  return (
    <PageFrame title="Your data" back={{ href: "/dashboard/more", label: "More" }}>
      <div className="max-w-2xl space-y-4">
        <Suspense fallback={<Loading rows={3} />}>
          <Data />
        </Suspense>
      </div>
    </PageFrame>
  );
}
