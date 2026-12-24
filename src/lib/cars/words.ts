import { formatPeso } from "../money";
import type { Car } from "./cars";

/** "₱1,500 a day". The self-drive price first, because most renters look for that. */
export const priceText = (car: Pick<Car, "self_drive_rate" | "with_driver_rate">) =>
  car.self_drive_rate !== null
    ? `${formatPeso(car.self_drive_rate)} a day`
    : `${formatPeso(car.with_driver_rate ?? 0)} a day with driver`;

const cars = (count: number) => `${count} ${count === 1 ? "car" : "cars"}`;

export const carCount = (used: number, limit: number | null) =>
  limit === null ? cars(used) : `${used} of ${cars(limit)} used`;
