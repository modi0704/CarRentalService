"use client";

import Link from "next/link";
import { useState } from "react";
import { CarBadge } from "@/components/car-badge";
import { CarPicture } from "@/components/car-picture";
import { SearchBox } from "@/components/search-box";
import { SmallIcon } from "@/components/small-icon";
import { Toast } from "@/components/toast";
import type { Car } from "@/lib/cars/cars";
import { statuses } from "@/lib/cars/models";
import { priceText } from "@/lib/cars/words";
import { matches } from "@/lib/search";
import { CarMenu } from "./menu";

const filters = { all: "All", ...statuses, archived: "Archived" };
type Filter = keyof typeof filters;

/** "All" is every car in use. Archived cars only show under "Archived". */
const inFilter = (car: Car, filter: Filter) =>
  filter === "archived" ? !!car.archived_at : !car.archived_at && (filter === "all" || car.status === filter);

export function CarList({ cars }: { cars: Car[] }) {
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Car>();
  const [done, setDone] = useState<{ at: number; text: string }>();

  const count = (key: Filter) => cars.filter((car) => inFilter(car, key)).length;
  const chips = (Object.keys(filters) as Filter[]).filter((key) => key === "all" || key === filter || count(key));
  const shown = cars.filter((car) => inFilter(car, filter) && matches(`${car.name_model} ${car.plate_number ?? ""} ${car.branch?.name ?? ""}`, typed));

  return (
    <section className="rounded-card border border-line bg-white">
      <h2 className="sr-only">Your cars</h2>
      <div className="space-y-3 p-4 sm:p-5">
        {cars.length > 5 && <SearchBox label={cars.some((car) => car.branch) ? "Search name, plate or branch" : "Search by name or plate"} value={typed} onChange={setTyped} />}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-5 sm:px-5">
          {chips.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === filter}
              onClick={() => setFilter(key)}
              className="min-h-11 shrink-0 rounded-full border border-field px-4 text-row font-semibold hover:bg-page aria-pressed:border-blue-700 aria-pressed:bg-blue-100 aria-pressed:text-blue-700"
            >
              {filters[key]} {count(key)}
            </button>
          ))}
        </div>
      </div>
      {shown.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {shown.map((car) => (
            <li key={car.id} className="flex items-center pr-2 hover:bg-page sm:pr-3">
              <Link
                href={`/dashboard/cars/${car.id}`}
                className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 sm:gap-4 sm:pl-5"
              >
                <CarPicture car={car} className="h-15 w-24 rounded-field" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold break-words">{car.name_model}</span>
                  <span className="block truncate text-row text-grey">
                    {car.plate_number && <>{car.plate_number} · </>}
                    {priceText(car)}
                  </span>
                  {car.branch && <span className="block truncate text-row text-grey">{car.branch.name}</span>}
                  <span className="mt-1.5 block sm:hidden">
                    <CarBadge car={car} />
                  </span>
                </span>
                <span className="hidden sm:block">
                  <CarBadge car={car} />
                </span>
              </Link>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Menu for ${car.name_model} ${car.plate_number ?? ""}`}
                onClick={() => setOpen(car)}
                className="grid size-11 shrink-0 place-items-center rounded-field text-grey hover:bg-line"
              >
                <SmallIcon name="menu" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="border-t border-line px-5 py-10 text-center text-grey">
          {typed ? "No car matches your search." : "No cars here."}
        </p>
      )}
      {open && (
        <CarMenu
          key={open.id}
          car={open}
          onClose={() => setOpen(undefined)}
          onDone={(text) => setDone({ at: Date.now(), text })}
        />
      )}
      <Toast at={done?.at}>{done?.text}</Toast>
    </section>
  );
}
