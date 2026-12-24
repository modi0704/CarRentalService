import Link from "next/link";
import type { ReactNode } from "react";
import { SmallIcon } from "./small-icon";

/** One tappable row in a list card. */
export function RowLink({ href, icon, title, text }: { href: string; icon: string; title: string; text: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-18 items-center gap-4 px-4 py-3 hover:bg-page sm:px-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- small SVG */}
        <img src={`/icons/${icon}.svg`} alt="" width={32} height={32} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="block min-h-5 truncate text-row text-grey">{text}</span>
        </span>
        <SmallIcon name="next" className="size-4 text-grey" />
      </Link>
    </li>
  );
}
