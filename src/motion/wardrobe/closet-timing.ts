/** Milliseconds, section 16 of the My Wardrobe brief. Hanger, fitting and settling live in wardrobeMs and fabricSway. */
export const closetMs = {
  /** 400-650 */ open: 540,
  /** 350-550 */ close: 440,
  /** 250-400 */ lift: 330,
  /** 450-800 */ unfold: 640,
  /** 500-900, by distance */ cameraNear: 520, cameraFar: 880,
  /** into the laundry basket: over the rim, fall, crumple */ basket: 720,
  /** reduced motion: every spatial move becomes this fade */ fade: 180,
} as const;
