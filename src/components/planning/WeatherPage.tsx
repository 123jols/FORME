"use client";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, useState } from "react";
import { Choice } from "@/components/ui/Choice";
import { Dialog } from "@/components/ui/Dialog";
import { Page } from "@/components/ui/Page";
import type { Occasion } from "@/contracts";
import { OCCASIONS } from "@/data/studio";
import { advise } from "@/lib/dressing";
import { itemColor } from "@/lib/outfit";
import { fromGarment } from "@/lib/pieces";
import { choices, completeLook } from "@/lib/smart";
import { conditionsFor, type Plans } from "@/lib/weather";
import { useGarments, useLibrary, usePrefs, useStudio } from "@/state";
import { CityPicker } from "./CityPicker";
import { useWeather } from "./use-weather";

const PLACES = [{ id: "indoor", name: "Mostly indoors" }, { id: "aircon", name: "Air conditioning" }, { id: "night", name: "Evening" }] as const;
type Place = (typeof PLACES)[number]["id"];
const deg = (n: number) => `${Math.round(n)}°`;

export function WeatherPage() {
  const setPrefs = usePrefs((s) => s.setPrefs), on = usePrefs((s) => s.weather && !!s.city);
  return (
    <Page title="Weather" back="/profile" actions={on && <button type="button" className="btn" onClick={() => setPrefs({ weather: false })}>Turn weather off</button>}>
      {on ? <Today /> : <div className="grid gap-8"><p className="max-w-md text-lead text-ink-soft">Choose a place and FORME checks each outfit against the heat, the rain and the air conditioning.</p><CityPicker /></div>}
    </Page>
  );
}

function Today() {
  const router = useRouter();
  const { data, error, loading, retry } = useWeather();
  const { outfit, applyItems } = useStudio(), closet = useLibrary((s) => s.closet);
  const { byId, garments } = useGarments();
  const [plans, setPlans] = useState<Place[]>([]);
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [walk, setWalk] = useState(0);
  const [moving, setMoving] = useState(false);
  useLayoutEffect(() => () => setMoving(false), []);
  const conditions = useMemo(() => {
    const p: Plans = { indoor: plans.includes("indoor"), aircon: plans.includes("aircon"), ...(plans.includes("night") ? { night: true } : {}), ...(occasion ? { occasion } : {}), walkingKm: walk };
    return data && conditionsFor(data, p);
  }, [data, plans, occasion, walk]);
  const pieces = outfit.items.flatMap((i) => { const g = byId[i.garmentId]; return g ? [{ ...fromGarment(g), hex: itemColor(i, g).hex }] : []; });
  const anchor = outfit.items.find((i) => byId[i.garmentId]?.slot === "bottom" && byId[i.garmentId]?.glb) ?? outfit.items.find((i) => byId[i.garmentId]?.glb);
  const ideas = conditions && anchor ? completeLook(outfit.items, anchor, choices(garments, closet), byId, { conditions, count: 3 }) : [];
  const advice = conditions ? advise(pieces, conditions) : [];

  if (error) return <div role="alert"><p className="text-ink-soft">{error}</p><button type="button" className="btn underline" onClick={retry}>Try again</button></div>;
  if (loading || !data) return <p role="status" className="text-ink-soft">Reading the forecast</p>;
  return (
    <div className="grid gap-14 md:grid-cols-[1fr_minmax(300px,380px)] md:gap-20">
      <section className="min-w-0">
        <div className="flex flex-wrap items-end gap-x-6">
          <p className="measure text-dial">{deg(data.now.temperature)}</p>
          <p className="pb-2 text-ink-soft">{data.now.summary}, feels like {deg(data.now.feels)}<br />{Math.round(data.now.humidity)}% humidity, {Math.round(data.now.rain)}% chance of rain</p>
        </div>
        <button type="button" className="btn" onClick={() => setMoving(true)}>{data.city.name}</button>
        <ol className="mt-8 flex gap-8 overflow-x-auto pb-2">
          {data.days.slice(0, 7).map((d, i) => (
            <li key={d.date} className="grid shrink-0 gap-1 text-small"><span className="text-muted">{i ? new Date(`${d.date}T12:00:00`).toLocaleDateString("en", { weekday: "long" }) : "Today"}</span><span>{deg(d.high)} <span className="text-muted">{deg(d.low)}</span></span><span className="text-muted">{Math.round(d.rain)}% rain</span></li>
          ))}
        </ol>
        <h2 className="pt-14 font-display text-title">{outfit.name} today</h2>
        {advice.length ? <ul className="grid max-w-lg gap-3 pt-4 text-ink-soft">{advice.map((a) => <li key={a.text}>{a.text}</li>)}</ul> : <p className="pt-4 text-ink-soft">It suits the day as it is.</p>}
        {ideas.length > 0 && <><h2 className="pt-14 font-display text-title">Made for this weather</h2>
          <ul>{ideas.map((v) => <li key={v.why} className="flex min-h-16 items-center justify-between gap-6 rule-b"><span>{v.why}</span><button type="button" className="btn" onClick={() => { applyItems(v.items); router.push("/studio"); }}>Try on</button></li>)}</ul></>}
      </section>
      <section aria-label="Your day" className="grid content-start gap-6">
        <Choice label="Where" multiple options={PLACES} value={plans} onChange={setPlans} />
        <Choice label="Occasion" options={OCCASIONS} value={occasion} onChange={(o) => setOccasion(o === occasion ? null : o)} />
        <label className="grid text-small text-ink-soft">Walking, {walk} km<input type="range" min={0} max={15} step={1} value={walk} onChange={(e) => setWalk(Number(e.target.value))} className="h-11 w-full accent-[var(--ink)]" /></label>
      </section>
      <Dialog open={moving} onClose={() => setMoving(false)} title="Place"><CityPicker onDone={() => setMoving(false)} /></Dialog>
    </div>
  );
}
