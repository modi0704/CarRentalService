import { getCars } from "@/lib/cars/cars";
import type { BranchCar } from "./form";

/** The cars that can be put at a branch. */
export const getBranchCars = async (): Promise<BranchCar[]> =>
  (await getCars())
    .filter((car) => !car.archived_at)
    .map((car) => ({ id: car.id, name: car.name_model, plate: car.plate_number, at: car.branch }));
