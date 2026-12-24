import { SmallIcon } from "@/components/small-icon";
import type { RenterCar } from "@/lib/booking/shop";
import { fuels, transmissions } from "@/lib/cars/models";

export function CarFacts({ car }: { car: RenterCar }) {
  const facts = [
    ["gears", transmissions[car.transmission]],
    ["seats", `${car.seats} ${car.seats === 1 ? "seat" : "seats"}`],
    ["fuel", fuels[car.fuel_type]],
  ] as const;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-row text-grey">
      {facts.map(([icon, text]) => (
        <li key={icon} className="flex items-center gap-1.5">
          <SmallIcon name={icon} className="size-4 text-brand-strong" />
          {text}
        </li>
      ))}
      {car.plate_ending && <li>Plate ends in {car.plate_ending}</li>}
    </ul>
  );
}

/** So nobody thinks a drawing shows the real car or its color. */
export function SampleTag({ car }: { car: Pick<RenterCar, "photos"> }) {
  if (car.photos.length) return null;
  return (
    <span className="absolute right-2 bottom-2 rounded-full bg-white/90 px-2.5 py-0.5 text-small font-semibold text-grey">
      Sample picture
    </span>
  );
}
