/** Remembers the last booking on this phone, so its page opens without typing anything. */
export const bookingCookie = {
  name: "booking",
  read: (value = "") => (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value) ? value : null),
};
