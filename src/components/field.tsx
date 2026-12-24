"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { SmallIcon } from "./small-icon";

type Props = Omit<ComponentProps<"input">, "size"> & {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Fixed text inside the box, such as ₱ or "hours". */
  before?: string;
  after?: string;
};

export function Field({ label, hint, error, before, after, type = "text", ...input }: Props) {
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const id = useId(); // never the name: a remembered page can have the same one

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-row font-semibold">
        {label}
      </label>
      <div
        className={`flex h-12 items-center rounded-field border bg-white outline-offset-2 has-disabled:bg-page has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-brand-strong ${
          error ? "border-red" : "border-field"
        }`}
      >
        {before && (
          <label htmlFor={id} aria-hidden className="max-w-1/2 shrink-0 truncate pl-3.5 text-grey">
            {before}
          </label>
        )}
        <input
          {...input}
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`h-full w-full min-w-0 flex-1 rounded-field bg-transparent pr-3.5 text-body outline-none placeholder:text-grey ${
            before ? "pl-0.5" : "pl-3.5"
          }`}
        />
        {after && (
          <label htmlFor={id} className="shrink-0 pr-3.5 text-grey">
            {after}
          </label>
        )}
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Hide password" : "Show password"}
            className="h-full min-w-16 shrink-0 rounded-field px-3 text-row font-bold text-brand-strong"
          >
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      <FieldNote id={`${id}-note`} hint={hint} error={error} />
    </div>
  );
}

export function FieldNote({ id, hint, error }: { id?: string; hint?: ReactNode; error?: string }) {
  if (!error && !hint) return null;
  return (
    <p
      id={id}
      className={`mt-1.5 flex items-start gap-1.5 text-row ${error ? "font-semibold text-red" : "text-grey"}`}
    >
      {error && <SmallIcon name="warning" className="mt-0.5 size-4" />}
      {error ?? hint}
    </p>
  );
}
