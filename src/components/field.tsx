"use client";

import { useState, type ComponentProps } from "react";
import { SmallIcon } from "./small-icon";

type Props = ComponentProps<"input"> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
};

export function Field({ label, hint, error, type = "text", ...input }: Props) {
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const id = `field-${input.name}`;
  const note = error ?? hint;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-row font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          {...input}
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`h-12 w-full rounded-field border bg-white px-3.5 text-body placeholder:text-grey ${
            error ? "border-red" : "border-field"
          } ${isPassword ? "pr-18" : ""}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 min-w-16 rounded-field px-3 text-row font-bold text-blue-700"
          >
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {note && (
        <p
          id={`${id}-note`}
          className={`mt-1.5 flex items-start gap-1.5 text-row ${error ? "font-semibold text-red" : "text-grey"}`}
        >
          {error && <SmallIcon name="warning" className="mt-0.5 size-4" />}
          {note}
        </p>
      )}
    </div>
  );
}
