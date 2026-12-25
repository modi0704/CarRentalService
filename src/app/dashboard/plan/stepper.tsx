"use client";

import { SmallIcon } from "@/components/small-icon";

const button =
  "grid size-12 place-items-center rounded-field border border-field bg-white hover:bg-page disabled:border-line disabled:text-field disabled:hover:bg-white";

/** Minus, a number and plus. */
export function Stepper({
  label,
  value,
  min,
  max = 200,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center">
      <button type="button" aria-label="One less" disabled={value <= min} onClick={() => onChange(value - 1)} className={button}>
        <span aria-hidden className="h-0.75 w-4 rounded-full bg-current" />
      </button>
      <output className="w-14 text-center text-section">{value}</output>
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>
        <SmallIcon name="plus" className="size-4" />
      </button>
    </div>
  );
}
