"use client";
import { useEffect, useState } from "react";
import { CITIES, locate, searchCities } from "@/lib/weather";
import { usePrefs } from "@/state";
import type { City } from "@/state/prefs";

/** Typing searches, the location button asks the browser, and nothing is sent before one of them is used. */
export function CityPicker({ onDone }: { onDone?(): void }) {
  const setPrefs = usePrefs((s) => s.setPrefs);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; list: City[] } | null>(null);
  const [note, setNote] = useState("");
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    const abort = new AbortController();
    const t = setTimeout(() => {
      searchCities(q, abort.signal).then((list) => { setFound({ query: q, list }); setNote(list.length ? "" : "No place with that name."); }, () => { if (!abort.signal.aborted) setNote("The search did not answer. Pick a city below."); });
    }, 350);
    return () => { clearTimeout(t); abort.abort(); };
  }, [q]);
  const choose = (city: City) => { setPrefs({ city, weather: true }); onDone?.(); };
  const list = q.length > 1 && found?.query === q && found.list.length ? found.list : CITIES;
  return (
    <div className="grid max-w-md gap-4">
      <label className="text-small text-ink-soft">City<input className="field" type="search" autoComplete="off" value={query} onChange={(e) => { setQuery(e.target.value); setNote(""); }} /></label>
      <button type="button" className="btn justify-self-start" onClick={() => { setNote("Asking the browser for your location"); locate().then(choose, (e: unknown) => setNote(e instanceof Error ? e.message : "The location is not available.")); }}>Use my location</button>
      <p role="status" className="min-h-5 text-small text-ink-soft">{note}</p>
      <ul className="flex flex-wrap gap-x-5">{list.map((c) => <li key={`${c.name}${c.latitude}${c.longitude}`}><button type="button" className="btn" onClick={() => choose(c)}>{c.name}{c.country && c.country !== "Philippines" ? `, ${c.country}` : ""}</button></li>)}</ul>
      <p className="text-small text-muted">The place goes to Open-Meteo to read the forecast, and to nobody else. You can turn it off at any time.</p>
    </div>
  );
}
