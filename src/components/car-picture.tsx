import type { Car } from "@/lib/cars/cars";

type Pictured = Pick<Car, "sample_picture" | "category"> & { photos: { small: string }[] };

/** The shop's own photo, else the sample picture, else an icon of the car's type. */
export function CarPicture({ car, className = "" }: { car: Pictured; className?: string }) {
  const photo = car.photos[0]?.small;
  const sample = car.sample_picture && `/cars/${car.sample_picture}.svg`;
  return (
    <span className={`relative block shrink-0 overflow-hidden bg-brand-soft ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already small, or an SVG */}
      <img
        src={photo ?? sample ?? `/icons/${car.category}.svg`}
        alt=""
        loading="lazy"
        className={`absolute inset-0 size-full ${photo ? "object-cover" : sample ? "object-contain p-[4%]" : "object-contain p-[15%]"}`}
      />
    </span>
  );
}
