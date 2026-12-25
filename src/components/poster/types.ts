import type { Box, Slot } from "@/contracts";

export type PosterStyleId =
  | "catalog" | "japanese" | "beige" | "archive" | "blueprint" | "magazine" | "frontback" | "sheet";
export type PosterFormatId = "story" | "portrait" | "square" | "story4k";
export type PosterFamily = "sans" | "display" | "mono";

/** One garment on the poster. Every field is editable. */
export interface PosterItem {
  id: string; name: string; color: string; material?: string; /** Only when the user typed or confirmed it. */ brand?: string;
  price?: { php: number; /** Shown as "about". */ estimate: boolean };
  slot: Slot; visible: boolean;
  /** Moved by the user, in design units (the poster is always 1080 wide). */ dx: number; dy: number; scale: number;
}
/** Plain JSON, safe to store. */
export interface PosterConfig {
  version: 1; style: PosterStyleId; format: PosterFormatId;
  /** e.g. "Look 001" */ number: string; title: string; note: string;
  type: { family: PosterFamily | null; scale: number };
  background: { color: string | null; transparent: boolean };
  show: { labels: boolean; colors: boolean; materials: boolean; brands: boolean; prices: boolean; lines: boolean; title: boolean; wordmark: boolean };
  items: PosterItem[];
}

export interface Point { x: number; y: number }
/** The mannequin as the layout sees it. All numbers are 0..1 of the box that tightly wraps the figure. */
export interface FigureShape {
  /** width / height of that box */ aspect: number;
  /** Left and right edge of the figure in evenly spaced rows, top to bottom. */ profile: [number, number][];
  garments: Record<string, { anchor: Point; box: Box; visible: boolean }>;
}
export interface SolveInput {
  config: PosterConfig;
  /** Front, then back. Styles with one figure use the first. */ figures: FigureShape[];
  /** width / height of each trimmed garment image */ aspects: Record<string, number>;
  measure: Measure;
}
export interface TextStyle { family: PosterFamily; size: number; weight: number; italic?: boolean; /** em */ tracking?: number }
export type Measure = (text: string, style: TextStyle) => number;

export type Tone = "ink" | "soft";
/** x is the left, centre or right of the line depending on align; y is the baseline. */
export interface TextLine { text: string; x: number; y: number; style: TextStyle; tone: Tone }
export interface TextBlock { rect: Box; align: "left" | "center" | "right"; lines: TextLine[]; /** Read upwards, around the centre of rect. */ vertical?: boolean }
export interface Connector { points: Point[]; /** Index of the point where the line enters the figure, if it does. */ enters?: number; dot: boolean }
export interface PlacedGarment {
  id: string; rect: Box; label?: TextBlock; connector?: Connector;
  /** Keyed styles: the number beside the figure. The same number opens the label. */ key?: TextBlock;
}
/** Design units: 1080 wide whatever the export size. Multiply by `scale` for pixels. */
export interface PosterLayout {
  width: number; height: number; scale: number;
  figures: Box[]; garments: PlacedGarment[]; titles: TextBlock[]; wordmark: Box | null;
  rules: { a: Point; b: Point }[];
  /** Garment ids whose line or place could not be kept clear, normally only after a manual move. */ conflicts: string[];
}
