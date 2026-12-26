import { expect, it, vi } from "vitest";
import { chooserLine, enterLine, getStartedBackMs, getStartedLine, openingLine, revealLine, stepLine } from "./sequences";
import { createPlayer, sample, type Timeline, type Values } from "./timeline";

function rig(reduced = false) {
  let now = 0, asked = 0, pending: ((t: number) => void) | null = null;
  const seen: Values[] = [];
  const player = createPlayer((v) => { seen.push({ ...v }); }, { reduced: () => reduced, clock: { now: () => now, request: (f) => { pending = f; return ++asked; }, cancel: () => { pending = null; } } });
  const run = (ms: number) => { for (const end = now + ms; now < end;) { now += 10; const f = pending; pending = null; f?.(now); } };
  return { player, run, seen, last: () => seen[seen.length - 1], get asked() { return asked; } };
}
const all: [string, Timeline, number, number][] = [["opening", openingLine, 800, 1400], ["get started", getStartedLine, 600, 1200], ["step", stepLine, 300, 500], ["reveal", revealLine, 2000, 3500], ["enter", enterLine, 600, 1200], ["chooser", chooserLine, 900, 1200]];

it.each(all)("%s keeps its time and every channel is finished at the end", (_, line, min, max) => {
  expect(line.ms).toBeGreaterThanOrEqual(min); expect(line.ms).toBeLessThanOrEqual(max);
  for (const name in line.tracks) {
    let at = 0; for (const s of line.tracks[name].parts) { expect(s.at).toBeGreaterThanOrEqual(at); at = s.at + s.ms; }
    expect(at).toBeLessThanOrEqual(line.ms);
    expect(sample(line, line.ms)[name]).toBe(line.tracks[name].parts.at(-1)!.to); expect(sample(line, 0)[name]).toBe(line.tracks[name].parts[0].from);
  }
});
it("dresses in order and ends at the front", () => {
  for (let t = 0; t < revealLine.ms; t += 20) { const v = sample(revealLine, t); expect(v.light >= v.top && v.top >= v.bottom && v.bottom >= v.outer && v.outer >= v.shoes && v.shoes >= v.accessories).toBe(true); if (t >= 2700) expect(v.orbit).toBe(0); }
});
it("plays, finishes once and then asks for nothing", () => {
  const r = rig(), done = vi.fn(); r.player.play(getStartedLine, done); r.run(1100); expect(done).toHaveBeenCalledOnce(); expect(r.last()).toMatchObject({ leave: 1, form: 1, word: 0 });
  const n = r.asked; r.run(1000); expect(r.asked).toBe(n);
});
it("skip goes to the end at once", () => { const r = rig(), done = vi.fn(); r.player.play(revealLine, done); r.run(300); r.player.skip(); r.player.skip(); expect(r.last()).toEqual(sample(revealLine, revealLine.ms)); expect(done).toHaveBeenCalledOnce(); });
it("reverses from where it is", () => {
  const r = rig(), first = vi.fn(), back = vi.fn(); r.player.play(getStartedLine, first); r.run(500); const at = r.last(); r.player.reverse(back); r.run(10);
  expect(Math.abs(r.last().leave - at.leave)).toBeLessThan(0.05); r.run(600); expect(r.last()).toEqual(sample(getStartedLine, 0)); expect(first).not.toHaveBeenCalled(); expect(back).toHaveBeenCalledOnce();
});
it("another sequence takes over without a jump", () => {
  const r = rig(); r.player.play(openingLine); r.run(300); const at = r.last(); r.player.play(getStartedLine); expect(r.last().leave).toBeCloseTo(at.leave, 9); expect(r.last().light).toBe(at.light); expect(r.last().word).toBeCloseTo(at.word, 9);
  const from = r.seen.length; r.run(1100); for (let i = from; i < r.seen.length; i++) expect(Math.abs(r.seen[i].word - r.seen[i - 1].word)).toBeLessThan(0.2);
  expect(r.last()).toMatchObject({ leave: 1, word: 0, form: 1 });
});
it("goes back in its own time, and waits when told", () => {
  const r = rig(), back = vi.fn(); r.player.play(getStartedLine); r.run(950); r.player.reverse(back, getStartedBackMs); r.run(560); expect(back).not.toHaveBeenCalled(); r.run(60); expect(back).toHaveBeenCalledOnce();
  r.player.play(revealLine); r.run(800); r.player.hold(true); r.run(20); const at = r.last(), n = r.asked; r.run(5000); expect(r.asked).toBe(n); expect(r.last()).toEqual(at); r.player.hold(false); r.run(2300); expect(r.last().words).toBe(1);
});
it("one can start the next", () => { const r = rig(); r.player.play(revealLine, () => r.player.play(enterLine)); r.run(4400); expect(r.last().home).toBe(1); expect(r.player.playing).toBe(false); });
it("reduced motion only fades, briefly", () => {
  const r = rig(true); r.player.play(getStartedLine); r.run(240); expect(r.player.playing).toBe(false);
  expect(new Set(r.seen.map((v) => v.leave))).toEqual(new Set([0, 1])); expect(r.seen.some((v) => v.form > 0.2 && v.form < 0.8)).toBe(true);
});
