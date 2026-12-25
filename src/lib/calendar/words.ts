/** Why a car can't be booked, without a booking. */
export const reasons = { walk_in: "Walk-in", maintenance: "Maintenance", owner_use: "Owner use" } as const;
export type Reason = keyof typeof reasons;
