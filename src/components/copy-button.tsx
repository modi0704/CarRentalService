"use client";

import { useState } from "react";
import { SmallIcon } from "./small-icon";

export function CopyButton({ text, children }: { text: string; children: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      window.prompt("Copy this:", text);
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="flex min-h-11 items-center gap-1.5 rounded-field px-3 text-row font-bold text-brand-strong hover:bg-brand-soft"
    >
      <SmallIcon name={copied ? "check" : "copy"} className="size-4" />
      <span aria-live="polite">{copied ? "Copied" : children}</span>
    </button>
  );
}
