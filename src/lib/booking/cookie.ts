/** Remembers the last booking on this phone, so its page opens without typing anything. */
export const bookingCookie = {
  name: "booking",
  write: (code: string, phone: string) => `${code}.${phone}`,
  read(value = "") {
    const [, code, phone] = value.match(/^(RK-\d{4}-\d+)\.(09\d{9})$/) ?? [];
    return code ? { code, phone } : null;
  },
};
