"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { saveContact } from "@/lib/admin/actions";
import type { getContact } from "@/lib/contact";
import { Section, SettingsForm } from "../../dashboard/settings-form";

export function ContactForm({ contact }: { contact: Awaited<ReturnType<typeof getContact>> }) {
  const [state, action] = useActionState(saveContact, {});
  const { typed, errors } = state;
  return (
    <SettingsForm state={state} action={action}>
      <Section>
        <Field
          label="Messenger"
          name="messenger"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          defaultValue={typed?.messenger ?? contact?.messenger_url?.replace("https://", "") ?? ""}
          hint="RentaKo's Facebook page, such as m.me/rentako. Shops see a Message RentaKo button."
          error={errors?.messenger}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          defaultValue={typed?.email ?? contact?.email ?? ""}
          hint="Everyone can see this. Use one for RentaKo, not your own."
          error={errors?.email}
        />
      </Section>
      <Section title="Who runs RentaKo" text="Shown in the Privacy Policy and Terms. People must be able to see who you are.">
        <Field
          label="Business name"
          name="company"
          maxLength={120}
          defaultValue={typed?.company ?? contact?.company ?? ""}
          hint="The same as on your DTI or SEC papers."
          error={errors?.company}
        />
        <Field
          label="Business address"
          name="address"
          maxLength={200}
          defaultValue={typed?.address ?? contact?.address ?? ""}
          error={errors?.address}
        />
      </Section>
    </SettingsForm>
  );
}
