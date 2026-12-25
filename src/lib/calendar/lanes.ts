/** From and until are moments in milliseconds. */
type Time = { from: number; until: number };

/**
 * Puts the bars of one car on as few lines as possible. Normally that is one: a car
 * can't be booked twice. Only a car that is late overlaps with its next booking.
 */
export function lanes<T extends Time>(bars: T[]): T[][] {
  const lines: T[][] = [];
  for (const bar of bars.toSorted((a, b) => a.from - b.from)) {
    const free = lines.find((line) => line.at(-1)!.until <= bar.from);
    if (free) free.push(bar);
    else lines.push([bar]);
  }
  return lines;
}

/** Where a bar goes within a period, in percent. It never sticks out. */
export function place(bar: Time, period: Time) {
  const whole = period.until - period.from;
  const from = Math.max(bar.from, period.from);
  const until = Math.min(bar.until, period.until);
  return { left: `${((from - period.from) / whole) * 100}%`, width: `${((until - from) / whole) * 100}%` };
}
