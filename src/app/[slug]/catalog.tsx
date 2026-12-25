"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/badge";
import { CarPicture } from "@/components/car-picture";
import { useNewest } from "@/components/newest";
import { Select } from "@/components/select";
import { SmallIcon } from "@/components/small-icon";
import type { RenterCar, ShopPage } from "@/lib/booking/shop";
import { busyUntil, dailyRate, quote, tripQuery } from "@/lib/booking/trip";
import { categories, type Category } from "@/lib/cars/models";
import { formatDate, fromManila } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { CarFacts, SampleTag } from "./car-facts";
import { TripBox } from "./trip-box";
import { useTrip } from "./use-trip";

/** The trip box and the cars. Free cars first, the cheapest on top. */
export function Catalog({ shop, cars, now }: { shop: ShopPage; cars: RenterCar[]; now: Date }) {
  useNewest();
  const state = useTrip(cars, now);
  const { trip } = state;
  const [chosen, setChosen] = useState<Category>();
  const [from, setFrom] = useState("");

  const offered = cars.flatMap((car) => {
    const price = quote(car, shop, trip);
    if (!price) return [];
    const until = busyUntil(car.busy, trip);
    return { car, price, until, free: !until && !car.in_maintenance };
  });
  const branches = [...new Set(offered.flatMap(({ car }) => car.branch_name ?? []))].sort((a, b) => a.localeCompare(b));
  const branch = branches.includes(from) ? from : "";
  const here = offered.filter(({ car }) => !branch || car.branch_name === branch);
  const types = (Object.keys(categories) as Category[]).filter((key) => here.some(({ car }) => car.category === key));
  const type = chosen && types.includes(chosen) ? chosen : undefined;
  const shown = here
    .filter(({ car }) => !type || car.category === type)
    .sort(
      (a, b) =>
        Number(b.free) - Number(a.free) ||
        Number(a.car.in_maintenance) - Number(b.car.in_maintenance) ||
        a.price.total - b.price.total,
    );
  const free = shown.filter((one) => one.free).length;

  return (
    <>
      <section aria-label="Your trip" className="space-y-3 rounded-card border border-line bg-white p-4">
        <TripBox {...state} now={now} wide />
        {branches.length > 1 && (
          <div className="sm:max-w-xs">
            <Select
              label="Pick up at"
              name="branch"
              empty="Any branch"
              options={Object.fromEntries(branches.map((name) => [name, name]))}
              defaultValue={branch}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
        )}
      </section>
      {types.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6">
          {[undefined, ...types].map((key) => (
            <button
              key={key ?? "all"}
              type="button"
              aria-pressed={key === type}
              onClick={() => setChosen(key)}
              className="min-h-11 shrink-0 rounded-full border border-line bg-white px-4 text-row font-semibold hover:border-field aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-brand-text"
            >
              {key ? categories[key] : "All cars"}
            </button>
          ))}
        </div>
      )}
      <section>
        <h2 role="status" className="mb-3 text-card">
          {free ? `${free} ${free === 1 ? "car" : "cars"} free on your dates` : "No cars free on your dates. Try other dates."}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ car, price, until, free }) => (
            <li key={car.id} className="relative flex flex-col overflow-hidden rounded-card border border-line bg-white hover:border-field">
              <div className="relative">
                <CarPicture car={car} className={`aspect-8/5 ${free ? "" : "opacity-50 grayscale"}`} />
                {!free && (
                  <span className="absolute top-3 left-3">
                    <Badge look="grey" icon="booked">
                      {car.in_maintenance ? "Not available" : "Booked"}
                    </Badge>
                  </span>
                )}
                <SampleTag car={car} />
              </div>
              <div className="flex grow flex-col gap-2 p-4">
                <h3 className="text-card break-words">
                  <Link
                    href={`/${shop.slug}/cars/${car.id}?${tripQuery(trip)}`}
                    className="after:absolute after:inset-0 after:rounded-card"
                  >
                    {car.name_model}
                  </Link>
                </h3>
                <CarFacts car={car} />
                {car.branch_name && (
                  <p className="flex items-start gap-1.5 text-row text-grey">
                    <SmallIcon name="pin" className="mt-0.5 size-4 text-brand-strong" />
                    <span className="min-w-0 break-words">{car.branch_name}</span>
                  </p>
                )}
                {free ? (
                  <div className="mt-auto flex items-end justify-between gap-3 pt-1">
                    <p>
                      <span className="block text-section font-extrabold">{formatPeso(price.total)}</span>
                      <span className="block text-small text-grey">
                        {price.days === 1 ? "for 1 day" : `${price.days} days, ${formatPeso(price.total / price.days)} a day`}
                      </span>
                    </p>
                    <span aria-hidden className="flex shrink-0 items-center gap-1.5 text-row font-bold text-brand-strong">
                      See car <SmallIcon name="next" className="size-3.5" />
                    </span>
                  </div>
                ) : (
                  <p className="mt-auto pt-1 text-row font-semibold">
                    {until && !car.in_maintenance
                      ? `Free again on ${formatDate(fromManila(until))}`
                      : `${formatPeso(dailyRate(car, trip.drive) ?? 0)} a day`}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
