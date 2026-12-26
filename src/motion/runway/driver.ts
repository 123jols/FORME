/** Asks for frames only while `step` says something still moves. Runs on its own, or inside a scene that renders on demand. */
export interface Clock { now(): number; request(f: (now: number) => void): number; cancel(id: number): void }
export const browserClock: Clock = { now: () => performance.now(), request: (f) => requestAnimationFrame(f), cancel: (id) => cancelAnimationFrame(id) };

export interface Driver {
  /** Something changed: one frame, and more while it moves. */ wake(): void;
  /**
   * Hands the frames to a scene: `ask` is its "render once" (R3F `invalidate`), and it calls `tick` in its frame.
   * Returns the undo.
   */
  drive(ask: () => void): () => void;
  /** Harmless when nothing moves. */ tick(now?: number): void;
  stop(): void;
}

/** After a hitch the movement carries on instead of leaping. */
const LONGEST_FRAME = 100;

export function createDriver(step: (dtMs: number) => boolean, clock: Clock = browserClock): Driver {
  let awake = false, last = 0, id: number | null = null;
  let scene: (() => void) | null = null;
  const ask = () => { if (scene) scene(); else if (id === null) id = clock.request((now) => { id = null; tick(now); }); };
  const cancel = () => { if (id !== null) clock.cancel(id); id = null; };
  function tick(now = clock.now()) {
    if (!awake) return;
    const dt = Math.min(LONGEST_FRAME, Math.max(0, now - last));
    last = Math.max(last, now);
    awake = false;
    // A wake() from inside step already keeps it going.
    if (step(dt) || awake) { awake = true; ask(); }
  }
  return {
    wake() { if (awake) return; awake = true; last = clock.now(); ask(); },
    drive(f) { cancel(); scene = f; if (awake) ask(); return () => { if (scene !== f) return; scene = null; if (awake) ask(); }; },
    tick,
    stop() { awake = false; cancel(); },
  };
}
