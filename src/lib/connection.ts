/**
 * The internet address a visit comes from, out of the "x-forwarded-for" header.
 * Online our host writes this header itself, so a visitor can't make one up.
 */
export function addressIn(header: string | null) {
  const address = header?.split(",")[0].trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, "");
  return address && /^[0-9a-f.:]{3,45}$/.test(address) ? address : null;
}

/**
 * What counts as one connection. A phone or home gets a whole range of the new, long
 * addresses and can switch inside it, so only the first half of those counts.
 */
export function connectionOf(address: string) {
  if (!address.includes(":")) return address;
  const [start, end] = address.split("::").map((part) => (part ? part.split(":") : []));
  const all = end ? [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end] : start;
  return all.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":");
}
