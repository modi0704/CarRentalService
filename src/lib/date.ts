const manila = "Asia/Manila";

const day = new Intl.DateTimeFormat("en-US", {
  timeZone: manila,
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** "Dec 27, 2026", always in Manila time. */
export const formatDate = (date: Date) => day.format(date);
