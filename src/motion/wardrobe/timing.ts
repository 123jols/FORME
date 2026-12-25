import type { FabricId, Sway as SwayOverride } from "@/contracts";

/** Milliseconds, spec section 13 of the wardrobe brief. */
export const wardrobeMs = {
  /** 100-150 */ press: 120,
  /** 200-300 */ focus: 250,
  /** 300-450 */ snap: 380,
  /** 400-600 */ select: 500,
  /** 500-750 */ wear: 640,
  /** 650-900 */ studio: 780,
  /** reduced motion: every spatial move becomes this crossfade */ fade: 180,
} as const;

/**
 * How a material hangs. Settle times are to within 2 percent: hanger 350-550 ms, cloth 700-1200 ms.
 * gain: radians of swing per m/s2 of rail acceleration. max: the swing never passes this, in radians.
 */
export interface Sway {
  hangerMs: number; hangerGain: number; hangerMax: number;
  clothMs: number; clothGain: number; clothMax: number;
  /** 1 = no overshoot; lower swings back once or twice. */ damping: number;
  /** Seconds the garment trails the pointer when it is carried. */ carryLag: number;
}

const sway = (
  hangerMs: number, hangerGain: number, hangerMax: number,
  clothMs: number, clothGain: number, clothMax: number, damping: number, carryLag: number,
): Sway => ({ hangerMs, hangerGain, hangerMax, clothMs, clothGain, clothMax, damping, carryLag });

export const fabricSway: Record<FabricId, Sway> = {
  leather: sway(550, 0.008, 0.07, 1150, 0.006, 0.05, 0.82, 0.075),
  suede: sway(540, 0.009, 0.075, 1100, 0.008, 0.06, 0.8, 0.07),
  denim: sway(520, 0.01, 0.08, 950, 0.008, 0.06, 0.78, 0.062),
  canvas: sway(510, 0.01, 0.08, 920, 0.008, 0.06, 0.78, 0.06),
  wool: sway(510, 0.011, 0.085, 1050, 0.012, 0.09, 0.72, 0.06),
  fleece: sway(490, 0.012, 0.09, 1000, 0.013, 0.1, 0.72, 0.055),
  knit: sway(470, 0.013, 0.1, 1080, 0.017, 0.13, 0.66, 0.052),
  twill: sway(460, 0.013, 0.1, 900, 0.013, 0.1, 0.7, 0.05),
  pinstripe: sway(460, 0.013, 0.1, 900, 0.013, 0.1, 0.7, 0.05),
  cotton: sway(420, 0.015, 0.11, 900, 0.018, 0.14, 0.62, 0.045),
  jersey: sway(410, 0.016, 0.115, 950, 0.021, 0.16, 0.6, 0.044),
  mesh: sway(410, 0.016, 0.115, 900, 0.022, 0.17, 0.58, 0.043),
  linen: sway(400, 0.016, 0.115, 880, 0.021, 0.16, 0.58, 0.042),
  /* Puffers and shells: light, they rock on the hanger but the shape itself hardly shears. */
  nylon: sway(400, 0.015, 0.1, 720, 0.005, 0.035, 0.7, 0.045),
  rubber: sway(450, 0.008, 0.05, 700, 0, 0, 0.9, 0.05),
  metal: sway(380, 0.02, 0.14, 700, 0, 0, 0.6, 0.04),
  acetate: sway(380, 0.01, 0.06, 700, 0, 0, 0.8, 0.04),
};

/**
 * The fabric's sway with a garment's own numbers on top (GarmentDef.sway).
 * stiffness: hanger frequency, 1/s. damping: decay rate, 1/s; equal to stiffness means no overshoot. lag: 0 rigid, 0.5 as the fabric, 1 twice as loose.
 */
export function swayFor(fabric: FabricId, own?: Partial<SwayOverride>): Sway {
  const base = fabricSway[fabric];
  if (!own) return base;
  const out = { ...base }, was = base.damping;
  const omega = own.stiffness ?? 3.91 / (was * (base.hangerMs / 1000));
  if (own.damping !== undefined) out.damping = Math.min(1, Math.max(0.2, own.damping / omega));
  if (own.stiffness !== undefined || own.damping !== undefined) {
    out.hangerMs = (3.91 / (out.damping * omega)) * 1000;
    out.clothMs = base.clothMs * (out.hangerMs / base.hangerMs);
  }
  if (own.lag !== undefined) { out.clothGain = base.clothGain * own.lag * 2; out.clothMax = base.clothMax * own.lag * 2; }
  return out;
}
