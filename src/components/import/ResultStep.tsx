"use client";
import { useMemo, useState } from "react";
import { deltaE, hexToLab } from "@/ai/color/lab";
import { describeShift } from "@/ai/match/mirror";
import { recreate } from "@/ai/match/recreate";
import { Choice } from "@/components/ui/Choice";
import type { DetectedGarment, OutfitItem, RemixMode } from "@/contracts";
import { itemColor } from "@/lib/outfit";
import { useGarments, useLibrary, wearable } from "@/state";

const MODES = [{ id: "recreate", name: "Recreate" }, { id: "remix", name: "Remix" }, { id: "closet", name: "My closet" }] as const satisfies readonly { id: RemixMode; name: string }[];
const ABOUT: Record<RemixMode, string> = { recreate: "The closest piece for each garment.", remix: "Keep what makes the look, change the rest.", closet: "Only clothes you own and have clean." };
const swatch = (hex: string, label: string) => <span className="size-5 shrink-0 border border-line" style={{ background: hex }} title={label} />;

export function ResultStep({ detected, onApply, onBack }: { detected: DetectedGarment[]; onApply(items: OutfitItem[], mode: RemixMode): void; onBack(): void }) {
  const { garments, byId, status, reload } = useGarments();
  const closet = useLibrary((s) => s.closet);
  const [mode, setMode] = useState<RemixMode>("recreate");
  const [keep, setKeep] = useState<string[]>([]);
  const [variation, setVariation] = useState(0);
  const [swaps, setSwaps] = useState<Record<string, OutfitItem | null>>({});
  const result = useMemo(() => recreate({ mode, detected, garments, closet, keep, variation }), [mode, detected, garments, closet, keep, variation]);
  if (status === "error") return <p role="alert">The clothes could not be loaded. <button type="button" className="btn underline" onClick={() => void reload()}>Try again</button></p>;
  if (status !== "ready") return <p role="status" className="text-small text-muted">Opening the clothes</p>;

  // A swap replaces the item its match put into the outfit. null leaves the piece out.
  const items = result.items.flatMap((i) => { const m = result.matches.find((x) => x.item === i), s = m && swaps[m.detected.id]; return s === undefined ? [i] : s ? [s] : []; });
  const change = (m: RemixMode) => { setMode(m); setSwaps({}); setVariation(0); };
  const name = (i: OutfitItem) => closet.find((c) => c.id === i.closetItemId)?.name ?? byId[i.garmentId]?.name ?? i.garmentId;
  const key = (i: OutfitItem) => `${i.closetItemId ?? ""}|${i.garmentId}`;
  const total = garments.filter(wearable).length;

  return (
    <section aria-label="Your version" className="grid gap-6">
      <div><Choice hideLabel label="How to rebuild it" options={MODES} value={mode} onChange={change} /><p className="text-small text-muted">{ABOUT[mode]}</p></div>
      {result.note && <p role="status" className="text-small text-ink-soft">{result.note}</p>}
      {mode === "remix" ? (
        <>
          <Choice multiple label="Keep" options={result.matches.filter((m) => m.item).map((m) => ({ id: m.detected.id, name: m.detected.type }))} value={keep} onChange={(k) => { setKeep(k); setVariation(0); }} />
          <ul className="rule-t">{items.map((i) => { const c = itemColor(i, byId[i.garmentId]); return <li key={key(i)} className="rule-b flex min-h-12 items-center gap-3">{swatch(c.hex, c.name)}<span className="flex-1">{name(i)}</span></li>; })}</ul>
          <button type="button" className="btn justify-self-start underline" onClick={() => setVariation((v) => v + 1)}>Another idea</button>
        </>
      ) : (
        <ul className="rule-t">
          {result.matches.map((m) => {
            const d = m.detected, item = swaps[d.id] === undefined ? m.item : swaps[d.id], worn = item && itemColor(item, byId[item.garmentId]).hex, used = item && items.includes(item);
            const options = [m.item, ...m.alternatives].flatMap((i) => (i ? [i] : [])).filter((i, n, all) => all.findIndex((x) => key(x) === key(i)) === n);
            return (
              <li key={d.id} className="rule-b grid gap-1 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex">{swatch(d.hex, "In the photo")}{worn && swatch(worn, "On the mannequin")}</span>
                  <span className="flex-1">{d.color} {d.type}</span>
                  {item && <span className="text-small text-muted">{m.approximate || item !== m.item ? "Approximate" : "Close match"}</span>}
                </div>
                {options.length > 0 && (
                  <select aria-label={`Piece for the ${d.type}`} className="field" value={item ? key(item) : ""} onChange={(e) => setSwaps((s) => ({ ...s, [d.id]: options.find((o) => key(o) === e.target.value) ?? null }))}>
                    {options.map((o) => <option key={key(o)} value={key(o)}>{name(o)}</option>)}<option value="">Leave it out</option>
                  </select>
                )}
                <p className="text-small text-muted">{item === m.item || !item ? m.why : "Your choice."}{worn && used && deltaE(hexToLab(d.hex), hexToLab(worn)) > 6 ? ` ${describeShift(d.hex, worn)}` : ""}{item && !used && swaps[d.id] === undefined ? " Another piece already takes this place." : ""}</p>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-small text-muted">Built from the {total} pieces FORME can show in 3D. It is an interpretation, not a copy of the clothes in the photo.</p>
      <div className="flex flex-wrap items-center gap-6">
        <button type="button" data-testid="import-apply" className="btn btn-solid" disabled={!items.length} onClick={() => onApply(items, mode)}>Put it on</button>
        <button type="button" className="btn" onClick={onBack}>Change the pieces</button>
      </div>
    </section>
  );
}
