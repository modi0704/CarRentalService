const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** True when every typed word is somewhere in the text. Spaces and dashes don't matter. */
export function matches(text: string, typed: string) {
  const inside = squash(text);
  return typed.split(/\s+/).every((word) => inside.includes(squash(word)));
}
