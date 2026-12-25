/** Named timings (spec section 20). The CSS side is `--dur-*` and `--ease-*` in src/styles; tokens.test.ts keeps them equal. */

/** Milliseconds. */
export const durationMs = {
  /** 100-180: press, hover, tick */ micro: 140,
  /** 180-280: toggles, tabs, garment crossfade */ control: 220,
  /** 250-380: panels, sheets, popovers */ panel: 320,
  /** 450-700: scene and lighting changes, page to page */ scene: 560,
  /** 600-1000: opening and breakdown, per phase */ editorial: 800,
} as const;
export type DurationName = keyof typeof durationMs;

/** Seconds, as the motion library expects. */
export const duration: Record<DurationName, number> = {
  micro: durationMs.micro / 1000, control: durationMs.control / 1000, panel: durationMs.panel / 1000,
  scene: durationMs.scene / 1000, editorial: durationMs.editorial / 1000,
};

export type Bezier = [number, number, number, number];
export const ease: Record<"out" | "in" | "inOut", Bezier> = {
  /** things arriving */ out: [0.22, 0.8, 0.24, 1],
  /** things leaving */ in: [0.5, 0, 0.8, 0.3],
  /** things travelling between two places */ inOut: [0.62, 0, 0.2, 1],
};

/** Critically damped or slightly over: they settle, they do not bounce. */
export const spring = {
  /** thumbs, markers */ control: { type: "spring", stiffness: 520, damping: 46, mass: 1 },
  /** sheets, panels following a finger */ panel: { type: "spring", stiffness: 340, damping: 38, mass: 1 },
} as const;

export const stagger = { controls: 0.04, garments: 0.07 } as const;
