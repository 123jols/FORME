"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { askStylist, claudeAvailable } from "@/ai/providers/remote";
import type { Availability } from "@/ai/providers/types";
import { accept, prepare } from "@/ai/stylist/exchange";
import { ownership } from "@/ai/stylist/mine";
import { parseRequest } from "@/ai/stylist/parse";
import { suggest, type StylistResult, type Suggestion } from "@/ai/stylist/plan";
import { Icon } from "@/components/brand";
import { toast } from "@/components/shell/toast";
import { GarmentThumb } from "@/components/wardrobe/GarmentThumb";
import type { Conditions } from "@/lib/dressing";
import { formatPHP } from "@/lib/units";
import { conditionsFor, fetchWeather } from "@/lib/weather";
import { useGarments, useHydrated, useLibrary, usePrefs, useStudio } from "@/state";

const EXAMPLES = ["A clean outfit for university in Cebu", "Keep my shoes and change everything else", "Make it more oversized", "Japanese streetwear under ₱5,000", "Make this outfit suitable for hot weather"];
interface Answer { result: StylistResult; understood: string[]; by: "rules" | "claude"; prompt: string }

export function Stylist() {
  const ready = useHydrated();
  return (
    <main className="min-h-dvh px-gutter pb-32 pt-[calc(24px+var(--safe-top))] md:pt-28">
      <h1 className="pb-8 font-display text-title">Stylist</h1>
      {ready ? <Desk /> : <p role="status" className="text-small text-muted">Opening</p>}
    </main>
  );
}

