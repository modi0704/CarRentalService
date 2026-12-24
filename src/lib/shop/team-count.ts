const people = (count: number) => `${count} ${count === 1 ? "person" : "people"}`;

/**
 * Counts waiting invites too, the same way the plan's limit does in the database.
 * Leave out `waiting` for people who can't see invites: they only get the number of people.
 */
export function teamCount(joined: number, max: number | null, waiting?: number) {
  if (max === null || waiting === undefined) return people(joined);
  return `${joined + waiting} of ${max} ${max === 1 ? "place" : "places"} used`;
}
