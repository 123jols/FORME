import type { Side, V3 } from "./solve";

/** An arm whose hand is in a trouser pocket. Points are where they would be if the pelvis stood in its rest place. */
export interface PocketArm { side: Side; wrist: V3; elbow: V3; /** Middle of the leg at the hip, first knuckle and fingertip of the middle finger. */ hand?: { leg: V3; knuckle: V3; tip: V3 } }

/** Half width of the stretch of hem that the hand gathers up, metres. */
const WIDE = 0.2;
/** The pull runs out over this distance before the middle of the body, so that the hem has no kink there. */
const MIDDLE = 0.13;
/** Cloth above the wrist that takes up the lifted length. */
const TAKE_UP = 0.24;
/** The hem rests this far above the wrist. */
const ABOVE = 0.012;
/** Forearm with a little air, metres. */
const ARM = 0.044;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** How strongly the hand gathers cloth at this place, 0..1. */
function pull(x: number, z: number, a: PocketArm, wide = WIDE): number {
  return smooth(1 - Math.hypot(x - a.wrist[0], (z - a.wrist[2]) * 0.8) / wide);
}

/**
 * A hand in the pocket lifts the hem of whatever hangs over that pocket and pushes it into folds above the wrist.
 * Changes the rest positions of all parts of one garment in place. amount: 0 arms down, 1 hand in the pocket.
 */
export function drapeOverPocket(parts: readonly Float32Array[], arms: readonly PocketArm[], amount: number): boolean {
  let changed = false;
  if (amount <= 0) return false;
  for (const a of arms) {
    const [wx, wy, wz] = a.wrist, m = a.side === "l" ? 1 : -1;
    let hem = Infinity;
    for (const p of parts) for (let i = 0; i < p.length; i += 3) if (p[i + 1] < hem && p[i] * m > 0.02 && pull(p[i], p[i + 2], a) > 0.6) hem = p[i + 1];
    const to = wy + ABOVE, top = wy + TAKE_UP;
    // Cropped pieces end above the hand anyway.
    if (hem >= to) continue;
    changed = true;
    const squeeze = (top - to) / (top - hem);
    const [ex, ey, ez] = [a.elbow[0] - wx, a.elbow[1] - wy, a.elbow[2] - wz], len = ex * ex + ey * ey + ez * ez;
    for (const p of parts) for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      if (x * m < 0 || y > top + 0.12) continue;
      const k = pull(x, z, a) * smooth((x * m) / MIDDLE) * amount;
      if (k <= 0) continue;
      let nx = x, ny = y, nz = z;
      if (y < top) {
        ny = y + (top - (top - y) * squeeze - y) * k;
        // The gathered length becomes two soft folds that run slantwise down to the wrist.
        const t = (top - y) / (top - hem), fold = Math.sin(t * Math.PI * 2.6 + (z - wz) * 14) * t * (1 - squeeze) * 0.026 * k;
        const l = Math.hypot(x, z) || 1;
        nx += (x / l) * fold; nz += (z / l) * fold;
      }
      // The forearm lies outside the cloth: press it in where the two would meet.
      const s = Math.min(1, Math.max(0, ((nx - wx) * ex + (ny - wy) * ey + (nz - wz) * ez) / len));
      const qx = wx + ex * s, qz = wz + ez * s, d = Math.hypot(nx - qx, ny - (wy + ey * s), nz - qz);
      if (d < ARM * 1.6 && s < 0.8) {
        const l = Math.hypot(qx, qz) || 1, push = (ARM * 1.6 - d) * amount * smooth((0.8 - s) / 0.3) * 0.8;
        nx -= (qx / l) * push; nz -= (qz / l) * push;
      }
      p[i] = nx; p[i + 1] = ny; p[i + 2] = nz;
    }
  }
  return changed;
}

/** Cloth lies this far outside the middle of the hand at the knuckles, and at the fingertips, metres. */
const HAND = 0.025, TIPS = 0.012;
/** Pushes the trousers out over a hand in the pocket: the hand goes in at the opening and shows as a soft bulge below it. */
export function swellOverHand(parts: readonly Float32Array[], arms: readonly PocketArm[], amount: number): boolean {
  let changed = false;
  if (amount <= 0) return false;
  for (const { hand, wrist } of arms) {
    if (!hand) continue;
    const path = [[wrist, hand.knuckle], [hand.knuckle, hand.tip]] as const;
    for (const p of parts) for (let i = 0; i < p.length; i += 3) {
      let push = 0, ux = 0, uz = 0;
      path.forEach(([a, b], k) => {
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        const s = Math.min(1, Math.max(0, ((p[i] - a[0]) * d[0] + (p[i + 1] - a[1]) * d[1] + (p[i + 2] - a[2]) * d[2]) / len));
        const qx = a[0] + d[0] * s, qz = a[2] + d[2] * s, r = Math.hypot(qx - hand.leg[0], qz - hand.leg[2]) || 1, x = (qx - hand.leg[0]) / r, z = (qz - hand.leg[2]) / r;
        const vx = p[i] - qx, vy = p[i + 1] - a[1] - d[1] * s, vz = p[i + 2] - qz, out = vx * x + vz * z;
        const over = k ? HAND + (TIPS - HAND) * s : HAND;
        if (out > over || out < -0.09) return;
        const aside = Math.hypot(vx - out * x, vy, vz - out * z), open = k ? 1 : smooth((s - 0.04) / 0.22);
        const far = (over - out) * smooth(1 - (aside - 0.034) / 0.055) * open;
        if (far > push) { push = far; ux = x; uz = z; }
      });
      if (push > 0) { p[i] += ux * push * amount; p[i + 2] += uz * push * amount; changed = true; }
    }
  }
  return changed;
}

/** Marks body vertices that come into view because the hem above them is lifted. */
export function exposedByPocket(rest: Float32Array, arms: readonly PocketArm[], out: Uint8Array): void {
  out.fill(0);
  for (const a of arms) {
    const m = a.side === "l" ? 1 : -1;
    for (let v = 0; v < out.length; v++) {
      const x = rest[v * 3], y = rest[v * 3 + 1];
      if (x * m > 0 && y > a.wrist[1] - 0.35 && y < a.wrist[1] + 0.13 && pull(x, rest[v * 3 + 2], a, WIDE * 1.5) > 0) out[v] = 1;
    }
  }
}
