/** Open-Meteo client. No key. Only coordinates or the typed city name are sent, and only after the user turns weather on. */
import { z } from "zod";
import type { City } from "@/state/prefs";
import type { Conditions } from "./dressing";
import type { Occasion } from "@/contracts";

export const CITIES: City[] = [
  { name: "Cebu", country: "Philippines", latitude: 10.3157, longitude: 123.8854 },
  { name: "Manila", country: "Philippines", latitude: 14.5995, longitude: 120.9842 },
  { name: "Davao", country: "Philippines", latitude: 7.1907, longitude: 125.4553 },
];
export interface DayForecast { date: string; high: number; low: number; feels: number; humidity: number; rain: number; code: number; summary: string }
export interface Weather {
  fetchedAt: string; city: City;
  now: { temperature: number; feels: number; humidity: number; rain: number; wind: number; day: boolean; summary: string };
  /** Up to 16 days, first is today in the city's own time zone. */ days: DayForecast[];
}
const nums = z.array(z.number().nullable());
const schema = z.object({
  current: z.object({ time: z.string(), temperature_2m: z.number(), relative_humidity_2m: z.number(), apparent_temperature: z.number(), weather_code: z.number(), wind_speed_10m: z.number(), is_day: z.number() }),
  hourly: z.object({ time: z.array(z.string()), precipitation_probability: nums }),
  daily: z.object({ time: z.array(z.string()), weather_code: nums, temperature_2m_max: nums, temperature_2m_min: nums, apparent_temperature_max: nums, precipitation_probability_max: nums, relative_humidity_2m_mean: nums }),
});
/** WMO codes in plain words. */
export function describe(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  if (code <= 86) return "Snow showers";
  return "Thunderstorm";
}
export function parseWeather(raw: unknown, city: City, fetchedAt: string): Weather {
  const r = schema.parse(raw), d = r.daily, hour = r.hourly.time.indexOf(`${r.current.time.slice(0, 13)}:00`);
  const days = d.time.flatMap((date, i): DayForecast[] => {
    const high = d.temperature_2m_max[i], low = d.temperature_2m_min[i];
    if (high === null || low === null) return []; // the last days can be empty
    const code = d.weather_code[i] ?? 0;
    return [{ date, high, low, feels: d.apparent_temperature_max[i] ?? high, humidity: d.relative_humidity_2m_mean[i] ?? r.current.relative_humidity_2m, rain: d.precipitation_probability_max[i] ?? 0, code, summary: describe(code) }];
  });
  // The chance over the next three hours is what decides whether to take an umbrella.
  const soon = hour < 0 ? [] : r.hourly.precipitation_probability.slice(hour, hour + 3).flatMap((v) => (v === null ? [] : [v]));
  const c = r.current;
  return {
    fetchedAt, city, days,
    now: { temperature: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, rain: soon.length ? Math.max(...soon) : days[0]?.rain ?? 0, wind: c.wind_speed_10m, day: c.is_day === 1, summary: describe(c.weather_code) },
  };
}
async function getJson(url: URL, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(10_000);
  const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!res.ok) throw new Error(res.status === 429 ? "The weather service is busy. Try again in a minute." : "The weather service did not answer.");
  return res.json();
}
const cache = new Map<string, Weather>();
const FRESH = 20 * 60_000;
export async function fetchWeather(city: City, o: { signal?: AbortSignal; force?: boolean } = {}): Promise<Weather> {
  const key = `${city.latitude.toFixed(2)},${city.longitude.toFixed(2)}`, hit = cache.get(key);
  if (hit && !o.force && Date.now() - Date.parse(hit.fetchedAt) < FRESH) return { ...hit, city };
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  // Two decimals is about 1 km: enough for weather, too coarse to be an address.
  url.search = new URLSearchParams({
    latitude: city.latitude.toFixed(2), longitude: city.longitude.toFixed(2), timezone: "auto", forecast_days: "16", hourly: "precipitation_probability",
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,relative_humidity_2m_mean",
  }).toString();
  const w = parseWeather(await getJson(url, o.signal), city, new Date().toISOString());
  cache.set(key, w);
  return w;
}
const places = z.object({ results: z.array(z.object({ name: z.string(), country: z.string().optional(), admin1: z.string().optional(), latitude: z.number(), longitude: z.number() })).optional() });
export async function searchCities(query: string, signal?: AbortSignal): Promise<City[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name: q, count: "8", language: "en", format: "json" }).toString();
  const r = places.parse(await getJson(url, signal));
  return (r.results ?? []).map((p) => ({ name: p.name, country: [p.admin1, p.country].filter(Boolean).join(", "), latitude: p.latitude, longitude: p.longitude }));
}
/** Asks the browser. Call only from a button press. */
export function locate(): Promise<City> {
  return new Promise((ok, no) => {
    if (!("geolocation" in navigator)) return no(new Error("This browser cannot share a location. Choose a city instead."));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ name: "Current location", latitude: Math.round(p.coords.latitude * 100) / 100, longitude: Math.round(p.coords.longitude * 100) / 100 }),
      (e) => no(new Error(e.code === e.PERMISSION_DENIED ? "Location is blocked for this site. Choose a city instead." : "Your location could not be found. Choose a city instead.")),
      { maximumAge: 600_000, timeout: 10_000 },
    );
  });
}
export interface Plans { indoor?: boolean; aircon?: boolean; walkingKm?: number; occasion?: Occasion; night?: boolean }
/** Conditions now, or on a forecast day. Null when that day is beyond the forecast. */
export function conditionsFor(w: Weather, plans: Plans = {}, date?: string): Conditions | null {
  if (!date) return { feels: w.now.feels, humidity: w.now.humidity, rain: w.now.rain, night: !w.now.day, ...plans };
  const d = w.days.find((x) => x.date === date);
  return d ? { feels: plans.night ? (d.low + d.feels) / 2 : d.feels, humidity: d.humidity, rain: d.rain, ...plans } : null;
}
