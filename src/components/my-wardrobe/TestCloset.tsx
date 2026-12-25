"use client";
import { useMemo } from "react";
import { toast } from "@/components/shell/toast";
import { SLOTS } from "@/data/studio";
import { missingSamples } from "@/lib/test-closet";
import { isSample, useClosetSpace, useGarments, useLibrary } from "@/state";

/** Offers pieces to try the wardrobe with. They are marked, and can be taken out again without touching anything else. */
export function TestCloset({ onDone }: { onDone(): void }) {
  const { byId, status } = useGarments(), closet = useLibrary((s) => s.closet);
  const { items, missing } = useMemo(() => missingSamples(closet, byId), [closet, byId]), there = closet.filter(isSample).length;
  if (status !== "ready") return <p role="status" className="text-ink-soft">{status === "error" ? "The clothes could not be loaded. Reload the page to try again." : "Opening the clothes"}</p>;
  const say = (text: string, run: () => void) => toast(text, { action: { label: "Undo", run } });
  const add = () => { const r = useClosetSpace.getState().addTestCloset(); say(`${r.items.length} test ${r.items.length === 1 ? "piece is" : "pieces are"} in your wardrobe`, r.undo); onDone(); };
  const clear = () => { const r = useClosetSpace.getState().removeTestCloset(); say(`${r.count} test ${r.count === 1 ? "piece" : "pieces"} removed`, r.undo); onDone(); };
  return (
    <div data-testid="test-closet" className="grid gap-6">
      <p className="text-ink-soft">Clothes to try your rack with. They behave like your own. Each is marked as a test piece and stays out of what you spent and wore.</p>
      {there > 0 && <p className="text-small text-muted">{there} {there === 1 ? "is" : "are"} in your wardrobe now.</p>}
      {items.length > 0 && <div className="grid gap-5">{SLOTS.map((s) => {
        const list = items.filter((i) => i.slot === s.id);
        return list.length > 0 && <section key={s.id}><h3 className="text-small text-muted">{s.name}</h3>
          <ul>{list.map((i) => <li key={i.sample} className="flex min-h-11 items-center justify-between gap-4 rule-b"><span>{i.name}</span><span aria-hidden style={{ background: i.colors[0] }} className="size-5 border border-line-strong/50" /></li>)}</ul></section>;
      })}</div>}
      {missing.length > 0 && <p className="text-small text-muted">Still being made: {missing.join(", ").toLowerCase()}. Come back here to add them later.</p>}
      <div className="flex flex-wrap items-center gap-x-5">
        {items.length > 0 && <button type="button" data-testid="test-add" className="btn btn-solid" onClick={add}>Add {items.length} test {items.length === 1 ? "piece" : "pieces"}</button>}
        {there > 0 && <button type="button" data-testid="test-remove" className="btn" onClick={clear}>Remove test pieces</button>}
        <button type="button" className="btn" onClick={onDone}>Not now</button>
      </div>
    </div>
  );
}
