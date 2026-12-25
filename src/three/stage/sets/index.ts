import type { Group } from "three";
import type { AppearanceId, SceneId } from "@/contracts";
import type { RigSpec } from "../rig";
import type { Paper } from "../seamless";

/** Surroundings: light, ground colour, and a built set when there is one. */
export interface Surroundings {
  rig: RigSpec;
  /** Seamless paper, from the front of the floor to the top of the wall. */ paper: Paper; /** Light on the wall behind the figure. */ pool?: string;
  /** Darkness of the shadow on the seamless floor, 0..1. */ shadow: number;
  /** Half size of the area that throws shadows, metres. */ reach?: number;
  /** Loaded only when chosen. Without it the floor is seamless. */ build?: () => Promise<() => Group>;
}

const WHITE: Paper = ["#d8d8d8", "#dededd", "#ededec", "#f8f8f8", "#fcfcfc", "#ffffff"];
const soft: RigSpec = {
  key: { color: "#ffffff", intensity: 2.0, azimuth: -45, elevation: 52 },
  sky: { color: "#ffffff", intensity: 1.75 }, env: { color: "#ffffff", intensity: 0.62 }, rim: { color: "#ffffff", intensity: 0.7 },
};

export const APPEARANCE_SET: Record<AppearanceId, Surroundings> = {
  porcelain: { rig: soft, paper: WHITE, shadow: 0.62 },
  carbon: {
    rig: { key: { ...soft.key, intensity: 1.7 }, sky: { color: "#dfe6f2", intensity: 0.85 }, env: { color: "#f2f5ff", intensity: 0.42 }, rim: { color: "#eef3ff", intensity: 1.5 } },
    paper: ["#0c0c0d", "#121213", "#111112", "#111112", "#0e0e0f", "#0c0c0d"], pool: "#1f1f21", shadow: 0.95,
  },
  gallery: {
    rig: {
      key: { color: "#fff0dd", intensity: 3.4, azimuth: -52, elevation: 38, soften: -0.6 }, sky: { color: "#fffaf4", intensity: 2.7 },
      env: { color: "#fff6ec", intensity: 0.5 }, rim: { color: "#ffe9d0", intensity: 0.25 },
    },
    paper: WHITE, shadow: 0.5, reach: 3.1, build: async () => (await import("./gallery")).gallery,
  },
};

export const SCENE_SET: Partial<Record<SceneId, Surroundings>> = {
  cyclorama: { rig: { ...soft, key: { ...soft.key, color: "#fff3e0", soften: 0.2 }, sky: { color: "#fff6ea", intensity: 2.3 } }, paper: ["#ddd4c6", "#e6dfd3", "#eee8dd", "#f5f0e7", "#f9f5ee", "#fcfaf5"], shadow: 0.55 },
  catalog: { rig: { ...soft, key: { ...soft.key, soften: 0.3, intensity: 1.95 }, sky: { color: "#ffffff", intensity: 2.6 } }, paper: ["#e2e2e1", "#e6e6e5", "#e9e9e8", "#ececeb", "#eeeeed", "#f0f0ef"], shadow: 0.42 },
  graphite: {
    rig: { key: { color: "#ffffff", intensity: 2.5, azimuth: -50, elevation: 50 }, sky: { color: "#f7f9fc", intensity: 1.15 }, env: { color: "#f4f6fa", intensity: 0.5 }, rim: { color: "#ffffff", intensity: 1.1 } },
    paper: ["#bfc1c2", "#c9cbcc", "#bcbec0", "#a9acae", "#8b8f92", "#6e7276"], shadow: 0.7,
  },
  concrete: { rig: { ...soft, key: { ...soft.key, intensity: 2.3, elevation: 54 }, sky: { color: "#f7f9fb", intensity: 1.7 } }, paper: WHITE, shadow: 0.5, reach: 2.8, build: async () => (await import("./interiors")).concrete },
  apartment: {
    rig: { key: { color: "#fff0d8", intensity: 2.1, azimuth: -62, elevation: 36, soften: 0.1 }, sky: { color: "#fff7ea", intensity: 1.75 }, env: { color: "#fff4e4", intensity: 0.55 }, rim: { color: "#fff0dc", intensity: 0.3 } },
    paper: WHITE, shadow: 0.5, reach: 2.6, build: async () => (await import("./interiors")).japanese,
  },
  loft: {
    rig: { key: { color: "#fff6ea", intensity: 2.1, azimuth: -48, elevation: 44 }, sky: { color: "#f3f5f8", intensity: 1.6 }, env: { color: "#f6f4f0", intensity: 0.5 }, rim: { color: "#f2f7ff", intensity: 1.2 } },
    paper: WHITE, shadow: 0.5, reach: 3, build: async () => (await import("./interiors")).loft,
  },
  daylight: {
    rig: { key: { color: "#fffaf0", intensity: 2.7, azimuth: -48, elevation: 36, soften: -0.5 }, sky: { color: "#f4f8ff", intensity: 1.75 }, env: { color: "#ffffff", intensity: 0.55 }, rim: { color: "#ffffff", intensity: 0.3 } },
    paper: WHITE, shadow: 0.5, reach: 3.1, build: async () => (await import("./interiors")).daylight,
  },
  brutalist: {
    rig: { key: { color: "#fff7ec", intensity: 2.9, azimuth: -55, elevation: 56, soften: -0.3 }, sky: { color: "#eef1f5", intensity: 1.25 }, env: { color: "#f3f3f2", intensity: 0.45 }, rim: { color: "#ffffff", intensity: 0.5 } },
    paper: WHITE, shadow: 0.5, reach: 4, build: async () => (await import("./interiors")).brutalist,
  },
  rooftop: {
    rig: { key: { color: "#ffd2a3", intensity: 2.9, azimuth: -58, elevation: 19, soften: -0.3 }, sky: { color: "#eef0f4", intensity: 1.55 }, env: { color: "#fff1e2", intensity: 0.5 }, rim: { color: "#ffb877", intensity: 1.4 } },
    paper: WHITE, shadow: 0.5, reach: 3.6, build: async () => (await import("./exteriors")).rooftop,
  },
  street: { rig: { ...soft, key: { color: "#fbfcff", intensity: 1.5, azimuth: -40, elevation: 58, soften: 0.4 }, sky: { color: "#eef2f8", intensity: 2 } }, paper: WHITE, shadow: 0.5, reach: 3, build: async () => (await import("./exteriors")).street },
  runway: {
    rig: { key: { color: "#ffffff", intensity: 3, azimuth: -24, elevation: 62, soften: -0.2 }, sky: { color: "#e6ecf6", intensity: 0.8 }, env: { color: "#eef2fa", intensity: 0.38 }, rim: { color: "#f2f6ff", intensity: 1.8 } },
    paper: WHITE, shadow: 0.5, reach: 2.4, build: async () => (await import("./exteriors")).runway,
  },
};
export const surroundings = (a: AppearanceId, s: SceneId | null): Surroundings => (s && SCENE_SET[s]) || APPEARANCE_SET[a];
