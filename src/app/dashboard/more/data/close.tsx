"use client";

import { buttonStyle } from "@/components/button";
import { Field } from "@/components/field";
import { PopUpForm } from "@/components/pop-up-form";
import { closeShop } from "@/lib/shop/actions";

export const CloseShop = ({ name, until }: { name: string; until: string }) => (
  <PopUpForm
    button="Close my shop"
    buttonStyle={buttonStyle("danger", "w-full sm:w-auto")}
    title="Close your shop?"
    text={`Renters can't open your booking page anymore, and your team can't work in it. Everything is deleted on ${until}. What you paid for your plan isn't returned.`}
    yes="Close my shop"
    yesLook="final"
    no="Keep it open"
    action={closeShop}
  >
    {({ typed, errors }) => (
      <Field label={`Type ${name} to be sure`} name="name" autoComplete="off" defaultValue={typed?.name} error={errors?.name} />
    )}
  </PopUpForm>
);
