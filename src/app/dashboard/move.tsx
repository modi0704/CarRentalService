import Link from "next/link";
import { SmallIcon } from "@/components/small-icon";

/** An arrow to the month or year before or after. Without "to" there is nothing there. */
export function Move({ to, label, back }: { to?: string; label: string; back?: boolean }) {
  if (!to) return <span className="size-11 shrink-0" />;
  return (
    <Link
      href={to}
      replace
      scroll={false}
      aria-label={label}
      className="grid size-11 shrink-0 place-items-center rounded-field text-blue-700 hover:bg-page"
    >
      <SmallIcon name="next" className={`size-4 ${back ? "rotate-180" : ""}`} />
    </Link>
  );
}
