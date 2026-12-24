import Link from "next/link";
import { Fresh } from "@/components/fresh";
import { SmallIcon } from "@/components/small-icon";

/** Blue top area with the page title. The first card overlaps it. */
export function PageFrame({
  title,
  below,
  back,
  remember,
  children,
}: {
  title: React.ReactNode;
  below?: React.ReactNode;
  back?: { href: string; label: string };
  /** For lists: keeps the search and filters when you come back from an item. */
  remember?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="on-blue bg-blue-900 text-white">
        <div className="mx-auto max-w-310 px-4 pt-6 pb-20 sm:px-6 lg:px-8 lg:pt-10">
          {back && (
            <Link href={back.href} className="-mt-3 mb-1 inline-flex min-h-11 items-center gap-1 pr-3 font-semibold">
              <SmallIcon name="next" className="size-4 rotate-180" />
              {back.label}
            </Link>
          )}
          <h1 className="min-h-8.5 text-title">{title}</h1>
          <div className="mt-1 min-h-6 text-blue-100">{below}</div>
        </div>
      </div>
      <div className="mx-auto -mt-14 max-w-310 space-y-4 px-4 sm:px-6 lg:px-8">
        {remember ? children : <Fresh>{children}</Fresh>}
      </div>
    </>
  );
}
