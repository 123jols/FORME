"use client";
import { useMemo, useState } from "react";
import { Choice } from "@/components/ui/Choice";
import { Page } from "@/components/ui/Page";
import type { Occasion } from "@/contracts";
import { OCCASIONS, SLOTS } from "@/data/studio";
import { packBag, type Trip } from "@/lib/combine";
import { fromCloset, fromGarment, type Piece } from "@/lib/pieces";
import { isOwned } from "@/lib/owned";
import { conditionsFor, fetchWeather, searchCities } from "@/lib/weather";
import { useGarments, useLibrary, wearable } from "@/state";

const CLIMATE = [{ id: "33", name: "Hot and humid" }, { id: "26", name: "Warm" }, { id: "19", name: "Mild" }, { id: "9", name: "Cold" }] as const;
const RAIN = [{ id: "15", name: "Dry" }, { id: "70", name: "Rain likely" }] as const;
const EXTRAS = [{ id: "laundry", name: "I can do laundry" }, { id: "aircon", name: "Air conditioning" }] as const;

export function Pack() { return <Page title="Pack my bag" back="/wardrobe"><Bag /></Page>; }

function Bag() {
  const all = useLibrary((s) => s.closet), closet = useMemo(() => all.filter(isOwned), [all]), { garments, byId } = useGarments();
  const [place, setPlace] = useState("");
  const [days, setDays] = useState(4);
  const [feels, setFeels] = useState<(typeof CLIMATE)[number]["id"]>("33");
  const [rain, setRain] = useState<(typeof RAIN)[number]["id"]>("15");
  const [activities, setActivities] = useState<Occasion[]>(["travel"]);
  const [extras, setExtras] = useState<(typeof EXTRAS)[number]["id"][]>([]);
  const [borrow, setBorrow] = useState(closet.length < 5);
  const [note, setNote] = useState("");
  const [packed, setPacked] = useState<string[]>([]);

  const pool = useMemo<Piece[]>(() => [...closet.map((c) => fromCloset(c, byId)), ...(borrow ? garments.filter(wearable).map((g) => fromGarment(g)) : [])].filter((p) => p.slot !== "accessory"), [closet, byId, borrow, garments]);
  const trip: Trip = { days, feels: Number(feels), rain: Number(rain), activities, aircon: extras.includes("aircon"), laundry: extras.includes("laundry") };
  const bag = packBag(pool, trip);
  async function read() {
    setNote("Reading the forecast");
    try {
      const [city] = await searchCities(place.trim());
      if (!city) { setNote("No place with that name."); return; }
      const w = await fetchWeather(city), c = conditionsFor(w);
      if (!c) return;
      const nearest = CLIMATE.reduce((a, b) => (Math.abs(Number(b.id) - c.feels) < Math.abs(Number(a.id) - c.feels) ? b : a));
      setFeels(nearest.id); setRain(w.days.slice(0, days).some((d) => d.rain >= 50) ? "70" : "15");
      setNote(`${city.name}${city.country ? `, ${city.country}` : ""}: feels like ${Math.round(c.feels)}° now. Adjust it below if you travel later.`);
    } catch { setNote("The forecast did not answer. Choose the weather yourself below."); }
  }
  return (
    <div className="grid gap-14 md:grid-cols-[minmax(300px,380px)_1fr] md:gap-20">
      <section aria-label="Trip" className="grid content-start gap-6">
        <form onSubmit={(e) => { e.preventDefault(); void read(); }}>
          <label className="text-small text-ink-soft">Destination<input className="field" value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} /></label>
          <button type="submit" className="btn" disabled={place.trim().length < 2}>Look up its weather</button>
          <p role="status" className="text-small text-ink-soft">{note}</p>
        </form>
        <label className="grid text-small text-ink-soft"><span><span className="measure text-title text-ink">{days}</span> {days === 1 ? "day" : "days"}</span><input type="range" min={1} max={21} value={days} aria-label="Days" onChange={(e) => setDays(Number(e.target.value))} className="h-11 w-full accent-[var(--ink)]" /></label>
        <Choice label="Weather" options={CLIMATE} value={feels} onChange={(v) => setFeels(v)} />
        <Choice label="Rain" options={RAIN} value={rain} onChange={(v) => setRain(v)} />
        <Choice label="Activities" multiple options={OCCASIONS} value={activities} onChange={setActivities} />
        <Choice label="Also" multiple options={EXTRAS} value={extras} onChange={setExtras} />
        <label className="flex min-h-hit items-center gap-3 text-small"><input type="checkbox" className="size-4 accent-[var(--ink)]" checked={borrow} onChange={(e) => setBorrow(e.target.checked)} />Fill gaps with FORME pieces I do not own</label>
      </section>
      <section aria-label="Bag">
        {!bag.pieces.length ? <p className="max-w-sm text-lead text-ink-soft">There is nothing to pack from yet. Add clothes to your closet, or allow FORME pieces.</p> : <>
          <p aria-live="polite" className="font-display text-title">{bag.pieces.length} {bag.pieces.length === 1 ? "piece" : "pieces"}, {bag.combinations} {bag.combinations === 1 ? "outfit" : "different outfits"}</p>
          {SLOTS.map((s) => {
            const list = bag.pieces.filter((p) => p.slot === s.id);
            return list.length > 0 && (
              <fieldset key={s.id} className="pt-8"><legend className="text-small text-muted">{s.name}</legend>
                {list.map((p) => (
                  <label key={p.id} className="flex min-h-hit items-center gap-4 rule-b">
                    <input type="checkbox" className="size-4 accent-[var(--ink)]" checked={packed.includes(p.id)} onChange={() => setPacked(packed.includes(p.id) ? packed.filter((x) => x !== p.id) : [...packed, p.id])} />
                    <span aria-hidden className="size-5 border border-line-strong/50" style={{ background: p.hex }} /><span className={packed.includes(p.id) ? "text-muted line-through" : ""}>{p.name}</span>
                    {!p.owned && <span className="ml-auto text-small text-muted">Not owned</span>}
                  </label>
                ))}
              </fieldset>
            );
          })}
          {bag.missing.length > 0 && <div className="pt-8"><h2 className="text-small text-muted">Still missing</h2><ul>{bag.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
          {bag.days.length > 0 && <div className="pt-10"><h2 className="pb-2 font-display text-title">Day by day</h2>
            <ol>{bag.days.map((d) => <li key={d.day} className="grid min-h-hit grid-cols-[24px_80px_1fr] items-center gap-4 py-2 text-small rule-b"><span className="measure text-muted">{d.day}</span><span className="text-muted">{OCCASIONS.find((o) => o.id === d.activity)?.name}</span><span>{d.pieces.map((p) => p.name).join(", ")}</span></li>)}</ol></div>}
        </>}
      </section>
    </div>
  );
}
