"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { parseRequest } from "@/ai/stylist/parse";
import { useWeather } from "@/components/planning/use-weather";
import { toast } from "@/components/shell/toast";
import { PieceImage } from "@/components/ui/PieceImage";
import { Pick } from "@/components/ui/Pick";
import type { Occasion } from "@/contracts";
import { OCCASIONS } from "@/data/studio";
import { searchCloset } from "@/lib/closet-search";
import { wearToday } from "@/lib/today";
import { conditionsFor } from "@/lib/weather";
import { useGarments, useLibrary, useStudio } from "@/state";

const ANY: { id: Occasion | "any"; name: string }[] = [{ id: "any", name: "Any" }, ...OCCASIONS];
/** Up to three outfits from clean, owned clothes, by fixed rules on this device. Never anything the person does not own. */
export function Today({ onDone }: { onDone(): void }) {
  const { closet, looks, wears, preferences } = useLibrary();
  const { byId } = useGarments();
  const current = useStudio((s) => s.outfit.items);
  const weather = useWeather();
  const [words, setWords] = useState(""), [asked, setAsked] = useState(""), [occasion, setOccasion] = useState<Occasion | "any">("any");
  const answer = useMemo(() => {
    const request = asked ? parseRequest(asked) : null, wanted = occasion === "any" ? request?.occasion : occasion;
    // "Style my black shirt": the pieces that the sentence names have to be in every outfit.
    const named = request?.anchor ? searchCloset(`${request.anchor.color ?? ""} ${request.anchor.label}`, { closet, looks, wears }).items.slice(0, 1).map((c) => c.id) : [];
    const conditions = weather.data ? conditionsFor(weather.data, wanted ? { occasion: wanted } : {}) : request?.climate?.conditions ?? null;
    return wearToday(closet, byId, { conditions, preferences, wears, current, ...(wanted ? { occasion: wanted } : {}), ...(named.length ? { anchorIds: named } : {}) });
  }, [asked, occasion, closet, looks, wears, preferences, byId, current, weather.data]);
  return (
    <div className="grid gap-7">
      <form className="flex items-end gap-4" onSubmit={(e) => { e.preventDefault(); setAsked(words.trim()); }}>
        <label className="grid flex-1 text-small text-ink-soft">What is the day like?<input data-testid="today-words" className="field" maxLength={300} placeholder="Class in the morning, dinner later" value={words} onChange={(e) => setWords(e.target.value)} /></label>
        <button type="submit" className="btn">Ask</button>
      </form>
      <div className="flex flex-wrap items-center gap-x-6">
        <Pick<Occasion | "any"> label="Occasion" options={ANY} value={occasion} onChange={(o) => setOccasion(o)} />
        <span className="text-small text-muted">{weather.data ? `${weather.data.city.name}, feels like ${Math.round(conditionsFor(weather.data)?.feels ?? 0)} degrees` : weather.error ?? (weather.loading ? "Reading the weather" : <Link href="/weather" className="underline underline-offset-4">Turn on weather</Link>)}</span>
      </div>
      {answer.looks.map((l, i) => (
        <section key={l.id} data-testid={`today-look-${i + 1}`} data-items={l.itemIds.join(",")} className="grid gap-2 rule-t pt-4">
          <div className="flex items-baseline justify-between gap-4"><h3 className="font-display text-title">{l.name}</h3>
            <button type="button" data-testid={`today-apply-${i + 1}`} className="btn" onClick={() => { useStudio.getState().applyItems(l.items); onDone(); toast(`${l.name} is on the mannequin. Undo brings the last outfit back.`); }}>Put it on</button></div>
          <div className="flex h-36 items-stretch gap-2">{l.itemIds.map((id) => { const c = closet.find((x) => x.id === id); return c && <PieceImage key={id} item={c} className="h-full min-w-0 flex-1" />; })}</div>
          <p className="text-small text-ink-soft">{l.why}</p>
        </section>
      ))}
      {answer.notes.map((n) => <p key={n} className="text-small text-ink-soft">{n}</p>)}
    </div>
  );
}
