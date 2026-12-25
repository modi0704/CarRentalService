"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { PictureField } from "@/components/picture-field";
import { saveDetails } from "@/lib/shop/actions";
import { cantSave } from "@/lib/shop/can-save";
import type { Shop } from "@/lib/shop/shop";
import { Section, SettingsForm } from "../../settings-form";

export function DetailsForm({ shop, logo, host }: { shop: Shop; logo: string | null; host: string }) {
  const [state, action] = useActionState(saveDetails, {});
  const { typed, errors } = state;
  return (
    <SettingsForm state={state} action={action} viewOnly={cantSave(shop)}>
      <Section>
        <PictureField kind="logo_url" label="Logo" hint="Optional. A square picture looks best." url={logo} disabled={!!cantSave(shop)} />
        <Field label="Shop name" name="name" maxLength={80} defaultValue={typed?.name ?? shop.name} error={errors?.name} />
        <Field label="City" name="city" maxLength={80} defaultValue={typed?.city ?? shop.base_city ?? ""} error={errors?.city} />
        <Field
          label="Messenger"
          name="messenger"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          defaultValue={typed?.messenger ?? shop.messenger_url?.replace("https://", "") ?? ""}
          hint="Your Facebook page's name or link, such as m.me/yourshop. Renters use it to message you."
          error={errors?.messenger}
        />
        <Field
          label="Your booking page link"
          name="slug"
          before={`${host}/`}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          defaultValue={typed?.slug ?? shop.slug}
          hint="If you change this, the old link stops working."
          error={errors?.slug}
        />
      </Section>
    </SettingsForm>
  );
}
