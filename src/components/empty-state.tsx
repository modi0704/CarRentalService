import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: string;
  title: string;
  text: string;
  /** A button for the next step. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-line bg-white px-6 py-12 text-center">
      <span className="grid size-18 place-items-center rounded-sheet bg-brand-soft">
        {/* eslint-disable-next-line @next/next/no-img-element -- small SVG, nothing to optimize */}
        <img src={`/icons/${icon}.svg`} alt="" width={44} height={44} />
      </span>
      <h2 className="mt-4 text-section">{title}</h2>
      <p className="mt-1 max-w-sm text-grey">{text}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
