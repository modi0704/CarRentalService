"use client";

import { useRef, useState } from "react";
import { CarPicture } from "@/components/car-picture";
import { SmallIcon } from "@/components/small-icon";
import type { RenterCar } from "@/lib/booking/shop";
import { SampleTag } from "../../car-facts";

/** Swipe on a phone, arrows on a PC. */
export function Gallery({ car }: { car: RenterCar }) {
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const { photos } = car;

  if (photos.length < 2)
    return (
      <div className="relative">
        {photos.length ? (
          // eslint-disable-next-line @next/next/no-img-element -- already made small before upload
          <img src={photos[0].url} alt={car.name_model} className="aspect-8/5 w-full bg-brand-soft object-cover" />
        ) : (
          <CarPicture car={car} className="aspect-8/5" />
        )}
        <SampleTag car={car} />
      </div>
    );

  const go = (to: number) => strip.current?.scrollTo({ left: to * strip.current.clientWidth, behavior: "smooth" });
  const arrow =
    "absolute top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink hover:bg-white disabled:opacity-40 sm:grid";
  return (
    <div className="relative">
      <div
        ref={strip}
        tabIndex={0}
        role="group"
        aria-label={`${photos.length} photos of ${car.name_model}`}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex aspect-8/5 snap-x snap-mandatory overflow-x-auto bg-brand-soft -outline-offset-3 [scrollbar-width:none]"
      >
        {photos.map((photo, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- already made small before upload
          <img
            key={photo.url}
            src={photo.url}
            alt={`${car.name_model}, photo ${i + 1}`}
            loading={i ? "lazy" : undefined}
            className="size-full shrink-0 snap-center object-cover"
          />
        ))}
      </div>
      <button type="button" aria-label="Photo before" disabled={!at} onClick={() => go(at - 1)} className={`${arrow} left-3`}>
        <SmallIcon name="next" className="size-4 rotate-180" />
      </button>
      <button
        type="button"
        aria-label="Next photo"
        disabled={at >= photos.length - 1}
        onClick={() => go(at + 1)}
        className={`${arrow} right-3`}
      >
        <SmallIcon name="next" className="size-4" />
      </button>
      <span className="absolute right-3 bottom-3 rounded-full bg-ink/70 px-2.5 py-0.5 text-small font-semibold text-white">
        {at + 1} of {photos.length}
      </span>
    </div>
  );
}
