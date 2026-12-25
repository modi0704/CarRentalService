"use client";

import { useActionState } from "react";
import { Choice } from "@/components/choice";
import { Field } from "@/components/field";
import { Select } from "@/components/select";
import { TextBox } from "@/components/text-box";
import { saveCar } from "@/lib/cars/actions";
import type { Car } from "@/lib/cars/cars";
import { categories, fuels, transmissions } from "@/lib/cars/models";
import { formatPeso } from "@/lib/money";
import type { Branch } from "@/lib/shop/branches";
import { Section, SettingsForm } from "../settings-form";

export type CarValues = Partial<Omit<Car, "photos" | "photo_paths" | "branch">>;

const statusChoices = {
  available: "Available",
  maintenance: "Maintenance",
  hidden: "Hidden from renters",
};

/** Adds a car, or changes the one with this id. */
export function CarForm({
  id,
  car,
  sample,
  usualDeposit,
  branches,
}: {
  id?: string;
  car: CarValues;
  sample?: string;
  /** From the booking rules. Null: the shop asks for no deposit. */
  usualDeposit: number | null;
  /** Empty: this shop has no branches. */
  branches: Branch[];
}) {
  const [state, action] = useActionState(saveCar, {});
  const { typed, errors } = state;

  /** What was typed, else what is saved. */
  const value = (key: keyof CarValues) => typed?.[key] ?? String(car[key] ?? "");
  const price = (key: keyof CarValues) => ({
    name: key,
    inputMode: "numeric" as const,
    before: "₱",
    defaultValue: typed?.[key] ?? (car[key] ? Number(car[key]).toLocaleString("en-PH") : ""),
    error: errors?.[key],
  });

  return (
    <SettingsForm state={state} action={action} save={id ? "Save" : "Add car"}>
      {id ? <input type="hidden" name="id" value={id} /> : <input type="hidden" name="sample" value={sample ?? ""} />}
      <Section title="The car">
        <Field
          label="Name"
          name="name_model"
          maxLength={80}
          defaultValue={value("name_model")}
          hint="You can add the year or color, such as Toyota Vios 2023 Red."
          error={errors?.name_model}
        />
        <Field
          label="Plate number"
          name="plate_number"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={14}
          defaultValue={value("plate_number")}
          hint="Optional. It helps you tell cars of the same model apart."
          error={errors?.plate_number}
        />
        {branches.length > 0 && (
          <Select
            label="Branch"
            name="branch_id"
            options={Object.fromEntries(branches.map(({ id, name }) => [id, name]))}
            empty="No branch"
            defaultValue={value("branch_id")}
            hint="Where renters pick up this car."
            error={errors?.branch_id}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Type"
            name="category"
            options={categories}
            empty={car.category ? undefined : "Choose"}
            defaultValue={value("category")}
            error={errors?.category}
          />
          <Field
            label="Seats"
            name="seats"
            inputMode="numeric"
            maxLength={2}
            defaultValue={value("seats")}
            hint="Count the driver too."
            error={errors?.seats}
          />
        </div>
        <Choice
          name="transmission"
          label="Transmission"
          options={transmissions}
          defaultValue={value("transmission")}
          error={errors?.transmission}
        />
        <Select
          label="Fuel"
          name="fuel_type"
          options={fuels}
          empty={car.fuel_type ? undefined : "Choose"}
          defaultValue={value("fuel_type")}
          error={errors?.fuel_type}
        />
      </Section>
      <Section title="Prices per day" text="Leave one empty if you don't offer it.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Self-drive" {...price("self_drive_rate")} />
          <Field label="With driver" {...price("with_driver_rate")} />
        </div>
        <Field
          label="Extra per day for out-of-town trips"
          {...price("out_of_town_surcharge")}
          hint="Optional. Added to the price above."
        />
      </Section>
      {usualDeposit !== null && (
        <Section title="Security deposit">
          <Field
            label="Amount for this car"
            {...price("security_deposit")}
            defaultValue={typed?.security_deposit ?? car.security_deposit?.toLocaleString("en-PH") ?? ""}
            hint={`Leave it empty for your usual ${formatPeso(usualDeposit)}. Enter 0 for no deposit.`}
          />
        </Section>
      )}
      <Section title="More">
        <TextBox
          label="Good to know"
          name="features_notes"
          maxLength={500}
          defaultValue={value("features_notes")}
          hint="Optional. Renters see this, such as: Dashcam, USB charger, no smoking."
          error={errors?.features_notes}
        />
        <Choice
          name="status"
          label="Status"
          options={statusChoices}
          defaultValue={value("status") || "available"}
          error={errors?.status}
        />
      </Section>
    </SettingsForm>
  );
}
