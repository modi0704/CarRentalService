"use client";

import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { useNewest } from "@/components/newest";
import { SmallIcon } from "@/components/small-icon";
import { branchText } from "@/lib/booking/branch";
import type { RenterCar, ShopPage } from "@/lib/booking/shop";
import { carState, quote, tripQuery } from "@/lib/booking/trip";
import { formatPeso } from "@/lib/money";
import { CantReserve } from "../../cant-reserve";
import { CarFacts } from "../../car-facts";
import { PriceList } from "../../price-list";
import { TripBox } from "../../trip-box";
import { useTrip } from "../../use-trip";
import { Gallery } from "./gallery";

export function CarView({ shop, car, now }: { shop: ShopPage; car: RenterCar; now: Date }) {
  useNewest();
  const state = useTrip([car], now);
  const { trip, offered } = state;
  const price = quote(car, shop, trip);
  if (!price) return null; // every car has at least one price
  const free = carState(car, trip, now) === "free";
  const book = `/${shop.slug}/cars/${car.id}/book?${tripQuery(trip)}`;

  return (
    <div className="mx-auto max-w-270 pb-32 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-6 lg:px-8 lg:pt-8 lg:pb-12">
      <div>
        <div className="relative overflow-hidden lg:rounded-card">
          <Gallery car={car} />
          <Link
            href={`/${shop.slug}?${tripQuery(trip)}`}
            aria-label="All cars"
            className="absolute top-3 left-3 flex size-11 items-center justify-center gap-2 rounded-full bg-white text-row font-bold text-ink hover:bg-page lg:w-auto lg:px-4"
          >
            <SmallIcon name="next" className="size-4 rotate-180" />
            <span className="hidden lg:inline">All cars</span>
          </Link>
        </div>
        <div className="space-y-4 px-4 py-5 sm:px-6 lg:px-0">
          <div>
            <p className="text-row text-grey lg:hidden">{shop.name}</p>
            <h1 className="mb-2 text-title break-words">{car.name_model}</h1>
            <CarFacts car={car} />
          </div>
          {car.branch_name && (
            <section>
              <h2 className="text-card">Pick up at</h2>
              <p className="mt-1 break-words text-grey">{branchText(car)}</p>
            </section>
          )}
          {car.features_notes && (
            <section>
              <h2 className="text-card">Good to know</h2>
              <p className="mt-1 break-words whitespace-pre-line text-grey">{car.features_notes}</p>
            </section>
          )}
          {offered.length === 1 && (
            <p className="text-row font-semibold">
              {offered[0] === "self_drive" ? "Self-drive only" : "Always comes with a driver"}
            </p>
          )}
        </div>
      </div>
      <section
        aria-label="Your trip"
        className="mx-4 space-y-4 rounded-card border border-line bg-white p-4 sm:mx-6 lg:sticky lg:top-6 lg:mx-0"
      >
        <TripBox {...state} now={now} busy={car.busy} />
        {free ? <PriceList price={price} /> : <CantReserve shop={shop} car={car} trip={trip} now={now} />}
        {free && (
          <div className="hidden lg:block">
            <ButtonLink href={book} className="w-full">
              Reserve this car
            </ButtonLink>
          </div>
        )}
      </section>
      {free && (
        <div className="fixed inset-x-0 bottom-0 z-10 bg-white shadow-float lg:hidden">
          <div className="mx-auto flex max-w-270 items-center justify-between gap-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <p>
              <span className="block text-section font-extrabold">{formatPeso(price.total)}</span>
              <span className="block text-small text-grey">
                Total for {price.days} {price.days === 1 ? "day" : "days"}
              </span>
            </p>
            <ButtonLink href={book}>Reserve this car</ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}
