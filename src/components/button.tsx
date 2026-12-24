"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";

const looks = {
  main: "bg-button text-button-text hover:bg-button-pressed active:bg-button-pressed",
  second: "border border-field bg-white text-ink hover:bg-page",
  text: "text-brand-strong underline-offset-4 hover:underline",
  danger: "border border-red bg-white text-red hover:bg-red-100",
  final: "bg-red text-white hover:opacity-90", // only inside an "Are you sure?" box
};

type Look = { look?: keyof typeof looks; className?: string; children: ReactNode };

export const buttonStyle = (look: keyof typeof looks, className = "") =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-field px-5 text-center font-bold transition-colors ${looks[look]} ${className}`;

export function ButtonLink({
  look = "main",
  className,
  ...props
}: Look & ComponentProps<typeof Link>) {
  return <Link {...props} className={buttonStyle(look, className)} />;
}

/** Submits the form around it. Keeps its width and can't be tapped twice. */
export function SubmitButton({ look = "main", className, children }: Look) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonStyle(look, `relative ${className ?? ""}`)}>
      <span className={pending ? "invisible" : "contents"}>{children}</span>
      {pending && (
        <span className="absolute inset-0 grid place-items-center">
          <span className="size-5 animate-spin rounded-full border-[3px] border-current border-r-transparent" />
          <span className="sr-only" role="status">
            Please wait
          </span>
        </span>
      )}
    </button>
  );
}
