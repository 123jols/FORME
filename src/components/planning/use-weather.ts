"use client";
import { useEffect, useState } from "react";
import { fetchWeather, type Weather } from "@/lib/weather";
import { usePrefs } from "@/state";

/** Only asks Open-Meteo when the person turned weather on and chose a place. */
export function useWeather() {
  const { weather: on, city } = usePrefs();
  const [state, setState] = useState<{ key: string; data: Weather | null; error: string | null }>({ key: "", data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const key = on && city ? `${city.latitude},${city.longitude},${attempt}` : "";
  useEffect(() => {
    if (!key || !city) return;
    const abort = new AbortController();
    fetchWeather(city, { signal: abort.signal, force: attempt > 0 }).then(
      (data) => { if (!abort.signal.aborted) setState({ key, data, error: null }); },
      (e: unknown) => { if (!abort.signal.aborted) setState({ key, data: null, error: e instanceof Error ? e.message : "The weather could not be loaded." }); },
    );
    return () => abort.abort();
  }, [key, city, attempt]);
  const now = state.key === key && key !== "";
  return { on: !!key, data: now ? state.data : null, error: now ? state.error : null, loading: key !== "" && !now, retry: () => setAttempt((n) => n + 1) };
}
