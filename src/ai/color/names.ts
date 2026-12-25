import { deltaE, hexToLab, type Lab } from "./lab";

/** Wardrobe colour names. Several anchors per name, because cloth is rarely lit evenly. */
const ANCHORS: Record<string, string[]> = {
  white: ["#ffffff", "#f1f1f0", "#e4e5e7"],
  cream: ["#f3ead6", "#e9dfc8"],
  "light grey": ["#cfcfce", "#bdbec0"],
  grey: ["#9a9b9c", "#808183"],
  charcoal: ["#58595b", "#434447", "#36373a"],
  black: ["#26262a", "#1b1b1d", "#0a0a0a"],
  beige: ["#d8c7ab", "#cdb897"],
  camel: ["#b98d5b", "#c19a6b"],
  tan: ["#a78058"],
  brown: ["#7a5238", "#6b4a35"],
  "dark brown": ["#463429", "#3a2a21", "#4f3a2d"],
  olive: ["#6b6a42", "#555636"],
  sage: ["#a3ad93"],
  green: ["#3f7d4e", "#2f9e55"],
  "dark green": ["#23402f"],
  "light blue": ["#a4b1ba", "#a9c3d9", "#8fabc0", "#c3d5e2"],
  blue: ["#3f6ea8", "#2c62c9", "#5b7f9f"],
  "dark blue": ["#33475f", "#2b3f66"],
  navy: ["#1d2740", "#222b3f"],
  teal: ["#2f7f80"],
  purple: ["#6f4a94", "#8f6bb3"],
  lilac: ["#c4b2d8"],
  burgundy: ["#5f1f2b", "#702a35"],
  red: ["#c0272d", "#a82a2a"],
  pink: ["#e8a9b8", "#f0c9cf"],
  orange: ["#d9742b"],
  rust: ["#9c4a2a"],
  yellow: ["#e6c33a", "#f0dd7a"],
};

const TABLE: { name: string; lab: Lab }[] = Object.entries(ANCHORS)
  .flatMap(([name, list]) => list.map((hex) => ({ name, lab: hexToLab(hex) })));

export const COLOR_NAMES = Object.keys(ANCHORS);
/** A representative hex for a named colour, for text descriptions. */
export const hexForName = (name: string): string | undefined => (Object.hasOwn(ANCHORS, name) ? ANCHORS[name][0] : undefined);

export function nameLab(lab: Lab): string {
  let best = TABLE[0], bestD = Infinity;
  for (const row of TABLE) {
    const d = deltaE(lab, row.lab);
    if (d < bestD) { best = row; bestD = d; }
  }
  return best.name;
}
export const nameHex = (hex: string) => nameLab(hexToLab(hex));

export type ColorGroup = "neutral" | "earth" | "blue" | "green" | "warm" | "violet";
const GROUP: Record<string, ColorGroup> = {
  white: "neutral", cream: "neutral", "light grey": "neutral", grey: "neutral", charcoal: "neutral", black: "neutral",
  beige: "earth", camel: "earth", tan: "earth", brown: "earth", "dark brown": "earth", rust: "earth", olive: "earth",
  sage: "green", green: "green", "dark green": "green", teal: "green",
  "light blue": "blue", blue: "blue", "dark blue": "blue", navy: "blue",
  purple: "violet", lilac: "violet", burgundy: "warm", red: "warm", pink: "warm", orange: "warm", yellow: "warm",
};
export const colorGroup = (name: string): ColorGroup => GROUP[name] ?? "neutral";
