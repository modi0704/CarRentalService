/** Types of cars. The words are what people see. */
export const categories = {
  sedan: "Sedan",
  hatchback: "Hatchback",
  suv: "SUV",
  "7-seater": "7-seater",
  pickup: "Pickup",
  van: "Van",
} as const;
export const transmissions = { automatic: "Automatic", manual: "Manual" } as const;
export const fuels = { gasoline: "Gasoline", diesel: "Diesel", hybrid: "Hybrid", electric: "Electric" } as const;
export const statuses = { available: "Available", maintenance: "Maintenance", hidden: "Hidden" } as const;

export type Category = keyof typeof categories;
export type Transmission = keyof typeof transmissions;
export type Fuel = keyof typeof fuels;

const model = (id: string, name: string, category: Category, seats: number, fuel: Fuel) => ({
  id,
  name,
  category,
  seats,
  fuel,
});

/**
 * The cars with a sample picture (public/cars/<id>.svg). Seats and fuel are only
 * the usual ones, to save typing. The shop can change them.
 */
export const models = [
  model("toyota-vios", "Toyota Vios", "sedan", 5, "gasoline"),
  model("mitsubishi-mirage-g4", "Mitsubishi Mirage G4", "sedan", 5, "gasoline"),
  model("honda-city", "Honda City", "sedan", 5, "gasoline"),
  model("nissan-almera", "Nissan Almera", "sedan", 5, "gasoline"),
  model("hyundai-accent", "Hyundai Accent", "sedan", 5, "gasoline"),
  model("toyota-wigo", "Toyota Wigo", "hatchback", 5, "gasoline"),
  model("honda-brio", "Honda Brio", "hatchback", 5, "gasoline"),
  model("mitsubishi-xpander", "Mitsubishi Xpander", "7-seater", 7, "gasoline"),
  model("toyota-avanza", "Toyota Avanza", "7-seater", 7, "gasoline"),
  model("toyota-innova", "Toyota Innova", "7-seater", 8, "diesel"),
  model("toyota-innova-zenix", "Toyota Innova Zenix", "7-seater", 7, "hybrid"),
  model("toyota-veloz", "Toyota Veloz", "7-seater", 7, "gasoline"),
  model("toyota-rush", "Toyota Rush", "7-seater", 7, "gasoline"),
  model("honda-br-v", "Honda BR-V", "7-seater", 7, "gasoline"),
  model("hyundai-stargazer", "Hyundai Stargazer", "7-seater", 7, "gasoline"),
  model("toyota-raize", "Toyota Raize", "suv", 5, "gasoline"),
  model("toyota-corolla-cross", "Toyota Corolla Cross", "suv", 5, "gasoline"),
  model("suzuki-jimny", "Suzuki Jimny", "suv", 4, "gasoline"),
  model("toyota-fortuner", "Toyota Fortuner", "suv", 7, "diesel"),
  model("mitsubishi-montero-sport", "Mitsubishi Montero Sport", "suv", 7, "diesel"),
  model("ford-everest", "Ford Everest", "suv", 7, "diesel"),
  model("toyota-hilux", "Toyota Hilux", "pickup", 5, "diesel"),
  model("ford-ranger", "Ford Ranger", "pickup", 5, "diesel"),
  model("nissan-navara", "Nissan Navara", "pickup", 5, "diesel"),
  model("mitsubishi-strada", "Mitsubishi Strada", "pickup", 5, "diesel"),
  model("toyota-hiace-commuter", "Toyota HiAce Commuter", "van", 15, "diesel"),
  model("toyota-hiace-grandia", "Toyota HiAce Grandia", "van", 12, "diesel"),
  model("nissan-urvan", "Nissan Urvan", "van", 15, "diesel"),
  model("hyundai-staria", "Hyundai Staria", "van", 11, "diesel"),
  model("mitsubishi-l300", "Mitsubishi L300", "van", 16, "diesel"),
];

export type Model = (typeof models)[number];

/** In the address of the add page, for a car that isn't in the list. */
export const otherModel = "other";
export const findModel = (id: string) => models.find((m) => m.id === id);
