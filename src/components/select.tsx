import { useId, type ComponentProps } from "react";
import { FieldNote } from "./field";
import { SmallIcon } from "./small-icon";

type Props = ComponentProps<"select"> & {
  name: string;
  label: string;
  options: Record<string, string>;
  /** Shown first when nothing is chosen yet. */
  empty?: string;
  hint?: string;
  error?: string;
};

export function Select({ label, options, empty, hint, error, defaultValue, ...select }: Props) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-row font-semibold">
        {label}
      </label>
      <div className="relative">
        <select
          // After saving, the browser puts back the first choice it knew. A new key makes it forget.
          key={String(defaultValue)}
          {...select}
          id={id}
          defaultValue={defaultValue}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`h-12 w-full appearance-none rounded-field border bg-white pr-9 pl-3.5 text-body text-ellipsis disabled:bg-page ${
            error ? "border-red" : "border-field"
          }`}
        >
          {empty !== undefined && <option value="">{empty}</option>}
          {Object.entries(options).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <SmallIcon
          name="next"
          className="pointer-events-none absolute top-4 right-3.5 size-4 rotate-90 text-grey"
        />
      </div>
      <FieldNote id={`${id}-note`} hint={hint} error={error} />
    </div>
  );
}
