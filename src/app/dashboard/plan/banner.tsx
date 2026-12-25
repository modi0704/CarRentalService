import { io } from "next/cache";
import { ButtonLink } from "@/components/button";
import { MessageRentaKo } from "@/components/message-rentako";
import { SmallIcon } from "@/components/small-icon";
import { planNews } from "@/lib/billing/news";
import { getShop } from "@/lib/shop/shop";

const looks = {
  soon: { box: "border-line bg-white", icon: "text-blue-700", name: "clock" },
  due: { box: "border-yellow-600 bg-yellow-100", icon: "text-brown", name: "warning" },
  locked: { box: "border-red bg-red-100", icon: "text-red", name: "warning" },
} as const;

/** On Home, only when the plan needs something. */
export async function PlanBanner() {
  const { isOwner, subscription } = await getShop();
  await io();
  const news = planNews(subscription, new Date());
  if (!news || (!isOwner && news.look === "soon")) return null;
  const { box, icon, name } = looks[news.look];
  return (
    <section className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border p-4 sm:px-5 ${box}`}>
      <div className="flex min-w-0 flex-1 basis-64 gap-3">
        <SmallIcon name={name} className={`mt-0.5 size-5 ${icon}`} />
        <div>
          <h2 className="font-semibold">{news.title}</h2>
          <p className="text-row">{isOwner || !news.button ? news.text : "Only the shop owner can pay. Please tell them."}</p>
        </div>
      </div>
      {isOwner && news.button && (
        <ButtonLink
          href={news.button === "Pay now" ? "/dashboard/plan/change" : "/dashboard/plan#plans"}
          look={news.look === "soon" ? "second" : "main"}
          className="w-full sm:w-auto"
        >
          {news.button}
        </ButtonLink>
      )}
      {!news.button && <MessageRentaKo className="w-full sm:w-auto" />}
    </section>
  );
}
