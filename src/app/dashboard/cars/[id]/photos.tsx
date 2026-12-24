"use client";

import { useRef, useState, useTransition } from "react";
import { AskFirst } from "@/components/ask-first";
import { CarPicture } from "@/components/car-picture";
import { FieldNote } from "@/components/field";
import { Select } from "@/components/select";
import { SmallIcon } from "@/components/small-icon";
import { addPhoto, chooseSample, makeMainPhoto, removePhoto, removeAllPhotos } from "@/lib/cars/actions";
import type { Car } from "@/lib/cars/cars";
import { models } from "@/lib/cars/models";
import { maxPhotos } from "@/lib/cars/schemas";
import { shrink } from "@/lib/picture";
import { Section } from "../../settings-form";

const samples = Object.fromEntries(models.map((m) => [m.id, m.name]));
const small = "min-h-11 text-row font-bold underline-offset-4 hover:underline disabled:opacity-50";

/** Every change here is saved right away. */
export function Photos({ car }: { car: Car }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();
  const [doing, setDoing] = useState("");
  const [busy, start] = useTransition();
  const { photos } = car;
  const room = maxPhotos - photos.length;

  const run = (text: string, change: () => Promise<{ problem: string } | undefined>) => {
    setProblem(undefined);
    setDoing(text);
    start(async () => {
      const result = await change().catch(() => ({ problem: "That didn't work. Check your internet, then try again." }));
      setProblem(result?.problem);
    });
  };

  const upload = (files: File[]) =>
    run("Uploading…", async () => {
      for (const file of files.slice(0, room)) {
        const form = new FormData();
        try {
          const big = await shrink(file, "photo");
          form.set("file", big);
          form.set("small", await shrink(big, "small"));
        } catch {
          return { problem: "This file can't be opened. Choose a JPG or PNG picture." };
        }
        const result = await addPhoto(car.id, form);
        if (result) return result;
      }
      if (files.length > room) return { problem: `A car can have ${maxPhotos} photos. The rest weren't added.` };
    });

  return (
    <Section title="Photos">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        aria-label="Photos"
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // so the same file can be chosen again
          if (files.length) upload(files);
        }}
      />
      {photos.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, i) => (
            <li key={photo.path}>
              {/* eslint-disable-next-line @next/next/no-img-element -- already made small before upload */}
              <img
                src={photo.small}
                alt={`Photo ${i + 1}`}
                className="aspect-8/5 w-full rounded-field border border-line bg-page object-cover"
              />
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                {i === 0 ? (
                  <span className="flex min-h-11 items-center gap-1.5 text-row font-semibold text-green">
                    <SmallIcon name="check" className="size-4" /> Main
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Make photo ${i + 1} the main photo`}
                    onClick={() => run("Saving…", () => makeMainPhoto(car.id, photo.path))}
                    className={`${small} text-blue-700`}
                  >
                    Make main
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => run("Removing…", () => removePhoto(car.id, photo.path))}
                  className={`${small} text-red`}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <CarPicture car={car} className="aspect-8/5 w-full rounded-field sm:w-60" />
          <div className="flex-1">
            <Select
              label="Sample picture"
              name="sample"
              options={samples}
              empty="Just an icon"
              defaultValue={car.sample_picture ?? ""}
              disabled={busy}
              onChange={(e) => {
                const { value } = e.target;
                run("Saving…", () => chooseSample(car.id, value));
              }}
              hint="Renters see this until you add your own photos."
            />
          </div>
        </div>
      )}
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${room ? "" : "-ml-3"}`}>
        {room > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-field border border-field px-5 font-bold hover:bg-page disabled:text-grey"
          >
            <SmallIcon name="upload" className="size-4" />
            <span role="status">{busy ? doing : photos.length ? "Add photos" : "Use my own photos"}</span>
          </button>
        )}
        {photos.length > 0 && (
          <AskFirst
            button="Use sample again"
            title="Use the sample picture again?"
            text="Your own photos of this car will be deleted."
            yes="Delete my photos"
            no="Keep my photos"
            action={removeAllPhotos}
          >
            <input type="hidden" name="id" value={car.id} />
          </AskFirst>
        )}
      </div>
      <FieldNote error={problem} hint={photos.length ? `Up to ${maxPhotos} photos.` : undefined} />
    </Section>
  );
}
