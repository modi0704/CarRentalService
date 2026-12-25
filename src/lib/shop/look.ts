import type { CSSProperties } from "react";

// A Premium shop picks a main color and a button color. Everything else is worked out
// here, so the words on the page are always easy to read. See RENTAKO_DESIGN.md, part 2.

// The same as in globals.css.
const white = "#ffffff";
const ink = "#161b2e";
const page = "#f5f5f3";

/** What small text needs to be readable. */
const readable = 4.5;

const parts = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
/** Moves a color toward another one. 0 is the color itself, 1 is the other one. */
const mix = (color: string, other: string, share: number) => {
  const to = parts(other);
  const mixed = parts(color).map((part, i) => Math.round(part + (to[i] - part) * share));
  return `#${mixed.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
};

const brightness = (color: string) => {
  const [r, g, b] = parts(color).map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** From 1 (the same) to 21 (black on white). */
export function contrast(one: string, two: string) {
  const [dark, light] = [brightness(one), brightness(two)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

/** Darker in small steps, until it can be read on all of these. */
function darkenFor(color: string, ...on: string[]) {
  let result = color;
  for (let share = 0; share <= 1; share += 0.02) {
    result = mix(color, "#000000", share);
    if (on.every((one) => contrast(result, one) >= readable)) break;
  }
  return result;
}

const textOn = (color: string) => (contrast(white, color) >= contrast(ink, color) ? white : ink);
/** For a few colors neither white nor dark words are easy to read. Those get a tiny bit darker. */
const under = (color: string) => (contrast(textOn(color), color) >= readable ? color : darkenFor(color, white));

function pressed(color: string) {
  const darker = mix(color, "#000000", 0.15);
  const works = contrast(darker, textOn(color)) >= readable && contrast(darker, color) >= 1.1;
  return works ? darker : mix(color, white, 0.2);
}

/** The colors of a booking page. Without own ones it keeps RentaKo's. */
export function lookOf(main: string | null, button: string | null): CSSProperties {
  const colors: Record<string, string> = {};
  if (main) {
    const brand = under(main);
    const soft = mix(main, white, 0.9);
    Object.assign(colors, {
      "--color-brand": brand,
      "--color-brand-text": textOn(brand),
      "--color-brand-soft": soft,
      "--color-brand-strong": darkenFor(main, soft, page, white),
    });
  }
  if (button ?? main) {
    const color = under((button ?? main)!);
    Object.assign(colors, {
      "--color-button": color,
      "--color-button-text": textOn(color),
      "--color-button-pressed": pressed(color),
    });
  }
  if (main || button) {
    // The button color can be the same as the brand color, so the bars don't use it.
    const brand = colors["--color-brand"] ?? rentako.main;
    Object.assign(colors, { "--color-step": textOn(brand), "--color-step-left": mix(brand, textOn(brand), 0.3) });
  }
  return colors;
}

/** Hard to see on a white page. RentaKo's own yellow is fine. */
export const isTooLight = (color: string) => contrast(color, white) < 1.25;

export const isColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

export const rentako = { main: "#12235a", button: "#ffcb2e" };
export const mainColors = {
  "#b42318": "Red",
  "#c2410c": "Orange",
  "#14603a": "Green",
  "#0f766e": "Teal",
  "#0369a1": "Sky blue",
  "#5b21b6": "Purple",
  "#be185d": "Pink",
  "#5c3a1e": "Brown",
  "#161b2e": "Black",
};
export const buttonColors = {
  "#ffcb2e": "Yellow",
  "#f97316": "Orange",
  "#dc2626": "Red",
  "#15803d": "Green",
  "#0d9488": "Teal",
  "#1d4ed8": "Blue",
  "#7c3aed": "Purple",
  "#db2777": "Pink",
  "#161b2e": "Black",
};
