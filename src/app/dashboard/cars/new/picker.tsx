"use client";

import Link from "next/link";
import { useState } from "react";
import { CarPicture } from "@/components/car-picture";
import { SearchBox } from "@/components/search-box";
import { categories, models } from "@/lib/cars/models";
import { matches } from "@/lib/search";

const tile = "flex h-full flex-col rounded-field border border-line p-2 text-center hover:border-blue-700 hover:bg-blue-100";

export function ModelPicker() {
  const [typed, setTyped] = useState("");
  const shown = models.filter((m) => matches(`${m.name} ${categories[m.category]}`, typed));
  const name = typed.trim();

  return (
    <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">
      <SearchBox label="Search cars" value={typed} onChange={setTyped} />
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 xl:grid-cols-5">
        {shown.map((m) => (
          <li key={m.id}>
            <Link href={`/dashboard/cars/new/details?model=${m.id}`} className={tile}>
              <CarPicture
                car={{ sample_picture: m.id, category: m.category, photos: [] }}
                className="aspect-8/5 w-full rounded-field"
              />
              <span className="flex flex-1 flex-col justify-center px-1 py-2">
                <span className="text-row font-semibold">{m.name}</span>
                <span className="text-small text-grey">{categories[m.category]}</span>
              </span>
            </Link>
          </li>
        ))}
        <li>
          <Link
            href={{ pathname: "/dashboard/cars/new/details", query: name && !shown.length ? { name } : {} }}
            className={`${tile} min-h-32 items-center justify-center border-dashed border-field px-3`}
          >
            <span className="text-row font-semibold break-words">
              {name && !shown.length ? `Add “${name}”` : "Another car"}
            </span>
            <span className="text-small text-grey">Not in this list</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
