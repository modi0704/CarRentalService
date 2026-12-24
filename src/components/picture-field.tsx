"use client";

import { useRef, useState, useTransition } from "react";
import { shrink } from "@/lib/picture";
import { savePicture } from "@/lib/shop/actions";
import type { PictureKind } from "@/lib/shop/schemas";
import { FieldNote } from "./field";
import { SmallIcon } from "./small-icon";

/** Upload box. The picture is saved as soon as it is chosen. */
export function PictureField({
  kind,
  label,
  hint,
  url: saved,
  disabled,
}: {
  kind: PictureKind;
  label: string;
  hint: string;
  url: string | null;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(saved);
  const [problem, setProblem] = useState<string>();
  const [busy, start] = useTransition();

  const send = (file?: File) =>
    start(async () => {
      setProblem(undefined);
      const form = new FormData();
      if (file) {
        const small = await shrink(file, kind === "logo_url" ? "logo" : "photo").catch(() => null);
        if (!small) return setProblem("This file can't be opened. Choose a JPG or PNG picture.");
        form.set("file", small);
      }
      const result = await savePicture(kind, form).catch(() => ({ problem: "Upload failed. Check your internet, then try again." }));
      if ("problem" in result) setProblem(result.problem);
      else setUrl(result.url);
    });

  const choose = () => input.current?.click();
  const small = "min-h-11 text-row font-bold underline-offset-4 hover:underline disabled:opacity-50";

  return (
    <div>
      <p className="mb-1.5 text-row font-semibold">{label}</p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label={label}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so the same file can be chosen again
          if (file) send(file);
        }}
      />
      {url ? (
        <div className="flex items-center gap-4 rounded-field border border-line p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- already made small before upload */}
          <img src={url} alt={label} className="size-20 shrink-0 rounded-field bg-page object-contain" />
          <div>
            <p role="status" className="flex items-center gap-1.5 text-row font-semibold text-green">
              {busy ? "Please wait…" : <><SmallIcon name="check" className="size-4" /> Uploaded</>}
            </p>
            {!disabled && (
              <div className="flex gap-5">
                <button type="button" disabled={busy} onClick={choose} className={`${small} text-brand-strong`}>
                  Change
                </button>
                <button type="button" disabled={busy} onClick={() => send()} className={`${small} text-red`}>
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy || disabled}
          onClick={choose}
          className="flex min-h-24 w-full items-center justify-center gap-3 rounded-field border border-dashed border-field px-4 font-semibold hover:bg-page disabled:text-grey disabled:hover:bg-white"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small SVG */}
          <img src="/icons/upload.svg" alt="" width={36} height={36} className={disabled ? "opacity-55 grayscale" : ""} />
          <span role="status">{busy ? "Uploading…" : disabled ? "No picture yet" : "Choose a picture"}</span>
        </button>
      )}
      <FieldNote hint={disabled ? undefined : hint} error={problem} />
    </div>
  );
}
