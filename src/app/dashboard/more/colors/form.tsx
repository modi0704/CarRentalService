"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ButtonLink, buttonStyle } from "@/components/button";
import { SmallIcon } from "@/components/small-icon";
import { saveColors } from "@/lib/shop/actions";
import { cantSave } from "@/lib/shop/can-save";
import { buttonColors, lookOf, mainColors, rentako } from "@/lib/shop/look";
import type { Shop } from "@/lib/shop/shop";
import { Section, SettingsForm } from "../../settings-form";
import { ColorPick } from "./color-pick";

type Named = Pick<Shop, "name" | "base_city">;

/** A small piece of the booking page. Only to look at. */
function Preview({ shop, logo, main, button }: { shop: Named; logo: string | null; main: string; button: string }) {
  return (
    <div aria-hidden style={lookOf(main || null, button || null)} className="overflow-hidden rounded-field border border-line bg-page select-none">
      <div className="flex items-center gap-3 bg-brand px-4 pt-4 pb-11 text-brand-text">
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element -- already made small before upload
          <img src={logo} alt="" className="size-11 shrink-0 rounded-field bg-white object-contain" />
        )}
        <div className="min-w-0">
          <p className="truncate text-card font-extrabold">{shop.name}</p>
          <p className="truncate text-small">{shop.base_city}</p>
        </div>
      </div>
      <div className="mx-4 -mt-7 mb-4 space-y-3 rounded-card border border-line bg-white p-3">
        <div className="grid grid-cols-2 gap-1 rounded-field border border-line p-1 text-center text-small font-semibold">
          <span className="rounded-[0.5rem] bg-brand-soft py-1.5 text-brand-strong">Self-drive</span>
          <span className="py-1.5 text-grey">With driver</span>
        </div>
        <p className="flex items-center gap-1.5 text-small text-grey">
          <SmallIcon name="gears" className="size-4 text-brand-strong" /> Automatic
          <SmallIcon name="seats" className="ml-2 size-4 text-brand-strong" /> 5 seats
        </p>
        <span className={buttonStyle("main", "w-full")}>Reserve this car</span>
        <span className="block text-center text-small font-bold text-brand-strong">My booking</span>
      </div>
    </div>
  );
}

export function ColorsForm({ shop, logo }: { shop: Shop; logo: string | null }) {
  const [state, action] = useActionState(saveColors, {});
  const [main, setMain] = useState(shop.brand_color ?? "");
  const [button, setButton] = useState(shop.brand_button_color ?? "");
  const errors = state.savedAt ? undefined : state.errors;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="space-y-3 rounded-card border border-line bg-white p-4 sm:p-5 lg:sticky lg:top-6 lg:order-last">
        <h2 className="text-section">This is how it looks</h2>
        <Preview shop={shop} logo={logo} main={main} button={button} />
        <ButtonLink href={`/${shop.slug}`} target="_blank" look="text" className="w-full">
          Open your booking page
        </ButtonLink>
      </section>
      <SettingsForm state={state} action={action} viewOnly={cantSave(shop)} keepChoices>
        <Section text="For your booking page. We keep the words easy to read on every color.">
          <ColorPick
            name="brand_color"
            label="Main color"
            first={{ text: "RentaKo blue", color: rentako.main }}
            colors={mainColors}
            value={main}
            onChange={setMain}
            error={errors?.brand_color}
          />
          <ColorPick
            name="brand_button_color"
            label="Buttons"
            first={main ? { text: "Same as main color", color: main } : { text: "RentaKo yellow", color: rentako.button }}
            colors={buttonColors}
            value={button}
            onChange={setButton}
            error={errors?.brand_button_color}
          />
        </Section>
        <p className="px-1 text-row text-grey">
          Your logo is in{" "}
          <Link href="/dashboard/more/details" className="font-bold text-blue-700 underline-offset-4 hover:underline">
            Shop details
          </Link>
          .
        </p>
      </SettingsForm>
    </div>
  );
}
