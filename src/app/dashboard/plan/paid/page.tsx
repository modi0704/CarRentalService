import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { ButtonLink } from "@/components/button";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { getPlanNow } from "@/lib/billing/billing";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { PageFrame } from "../../page-frame";
import { Check } from "./check";

export const metadata: Metadata = { title: "Payment" };

type Props = PageProps<"/dashboard/plan/paid">;

/** PayMongo brings people here after paying. Coming here proves nothing, so it's checked first. */
async function Paid({ searchParams }: Pick<Props, "searchParams">) {
  const id = z.uuid().safeParse((await searchParams).payment).data ?? "";
  const supabase = await createClient();
  const { data: bill } = id
    ? await supabase.from("invoices").select("amount, description, status, kind").eq("id", id).maybeSingle()
    : { data: null };
  if (bill?.status !== "paid") return <Check payment={id} />;

  const { subscription } = await getPlanNow();
  const until = subscription.current_period_end;
  return (
    <>
      <Notice look="good">We got your payment of {formatPeso(bill.amount)}. Thank you!</Notice>
      <div>
        <h2 className="text-section">{bill.description}</h2>
        {until && (
          <p className="mt-1 text-grey">
            {bill.kind === "period" && subscription.next_period_paid
              ? `It starts on ${formatDate(new Date(until))}.`
              : `Your shop is paid until ${formatDate(new Date(until))}.`}
          </p>
        )}
      </div>
      <div className="grid gap-2">
        <ButtonLink href="/dashboard" className="w-full">
          Go to Home
        </ButtonLink>
        <ButtonLink href="/dashboard/plan" look="second" className="w-full">
          See my plan
        </ButtonLink>
      </div>
    </>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <PageFrame title="Payment">
      <section className="max-w-md space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
        <Suspense fallback={<Loading rows={1} />}>
          <Paid searchParams={searchParams} />
        </Suspense>
      </section>
    </PageFrame>
  );
}
