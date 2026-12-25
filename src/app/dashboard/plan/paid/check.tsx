"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonStyle, ButtonLink } from "@/components/button";
import { checkPayment } from "@/lib/billing/actions";

const tries = 8;

/** Asks a few times. Most payments are known at once, some take a minute. */
export function Check({ payment }: { payment: string }) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [state, setState] = useState<"checking" | "waiting" | "none">("checking");

  useEffect(() => {
    let stopped = false;
    void (async () => {
      for (let i = 0; i < tries && !stopped; i++) {
        const now = await checkPayment(payment).catch(() => "waiting" as const);
        if (stopped) return;
        if (now === "paid") return router.refresh(); // the page itself says so then
        if (now === "none") return setState("none");
        await new Promise((go) => setTimeout(go, 3000));
      }
      if (!stopped) setState("waiting");
    })();
    return () => {
      stopped = true;
    };
  }, [payment, round, router]);

  if (state === "none")
    return (
      <>
        <h2 className="text-section">There is no payment here</h2>
        <p className="text-grey">It was cancelled, or this link is old. Your plan page shows what you have now.</p>
        <ButtonLink href="/dashboard/plan" className="w-full">
          Go to my plan
        </ButtonLink>
      </>
    );
  if (state === "waiting")
    return (
      <>
        <h2 className="text-section">We don&apos;t see your payment yet</h2>
        <p className="text-grey">
          If you paid, you don&apos;t have to pay again. It can take a few minutes, and your plan changes by itself.
        </p>
        <button
          type="button"
          onClick={() => {
            setState("checking");
            setRound(round + 1);
          }}
          className={buttonStyle("main", "w-full")}
        >
          Check again
        </button>
        <ButtonLink href="/dashboard/plan" look="second" className="w-full">
          Go to my plan
        </ButtonLink>
      </>
    );
  return (
    <div role="status" className="flex items-center gap-3">
      <span className="size-5 shrink-0 animate-spin rounded-full border-[3px] border-blue-700 border-r-transparent" />
      <p className="font-semibold">Checking your payment</p>
    </div>
  );
}
