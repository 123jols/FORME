import type { PosterFamily, PosterFormatId, PosterStyleId } from "./types";

export const FORMATS: Record<PosterFormatId, { name: string; width: number; height: number; /** in design units */ units: number }> = {
  story: { name: "Story", width: 1080, height: 1920, units: 1920 },
  portrait: { name: "Portrait", width: 1080, height: 1350, units: 1350 },
  square: { name: "Square", width: 1080, height: 1080, units: 1080 },
  story4k: { name: "Story, 4K", width: 2160, height: 3840, units: 1920 },
};
export const DESIGN_WIDTH = 1080;

export interface PosterStyle {
  id: PosterStyleId; name: string;
  ground: string; ink: string; soft: string; line: string;
  /** both: garments either side of the figure. right/left: one column. cells: a ruled or open grid keyed by number. */
  compose: "both" | "left" | "right" | "cells";
  /** Figure centre, 0..1 of the width. */ cx: number;
  figures: 1 | 2;
  /** Space kept free for titles above and below. */ top: number; bottom: number; left: number;
  title: "corner" | "vertical" | "centred" | "archive" | "footer" | "masthead" | "caption" | "sheet";
  label: { family: PosterFamily; size: number; caps: boolean; italic?: boolean; align: "outer" | "center"; mode: "auto" | "beside" };
  corner: "square" | "chamfer" | "direct"; lineWidth: number; dot: boolean;
  /** Even slots, or positions that lean toward the body part. */ rhythm: "even" | "loose";
  ground2: "plain" | "studio" | "grid"; mono: boolean; ruled: boolean;
}

export const STYLES: Record<PosterStyleId, PosterStyle> = {
  catalog: {
    id: "catalog", name: "Minimal catalog", ground: "#ffffff", ink: "#151515", soft: "#6b6862", line: "#151515",
    compose: "right", cx: 0.29, figures: 1, top: 130, bottom: 56, left: 56, title: "corner",
    label: { family: "sans", size: 19, caps: false, align: "outer", mode: "auto" },
    corner: "square", lineWidth: 1, dot: false, rhythm: "even", ground2: "plain", mono: false, ruled: false,
  },
  japanese: {
    id: "japanese", name: "Japanese editorial", ground: "#efede7", ink: "#1b1916", soft: "#6a6459", line: "#704a38",
    compose: "left", cx: 0.735, figures: 1, top: 64, bottom: 64, left: 184, title: "vertical",
    label: { family: "sans", size: 18, caps: false, align: "outer", mode: "auto" },
    corner: "square", lineWidth: 1, dot: false, rhythm: "loose", ground2: "plain", mono: false, ruled: false,
  },
  beige: {
    id: "beige", name: "Soft beige studio", ground: "#dcd4c7", ink: "#1c1814", soft: "#554b40", line: "#1c1814",
    compose: "both", cx: 0.5, figures: 1, top: 140, bottom: 84, left: 48, title: "centred",
    label: { family: "sans", size: 19, caps: true, align: "center", mode: "auto" },
    corner: "square", lineWidth: 1.5, dot: false, rhythm: "loose", ground2: "studio", mono: false, ruled: false,
  },
  archive: {
    id: "archive", name: "Dark archive", ground: "#0e0e0f", ink: "#efece5", soft: "#9d9a92", line: "#55534e",
    compose: "cells", cx: 0.26, figures: 1, top: 176, bottom: 64, left: 56, title: "archive",
    label: { family: "mono", size: 17, caps: false, align: "outer", mode: "auto" },
    corner: "direct", lineWidth: 1, dot: false, rhythm: "even", ground2: "plain", mono: false, ruled: true,
  },
  blueprint: {
    id: "blueprint", name: "Streetwear blueprint", ground: "#d3d5d0", ink: "#1d2420", soft: "#4c544e", line: "#1d2420",
    compose: "both", cx: 0.5, figures: 1, top: 84, bottom: 190, left: 60, title: "footer",
    label: { family: "mono", size: 16, caps: false, align: "outer", mode: "auto" },
    corner: "chamfer", lineWidth: 1.25, dot: true, rhythm: "even", ground2: "grid", mono: false, ruled: false,
  },
  magazine: {
    id: "magazine", name: "Monochrome magazine", ground: "#f4f4f2", ink: "#111111", soft: "#5d5d5b", line: "#111111",
    compose: "both", cx: 0.5, figures: 1, top: 214, bottom: 72, left: 52, title: "masthead",
    label: { family: "display", size: 28, caps: false, italic: true, align: "outer", mode: "auto" },
    corner: "direct", lineWidth: 1, dot: false, rhythm: "loose", ground2: "plain", mono: true, ruled: false,
  },
  frontback: {
    id: "frontback", name: "Front and back", ground: "#f3f2ef", ink: "#151515", soft: "#66635c", line: "#8b877e",
    compose: "cells", cx: 0.5, figures: 2, top: 128, bottom: 56, left: 56, title: "caption",
    label: { family: "sans", size: 17, caps: false, align: "outer", mode: "auto" },
    corner: "direct", lineWidth: 1, dot: false, rhythm: "even", ground2: "plain", mono: false, ruled: false,
  },
  sheet: {
    id: "sheet", name: "Clean product sheet", ground: "#fbfaf7", ink: "#151515", soft: "#6b6862", line: "#b3aea3",
    compose: "right", cx: 0.24, figures: 1, top: 210, bottom: 84, left: 56, title: "sheet",
    label: { family: "sans", size: 20, caps: false, align: "outer", mode: "beside" },
    corner: "square", lineWidth: 1, dot: true, rhythm: "even", ground2: "plain", mono: false, ruled: true,
  },
};
export const STYLE_LIST = Object.values(STYLES);
