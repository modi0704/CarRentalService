// How long things are kept. The database deletes by the same days: private.id_photo_until, shops_to_delete and old_accounts.
// The Privacy Policy names them too. Changing one means changing all of them.

export const idDaysAfterTrip = 90;
export const idDaysWithoutTrip = 7;
export const closedShopDays = 90;
export const unusedLoginDays = 90;

export const idPhotosKept = `ID photos are kept for ${idDaysAfterTrip} days after the trip, or ${idDaysWithoutTrip} days when there was no trip.`;

export const deletedOn = (closedAt: string) => new Date(Date.parse(closedAt) + closedShopDays * 86_400_000);