function Desk() {
  const router = useRouter();
  const { garments, byId, status, reload } = useGarments();
  const { closet, wishlist, preferences } = useLibrary();
  const items = useStudio((s) => s.outfit.items), toggleLock = useStudio((s) => s.toggleLock);
  const prefs = usePrefs();
  const isMine = useMemo(() => ownership(closet), [closet]);
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [claude, setClaude] = useState<Availability | null>(null);
  const [weather, setWeather] = useState<Conditions | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);
  useEffect(() => { void claudeAvailable().then(setClaude); return () => run.current?.abort(); }, []);
  useEffect(() => {
    if (!prefs.weather || !prefs.city) return;
    const stop = new AbortController();
    fetchWeather(prefs.city, { signal: stop.signal }).then((w) => setWeather(conditionsFor(w)), () => {});
    return () => stop.abort();
  }, [prefs.weather, prefs.city]);

  function local(wish: string) {
    const parsed = parseRequest(wish), budget = parsed.budget ?? prefs.budget ?? undefined, request = { ...parsed, ...(budget !== undefined ? { budget } : {}) };
    const result = suggest({ request, current: items, garments, closet, wishlist, preferences, weather: prefs.weather ? weather : null });
    setError(null);
    setAnswer({ result, by: "rules", prompt: wish, understood: [...parsed.understood, ...(parsed.budget === undefined && prefs.budget !== null ? [`your budget of ${formatPHP(prefs.budget)}`] : [])] });
  }
  async function remote(wish: string) {
    const stop = new AbortController(), budget = parseRequest(wish).budget ?? prefs.budget;
    run.current = stop; setBusy(true); setError(null);
    try {
      const x = prepare({ text: wish, current: items, garments, closet, budget, weather: weather && prefs.weather ? `feels like ${Math.round(weather.feels)} C, ${Math.round(weather.rain)}% chance of rain` : null });
      const result = accept(await askStylist(x.payload, stop.signal), x, items, garments);
      if (result.suggestions.length) setAnswer({ result, by: "claude", prompt: wish, understood: [] });
      else setError("Claude's outfits did not hold up against your clothes, locks or budget. The suggestions below still stand.");
    } catch (e) { if (!stop.signal.aborted) setError(e instanceof Error ? e.message : "Claude could not be reached."); }
    if (run.current === stop) { run.current = null; setBusy(false); }
  }
  function wear(s: Suggestion) {
    useStudio.getState().applyItems(s.items, { name: s.name, source: { kind: "stylist", prompt: answer?.prompt ?? "" } });
    toast(`${s.name} is on the mannequin`, { action: { label: "Undo", run: () => useStudio.getState().undo() } });
    router.push("/studio");
  }
  if (status === "error") return <p role="alert">The clothes could not be loaded. <button type="button" className="btn underline" onClick={() => void reload()}>Try again</button></p>;

  const wish = text.trim();
  return (
    <div className="grid gap-12 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-20">
      <div className="grid content-start gap-8">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (wish) local(wish); }}>
          <label className="grid gap-2 text-small text-ink-soft">What do you need
            <textarea data-testid="stylist-text" className="field min-h-24 resize-y py-2 text-body" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (wish && status === "ready") local(wish); } }} />
          </label>
          <button type="submit" data-testid="stylist-submit" className="btn btn-solid justify-self-start" disabled={!wish || status !== "ready"}>Style it</button>
        </form>
        {!answer && <ul className="grid justify-items-start">{EXAMPLES.map((e) => <li key={e}><button type="button" className="btn text-left text-muted" disabled={status !== "ready"} onClick={() => { setText(e); local(e); }}>{e}</button></li>)}</ul>}
        <section aria-label="On the mannequin now" className="grid gap-1">
          <h2 className="text-small text-ink-soft">Lock what must stay</h2>
          <ul className="rule-t">
            {items.filter((i) => byId[i.garmentId]).map((i) => (
              <li key={i.garmentId} className="rule-b"><button type="button" aria-pressed={!!i.locked} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-small text-muted aria-pressed:text-ink" onClick={() => toggleLock(i.garmentId)}>
                <span>{byId[i.garmentId].name}</span><Icon name={i.locked ? "lock" : "unlock"} size={16} /><span className="sr-only">{i.locked ? "locked" : "not locked"}</span></button></li>
            ))}
          </ul>
        </section>
      </div>
      {answer && (
        <section aria-label="Outfits" aria-live="polite" className="grid content-start gap-10">
          <div className="grid gap-1 text-small text-muted">
            <p>{answer.by === "claude" ? "Put together by Claude from the clothes here." : answer.understood.length ? `Understood: ${answer.understood.join(", ")}.` : "Nothing specific was understood, so these simply go well together. Try naming a style, a place or a piece."}</p>
            {answer.by === "rules" && <p>Styled by rules on this device, not by AI.</p>}
            {answer.result.notes.map((n) => <p key={n} className="text-ink-soft">{n}</p>)}
          </div>
          {answer.result.suggestions.map((s, n) => (
            <article key={`${answer.by}${n}`} data-testid={`stylist-look-${n + 1}`} className="rule-t grid gap-5 pt-6 md:grid-cols-[minmax(0,1fr)_260px] md:gap-10">
              <ul className="flex items-end gap-5 overflow-x-auto [scrollbar-width:none]">
                {s.items.map((i) => { const g = byId[i.garmentId]; return <li key={i.garmentId} className="w-28 shrink-0 md:w-32"><GarmentThumb garment={g} item={i} className="aspect-[4/5]" /><span className="block pt-2 text-small text-muted">{closet.find((c) => c.id === i.closetItemId)?.name ?? g.name}{isMine(i) ? ", yours" : ""}</span></li>; })}
              </ul>
              <div className="grid content-start gap-3">
                <h2 className="text-lead">{s.name}</h2>
                <ul className="grid gap-1 text-small text-ink-soft">{s.why.map((w) => <li key={w}>{w}</li>)}</ul>
                <button type="button" className="btn justify-self-start underline" onClick={() => wear(s)}>Try it on</button>
              </div>
            </article>
          ))}
          {claude?.available ? (
            <div className="grid gap-2">
              <p className="max-w-md text-small text-muted">Claude can read freer wishes. This goes through this site to Anthropic, which may keep it for up to 30 days: your words, your budget{prefs.weather && weather ? ", the weather" : ""} and a list of the clothes here and in your closet, with kind, colour, fabric and fit. No photos, closet notes or measurements.</p>
              {busy ? <p role="status" className="flex items-center gap-6">Claude is working on it<button type="button" className="btn" onClick={() => run.current?.abort()}>Cancel</button></p>
                : <button type="button" className="btn justify-self-start underline" disabled={!wish} onClick={() => void remote(wish)}>Ask Claude</button>}
            </div>
          ) : null}
          {error && <p role="alert" className="text-small text-danger">{error}</p>}
        </section>
      )}
    </div>
  );
}
