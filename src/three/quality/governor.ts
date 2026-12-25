import { LEVELS, LOWEST, MODES, type QualityMode, type QualitySettings } from "./levels";

/** Numbers of the switching rules, milliseconds of movement unless they say otherwise. */
export const RULES = {
  /** Trouble this long means one step down. */ down: 1000,
  /** Calm this long means one step up. */ up: 10_000,
  /** Real time between two steps up. */ pause: 30_000,
  /** Trouble this soon after a step up means the step failed; it is not tried again in this session. */ trial: 5000,
  /** A longer gap is a pause, not a slow frame. */ gap: 250,
  /** Share of the time spent in late frames that counts as trouble, and that still counts as calm. */ bad: 0.35, good: 0.05,
} as const;

export interface GovernorOptions { mode?: QualityMode; /** For Auto, from firstLevel(). */ start?: number; /** 30 frames a second. */ batterySaver?: boolean; onChange?(level: number, why: Why): void }
export type Why = "slow" | "calm" | "failed" | "capped" | "lost" | "mode";
export interface Governor {
  readonly level: number;
  readonly settings: QualitySettings;
  /** Frame length to aim for, ms. Longer than 16.7 with Battery Saver, or when the system itself holds the screen back. */ readonly target: number;
  /** Once per drawn frame. dt: ms since the frame before. moving: something moved in that frame too. now: any steady clock, ms. */
  frame(dt: number, moving: boolean, now: number): void;
  /** Known one-time work, such as a garment being fitted, says nothing about the level. */ excuse(): void;
  /** The browser took the graphics context: this device cannot hold what we asked for. */ lost(): void;
  setMode(mode: QualityMode, start?: number): void;
  setBatterySaver(on: boolean): void;
}

const SIXTY = 1000 / 60, THIRTY = 1000 / 30;
const median = (v: readonly number[]) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0;

/** Decides how much the picture may cost, only from how long frames really took. No clock, timer or WebGL of its own, so every rule can be tested. */
export function createGovernor(o: GovernorOptions = {}): Governor {
  let mode = o.mode ?? "auto", level = 0, best = 0, saver = o.batterySaver ?? false;
  /** What the system allows at most, learned. */ let screen = SIXTY;
  let frames: number[] = [], length = 0, late = 0, calm = 0, wasMoving = false;
  let lastUp = -Infinity, trialLeft = 0;
  /** Steps down that changed nothing: the level before the first of them and the frame length then. */ let useless: { from: number; ms: number; steps: number } | null = null;
  const target = () => (saver ? Math.max(THIRTY, screen) : screen);
  const forget = () => { frames = []; length = 0; late = 0; };
  const go = (to: number, why: Why) => {
    const next = Math.min(LOWEST, Math.max(best, to));
    forget(); calm = 0;
    if (next === level) return;
    level = next; o.onChange?.(level, why);
  };
  const enter = (m: QualityMode, start?: number) => {
    mode = m; best = MODES[m].best; trialLeft = 0; useless = null;
    level = Math.min(LOWEST, Math.max(best, m === "auto" ? start ?? MODES.auto.start : MODES[m].start));
    forget(); calm = 0;
  };
  enter(mode, o.start);

  /** A phone that saves battery gives 30 even frames a second whatever is drawn. Three steps down that change nothing prove it. */
  const held = (ms: number): boolean => {
    const even = frames.filter((f) => Math.abs(f - ms) < ms * 0.15).length > frames.length * 0.85;
    if (!even || Math.abs(ms - THIRTY) > 4) { useless = null; return false; }
    if (!useless || Math.abs(useless.ms - ms) > ms * 0.08) { useless = { from: level, ms, steps: 0 }; return false; }
    return ++useless.steps >= 3;
  };

  return {
    get level() { return level; },
    get settings() { return LEVELS[level]; },
    get target() { return target(); },
    frame(dt, moving, now) {
      const counts = moving && wasMoving && dt > 0 && dt <= RULES.gap;
      wasMoving = moving;
      if (!counts) { if (!moving || dt > RULES.gap) forget(); return; }
      frames.push(dt); length += dt;
      if (dt > target() * 1.25) late += dt;
      if (trialLeft > 0) trialLeft -= dt;
      if (length < RULES.down) return;
      const share = late / length, ms = median(frames);
      if (share > RULES.bad) {
        if (trialLeft > 0) { trialLeft = 0; best = Math.max(best, level + 1); go(level + 1, "failed"); return; }
        if (held(ms) && useless) { screen = useless.ms; const back = useless.from; useless = null; go(back, "capped"); return; }
        go(level + 1, "slow");
        return;
      }
      useless = null;
      // Faster than what was learned: the system lets go of the screen again.
      if (screen > SIXTY && ms < screen * 0.75) screen = SIXTY;
      calm = share <= RULES.good ? calm + length : 0;
      forget();
      if (calm >= RULES.up && level > best && now - lastUp >= RULES.pause) { lastUp = now; go(level - 1, "calm"); trialLeft = RULES.trial; }
    },
    excuse: forget,
    lost() { best = Math.min(LOWEST, Math.max(best, level + 2)); trialLeft = 0; go(level + 2, "lost"); },
    setMode(m, start) { if (m === mode && start === undefined) return; const was = level; enter(m, start); if (level !== was) o.onChange?.(level, "mode"); },
    setBatterySaver(on) { saver = on; forget(); calm = 0; },
  };
}
