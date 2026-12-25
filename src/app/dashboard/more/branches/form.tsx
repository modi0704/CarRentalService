"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/field";
import { SearchBox } from "@/components/search-box";
import { matches } from "@/lib/search";
import { saveBranch } from "@/lib/shop/actions";
import type { Branch } from "@/lib/shop/branches";
import { Section, SettingsForm } from "../../settings-form";

export type BranchCar = { id: string; name: string; plate: string | null; at: { id: string; name: string } | null };

/** Adds a branch, or changes this one. Its cars are ticked in the same form. */
export function BranchForm({ branch, cars, viewOnly }: { branch?: Branch; cars: BranchCar[]; viewOnly?: string }) {
  const [state, action] = useActionState(saveBranch, {});
  const { typed, errors } = state;
  const [typedCar, setTypedCar] = useState("");
  /** Only the cars that change. What a teammate does with the others stays. */
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const here = (car: BranchCar) => !!branch && car.at?.id === branch.id;
  const ticked = (car: BranchCar) => changed[car.id] ?? here(car);
  const shown = cars.filter((car) => matches(`${car.name} ${car.plate ?? ""}`, typedCar));

  return (
    <SettingsForm state={state} action={action} viewOnly={viewOnly} save={branch ? "Save" : "Add branch"} keepChoices>
      {branch && <input type="hidden" name="id" value={branch.id} />}
      {cars
        .filter((car) => ticked(car) !== here(car))
        .map((car) => (
          <input key={car.id} type="hidden" name={ticked(car) ? "in" : "out"} value={car.id} />
        ))}
      <Section>
        <Field
          label="Name"
          name="name"
          maxLength={60}
          defaultValue={typed?.name ?? branch?.name ?? ""}
          hint="Such as the city or area. Renters see it."
          error={errors?.name}
        />
        <Field
          label="Address"
          name="address"
          maxLength={200}
          autoComplete="off"
          defaultValue={typed?.address ?? branch?.address ?? ""}
          hint="Optional. Where renters pick up the car."
          error={errors?.address}
        />
      </Section>
      {cars.length > 0 && (
        <Section title="Cars at this branch">
          {cars.length > 8 && <SearchBox label="Search by name or plate" value={typedCar} onChange={setTypedCar} />}
          <ul className="-my-2 divide-y divide-line">
            {shown.map((car) => (
              <li key={car.id}>
                <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    checked={ticked(car)}
                    onChange={(e) => setChanged({ ...changed, [car.id]: e.target.checked })}
                    className="size-5 shrink-0 accent-blue-700"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">{car.name}</span>
                    <span className="block text-row text-grey">
                      {[car.plate, car.at && !here(car) && `Now at ${car.at.name}`].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </label>
              </li>
            ))}
            {!shown.length && <li className="py-4 text-center text-grey">No car matches your search.</li>}
          </ul>
        </Section>
      )}
    </SettingsForm>
  );
}
