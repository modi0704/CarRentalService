import type { ComponentProps } from "react";
import { SmallIcon } from "./small-icon";

export const looks = {
  green: "bg-green-100 text-green",
  yellow: "bg-yellow-100 text-brown",
  grey: "bg-grey-100 text-grey-700",
  white: "border border-field bg-white text-grey",
  blue: "bg-blue-100 text-blue-700",
  dark: "bg-blue-900 text-white",
  red: "bg-red-100 text-red",
};

/** Always an icon, a word and a color, so nobody has to guess from the color. */
export function Badge({
  look,
  icon,
  children,
}: {
  look: keyof typeof looks;
  icon: ComponentProps<typeof SmallIcon>["name"];
  children: string;
}) {
  return (
    <span
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-small font-semibold whitespace-nowrap ${looks[look]}`}
    >
      <SmallIcon name={icon} className="size-3.5" />
      {children}
    </span>
  );
}
