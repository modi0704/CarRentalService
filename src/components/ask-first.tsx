import type { ComponentProps } from "react";
import { PopUpForm } from "./pop-up-form";

/** A small red button that asks "Are you sure?" before it does something. */
export const AskFirst = (props: Omit<ComponentProps<typeof PopUpForm>, "buttonStyle" | "yesLook">) => (
  <PopUpForm
    {...props}
    yesLook="final"
    buttonStyle="min-h-11 rounded-field px-3 text-row font-bold text-red hover:bg-red-100"
  />
);
