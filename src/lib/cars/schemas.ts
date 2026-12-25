import { z } from "zod";
import { optional, optionalNumber, wholeNumber, words } from "../rules";
import { categories, fuels, statuses, transmissions } from "./models";

/** At most this many per car. The database has the same rule. */
export const maxPhotos = 6;

const oneOf = <T extends string>(options: Record<T, string>, message: string) =>
  z.enum(Object.keys(options) as [T, ...T[]], message);

/** "nbc-1234" becomes "NBC 1234". */
export const toPlate = (input: string) => input.toUpperCase().replace(/[\s-]+/g, " ").trim();

const price = optionalNumber(1, 100_000, "Enter an amount from ₱1 to ₱100,000.");

export const carSchema = z
  .object({
    name_model: words("Enter the car's name."),
    plate_number: z
      .string()
      .transform((value) => toPlate(value) || null)
      .pipe(
        z
          .string()
          .regex(/^[A-Z0-9 ]{2,12}$/, "Use only letters and numbers, such as NBC 1234.")
          .nullable(),
      ),
    category: oneOf(categories, "Choose the type of car."),
    transmission: oneOf(transmissions, "Choose automatic or manual."),
    seats: wholeNumber(1, 60, "Enter a number from 1 to 60."),
    fuel_type: oneOf(fuels, "Choose the fuel."),
    self_drive_rate: price,
    with_driver_rate: price,
    out_of_town_surcharge: optionalNumber(0, 100_000, "Enter an amount up to ₱100,000.").transform((v) => v ?? 0),
    security_deposit: optionalNumber(0, 1_000_000, "Enter an amount up to ₱1,000,000."),
    branch_id: z
      .string()
      .transform((value) => value || null)
      .pipe(z.uuid("Choose a branch.").nullable()),
    status: oneOf(statuses, "Choose one."),
    features_notes: optional(z.string().max(500, "Use 500 characters or fewer.")),
  })
  .refine((car) => car.self_drive_rate !== null || car.with_driver_rate !== null, {
    path: ["self_drive_rate"],
    message: "Enter at least one daily price.",
    when: () => true, // also when other boxes have mistakes, so all of them show at once
  });
