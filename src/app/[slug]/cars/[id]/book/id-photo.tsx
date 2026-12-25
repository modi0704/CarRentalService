"use client";

import { useRef, useState } from "react";
import { FieldNote } from "@/components/field";
import { SmallIcon } from "@/components/small-icon";
import { idDaysAfterTrip } from "@/lib/keep";
import { shrink } from "@/lib/picture";
import { useRenter } from "../../../renter";

/** The photo stays on the phone until the renter taps "Reserve this car". */
export function IdPhoto({ label, error, onChange }: { label: string; error?: string; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [{ photo }, save] = useRenter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const take = async (picked: File) => {
    setBusy(true);
    setProblem(undefined);
    onChange();
    try {
      const file = await shrink(picked, "photo");
      if (photo) URL.revokeObjectURL(photo.url);
      save({ photo: { file, url: URL.createObjectURL(file) } });
    } catch {
      setProblem("This file can't be opened. Choose a JPG or PNG picture.");
    }
    setBusy(false);
  };

  const wrong = problem ?? error;
  return (
    <div data-invalid={wrong ? "" : undefined}>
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
          if (file) take(file);
        }}
      />
      {photo ? (
        <div className="flex items-center gap-4 rounded-field border border-line p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture on this phone */}
          <img src={photo.url} alt="Your ID" className="h-20 w-28 shrink-0 rounded-field bg-page object-contain" />
          <div>
            <p role="status" className="flex items-center gap-1.5 text-row font-semibold text-green">
              {busy ? (
                "Please wait…"
              ) : (
                <>
                  <SmallIcon name="check" className="size-4" /> Photo added
                </>
              )}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => input.current?.click()}
              className="min-h-11 text-row font-bold text-brand-strong underline-offset-4 hover:underline"
            >
              Change
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className={`flex min-h-24 w-full items-center justify-center gap-3 rounded-field border border-dashed px-4 font-semibold hover:bg-page ${wrong ? "border-red" : "border-field"}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small SVG */}
          <img src="/icons/id-card.svg" alt="" width={40} height={40} />
          <span role="status">{busy ? "Please wait…" : "Take or choose a photo"}</span>
        </button>
      )}
      <FieldNote error={wrong} hint={`Make sure your name and face are clear. Only the shop can see this photo. It's deleted ${idDaysAfterTrip} days after your trip.`} />
    </div>
  );
}
