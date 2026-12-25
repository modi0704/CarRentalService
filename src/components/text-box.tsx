import { useId, type ComponentProps, type ReactNode } from "react";
import { FieldNote } from "./field";

type Props = ComponentProps<"textarea"> & { name: string; label: string; hint?: ReactNode; error?: string };

/** For more than one line of text. */
export function TextBox({ label, hint, error, rows = 3, ...box }: Props) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-row font-semibold">
        {label}
      </label>
      <textarea
        {...box}
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={`block w-full rounded-field border bg-white px-3.5 py-3 text-body disabled:bg-page ${error ? "border-red" : "border-field"}`}
      />
      <FieldNote id={`${id}-note`} hint={hint} error={error} />
    </div>
  );
}
