"use client";

import { buttonStyle } from "@/components/button";
import { PopUpForm } from "@/components/pop-up-form";
import { cancelMyBooking } from "@/lib/booking/actions";

export const CancelBooking = ({ text }: { text: string }) => (
  <PopUpForm
    button="Cancel booking"
    buttonStyle={buttonStyle("danger", "w-full")}
    title="Cancel this booking?"
    text={text}
    yes="Cancel booking"
    yesLook="final"
    no="Keep booking"
    action={cancelMyBooking}
  />
);
