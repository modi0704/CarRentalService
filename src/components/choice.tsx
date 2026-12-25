import { useId } from "react";
import { FieldNote } from "./field";

/**
 * Two or more options to pick one from, all visible. Fields that belong to one
 * option are shown with CSS (see the booking rules form), so everything also works on a slow
 * phone where the page's scripts haven't loaded yet.
 */
export function Choice<T extends string>({
  name,
  label,
  options,
  defaultValue,
  error,
  hint,
  pairs,
  stacked,
}: {
  name: string;
  label: string;
  options: Record<T, string>;
  defaultValue?: string;
  error?: string;
  hint?: string;
  /** Two next to each other, for short words. */
  pairs?: boolean;
  /** Always one below the other, for long words. */
  stacked?: boolean;
}) {
  const note = useId();
  return (
    <fieldset data-invalid={error ? "" : undefined} aria-describedby={error || hint ? note : undefined}>
      <legend className="mb-1.5 text-row font-semibold">{label}</legend>
      <div className={`grid gap-2 ${pairs ? "grid-cols-2" : stacked ? "" : "sm:auto-cols-fr sm:grid-flow-col"}`}>
        {(Object.entries(options) as [T, string][]).map(([key, text]) => (
          <label
            key={key}
            className={`flex min-h-12 items-center gap-3 rounded-field border px-3.5 py-2 has-checked:border-brand-strong has-checked:bg-brand-soft has-checked:font-semibold ${error ? "border-red" : "border-field"}`}
          >
            <input
              type="radio"
              name={name}
              value={key}
              defaultChecked={key === defaultValue}
              className="size-5 shrink-0 accent-brand-strong"
            />
            {text}
          </label>
        ))}
      </div>
      <FieldNote id={note} error={error} hint={hint} />
    </fieldset>
  );
}
