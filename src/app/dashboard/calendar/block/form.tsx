"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Choice } from "@/components/choice";
import { DatesBox } from "@/components/dates-box";
import { useDone } from "@/components/done";
import { Field, FieldNote } from "@/components/field";
import { Select } from "@/components/select";
import { busyUntil, type Busy, type Dates } from "@/lib/booking/trip";
import { blockDates } from "@/lib/calendar/actions";
import { reasons } from "@/lib/calendar/words";
import { addDays, formatDateTime, fromManila, toManila } from "@/lib/date";
import type { FormState } from "@/lib/form";
import { Section, SettingsForm } from "../../settings-form";

/** From the next half hour, for one day. */
function fromNow(now: Date): Dates {
  const half = 30 * 60_000;
  const pickup = toManila(new Date(Math.ceil(+now / half) * half));
  return { pickup, back: `${addDays(pickup.slice(0, 10), 1)}${pickup.slice(10)}` };
}

export function BlockForm({
  cars,
  car: first = "",
  busy,
  now,
}: {
  cars: Record<string, string>;
  car?: string;
  busy: Record<string, Busy[]>;
  now: Date;
}) {
  const router = useRouter();
  const say = useDone();
  const [car, setCar] = useState(first);
  const [dates, setDates] = useState(() => fromNow(now));
  const [state, action] = useActionState(async (_: FormState, form: FormData) => {
    const result = await blockDates(form);
    if (!result.savedAt) return result;
    say("Dates blocked");
    router.replace(`/dashboard/calendar?day=${dates.pickup.slice(0, 10)}`);
    return {};
  }, {});
  const { typed, errors } = state;
  const taken = busyUntil(busy[car] ?? [], dates);

  return (
    <SettingsForm state={state} action={action} save="Block dates">
      <Section>
        <Select
          label="Car"
          name="car"
          options={cars}
          empty={first ? undefined : "Choose a car"}
          defaultValue={car}
          autoFocus={car !== first} // the box is a new one after each choice, see Select
          onChange={(e) => setCar(e.target.value)}
          error={car ? undefined : errors?.car}
        />
        <div>
          <p className="mb-1.5 text-row font-semibold">Dates</p>
          <DatesBox dates={dates} setDates={setDates} kind="block" now={now} busy={busy[car]} />
          <FieldNote
            error={
              errors?.from ??
              errors?.until ??
              (taken && `This car is already taken on these dates, until ${formatDateTime(fromManila(taken))}.`)
            }
          />
          <input type="hidden" name="from" value={dates.pickup} />
          <input type="hidden" name="until" value={dates.back} />
        </div>
        <Choice name="why" label="Reason" options={reasons} defaultValue={typed?.why} error={errors?.why} />
        <Field
          label="Note"
          name="note"
          maxLength={200}
          autoComplete="off"
          defaultValue={typed?.note}
          hint="Optional. Only your team sees this, such as: Mang Jose, 0917 123 4567."
          error={errors?.note}
        />
      </Section>
    </SettingsForm>
  );
}
