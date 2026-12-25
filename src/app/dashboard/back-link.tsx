"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { SmallIcon } from "@/components/small-icon";

/** Not in TypeScript's own list yet. */
type WithNavigation = Window & { navigation?: { canGoBack: boolean } };

/**
 * With a label it always opens that page. Without one it goes back to the page you came
 * from, so a searched list or a calendar month is still there. Opened directly, there is
 * no page to go back to, and then it opens the given one.
 */
export function BackLink({ href, label }: { href: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      onClick={(e) => {
        if (label || !(window as WithNavigation).navigation?.canGoBack) return;
        e.preventDefault();
        router.back();
      }}
      className="-mt-3 mb-1 inline-flex min-h-11 items-center gap-1 pr-3 font-semibold"
    >
      <SmallIcon name="next" className="size-4 rotate-180" />
      {label ?? "Back"}
    </Link>
  );
}
