"use client";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { MobileTop } from "@/components/shell/Nav";
import { stageControls, useStageOverrides, type StageOverrides } from "@/components/shell/stage-view";
import { Pick } from "@/components/ui/Pick";
import { usePhone } from "@/components/ui/use-phone";
import type { Outfit, SavedLook } from "@/contracts";
import { STARTER_LOOKS } from "@/data/looks";
import { VIEWS } from "@/data/studio";
import { outfitBudget } from "@/lib/budget";
import { formatRange } from "@/lib/units";
import { findLook, useGarments, useHydrated, useLibrary, useStudio } from "@/state";
import { useWishlist } from "@/state/shop";
import { LookChooser } from "./LookChooser";
import { COMPARE_MODES, pairFor, suggest, type CompareMode } from "./variants";

const IDS = ["main", "b", "c"], LETTER = ["a", "b", "c"];
interface Side { look: Outfit | SavedLook; name: string; /** a look to open, or null for a variation of the open one */ saved: boolean }

export function Compare() {
  return useHydrated() ? <Table /> : <main aria-busy="true"><h1 className="sr-only">Compare</h1></main>;
}

function Table() {
  const router = useRouter(), phone = usePhone();
  const { outfit: now, body, lookId, source, past, load, applyItems } = useStudio();
  const { looks, closet } = useLibrary(), wishlist = useWishlist();
  const { byId, garments, status } = useGarments();
  const [mode, setMode] = useState<CompareMode>("looks");
  const [picked, setPicked] = useState<string[] | null>(null);
  // Until the person chooses, the most complete other look stands beside this one: a comparison needs two.
  const others = useMemo(() => picked ?? suggest([...looks, ...STARTER_LOOKS], now, byId), [picked, looks, now, byId]);
  const [slider, setSlider] = useState(false);
  const [split, setSplit] = useState(0.5);
  const [choosing, setChoosing] = useState(false);
  const [places, setPlaces] = useState<number[]>([]);
  useLayoutEffect(() => () => setChoosing(false), []);

  const before = findLook(looks, lookId ?? (source?.kind === "starter" ? source.id : "")) ?? past[0]?.outfit ?? null;
  const pair = useMemo(() => (mode === "looks" || status !== "ready" ? null : pairFor(mode, now, before, { byId, garments, closet })), [mode, status, now, before, byId, garments, closet]);
  const sides = useMemo<Side[]>(() => {
    if (mode === "looks") return [{ look: now, name: now.name, saved: false }, ...others.flatMap((id) => { const l = findLook(looks, id); return l ? [{ look: l, name: l.name, saved: true }] : []; })];
    const names = COMPARE_MODES.find((m) => m.id === mode)?.names ?? ["", ""];
    return pair ? pair.map((look, i) => ({ look, name: names[i], saved: false })) : [{ look: now, name: now.name, saved: false }];
  }, [mode, now, others, looks, pair]);
  const split2 = slider && sides.length === 2;

  useStageOverrides(useMemo<StageOverrides>(() => ({
    layout: split2 ? "split" : sides.length > 1 ? "side" : "single", split,
    insets: phone ? { top: 104, right: 0, bottom: 48 + 132, left: 0 } : { top: 128, right: 0, bottom: 132, left: 0 },
    figures: sides.map((s, i) => ({ id: IDS[i], items: s.look.items, pose: s.look.pose, measurements: body.measurements, finish: body.finish, ...(mode === "back" && i ? { yaw: Math.PI } : {}) })),
  }), [split2, split, sides, phone, body, mode]));

  // The words stand under the figures, wherever the camera put them.
  const count = sides.length;
  useEffect(() => {
    const read = () => setPlaces(IDS.slice(0, count).flatMap((id) => { const b = stageControls()?.screenBounds(id).mannequin; return b ? [b.x + b.width / 2] : []; }));
    const timers = [500, 1400, 3000].map((t) => setTimeout(read, t));
    addEventListener("resize", read);
    return () => { timers.forEach(clearTimeout); removeEventListener("resize", read); };
  }, [count, split2, phone]);

  const keep = (s: Side) => { if (s.saved) load(s.look); else if (s.look !== now) applyItems(s.look.items, { ignoreLocks: true }); router.push("/studio"); };
  const costs = mode === "budget" || mode === "owned";
  const left = (i: number) => (split2 ? `${i ? 75 : 25}%` : places.length === count ? `${places[i]}px` : `${((i + 0.5) / count) * 100}%`);

  return (
    <main className="pointer-events-none [&>*]:pointer-events-auto">
      <div className="fixed inset-x-0 top-0 z-chrome px-4 md:hidden"><MobileTop title="Compare" back="/studio" /></div>
      <h1 className="sr-only">Compare</h1>
      <div className="fixed inset-x-0 top-[calc(56px+var(--safe-top))] z-chrome flex items-center justify-between gap-6 px-gutter md:top-[72px] md:justify-center md:gap-10">
        <Pick label="Compare" options={COMPARE_MODES} value={mode} onChange={(m) => { setMode(m); setPlaces([]); }} />
        {count === 2 && <button type="button" className="btn" aria-pressed={slider} onClick={() => setSlider(!slider)}>Slider</button>}
        {mode === "looks" && count < 3 && <button type="button" data-testid="compare-add" className="btn" onClick={() => setChoosing(true)}>{count === 1 ? "Choose a look" : "Add a third"}</button>}
      </div>
      {split2 && <SplitLine value={split} onChange={setSplit} bottom={phone ? 180 : 132} />}
      <ul aria-label="Looks compared">
        {sides.map((s, i) => {
          const cost = costs && status === "ready" ? outfitBudget(s.look, byId, closet, wishlist, null) : null;
          return (
            <li key={i} data-testid={`compare-${LETTER[i]}`} className="fixed bottom-[calc(96px+var(--safe-bottom))] z-chrome grid max-w-[32vw] -translate-x-1/2 justify-items-center text-center md:bottom-14" style={{ left: left(i) }}>
              <span className="max-w-full truncate">{s.name}</span>
              {cost && <span className="text-small text-muted">{cost.total[1] === 0 ? "Nothing to buy" : `Estimate ${formatRange(cost.total)}`}</span>}
              {count > 1 && <span className="flex gap-4">
                <button type="button" data-testid={`compare-keep-${LETTER[i]}`} className="btn" aria-label={`Keep ${s.name}`} onClick={() => keep(s)}>Keep</button>
                {mode === "looks" && i > 0 && <button type="button" className="btn text-muted" aria-label={`Remove ${s.name}`} onClick={() => setPicked(others.filter((_, n) => n !== i - 1))}>Remove</button>}
              </span>}
            </li>
          );
        })}
      </ul>
      {mode !== "looks" && status === "ready" && !pair && <p role="status" className="fixed left-1/2 top-32 z-chrome w-72 -translate-x-1/2 text-center text-small text-ink-soft">{mode === "edited" ? "You have not changed this look yet." : mode === "owned" ? "None of these pieces is linked to your closet yet." : "There is nothing different to show with these clothes yet."}</p>}
      <div role="toolbar" aria-label="All mannequins" className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-chrome flex justify-center gap-7 md:bottom-2.5">
        <button type="button" className="btn" onClick={() => stageControls()?.rotateBy(Math.PI / 4, true)}>Rotate</button>
        {VIEWS.map((v) => <button key={v.id} type="button" className={v.id === "threequarter" ? "btn max-md:hidden" : "btn"} onClick={() => stageControls()?.setView(v.id, true)}>{v.name}</button>)}
      </div>
      <LookChooser open={choosing} title="Compare with" onClose={() => setChoosing(false)} onPick={(l) => { setPlaces([]); setPicked([...others, l.id].slice(0, 2)); }} />
    </main>
  );
}

/** One line to drag between before and after. */
function SplitLine({ value, onChange, bottom }: { value: number; onChange(v: number): void; bottom: number }) {
  const set = (v: number) => onChange(Math.min(0.95, Math.max(0.05, v)));
  return (
    <div role="slider" tabIndex={0} aria-label="Before and after" aria-valuemin={5} aria-valuemax={95} aria-valuenow={Math.round(value * 100)} className="fixed top-28 z-chrome w-11 -translate-x-1/2 cursor-ew-resize touch-none" style={{ left: `${value * 100}%`, bottom }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) set(e.clientX / innerWidth); }}
      onKeyDown={(e) => { const by = { ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key]; if (by) { e.preventDefault(); set(value + by); } }}>
      <span className="mx-auto block h-full w-px bg-ink" />
    </div>
  );
}
