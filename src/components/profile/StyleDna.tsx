"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { Page } from "@/components/ui/Page";
import type { FabricId } from "@/contracts";
import { FABRICS, FITS, OCCASIONS } from "@/data/studio";
import { styleDna } from "@/lib/style-dna";
import { styleEvolution } from "@/lib/style-evolution";
import { pickLibrary, useGarments, useLibrary } from "@/state";

const FABRIC_LIST = (Object.keys(FABRICS) as FabricId[]).filter((f) => !["rubber", "metal", "acetate"].includes(f)).map((id) => ({ id, name: FABRICS[id] }));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function StyleDna() { return <Page title="Style DNA" back="/profile"><Portrait /></Page>; }

function Portrait() {
  const library = useLibrary(), { byId } = useGarments();
  const data = useMemo(() => pickLibrary(library), [library]);
  const dna = useMemo(() => styleDna(data, byId), [data, byId]), story = useMemo(() => styleEvolution(data, byId), [data, byId]);
  const [sure, setSure] = useState(false);
  const { preferences: p, setPreferences, resetStyle } = library;
  return (
    <div className="grid gap-20">
      {!dna.ready ? <p className="max-w-lg text-lead text-ink-soft">{dna.looks === 0 ? "Save, wear or like three looks and your style begins to show here." : `${dna.needed} more ${dna.needed === 1 ? "look" : "looks"} and your style begins to show here.`} Nothing is guessed before that.</p> : <>
        <section aria-label="Palette">
          <div className="-mx-gutter flex h-[38dvh]" aria-hidden>{dna.colors.slice(0, 9).map((c) => <span key={c.id} style={{ background: c.hex, flexGrow: c.share }} />)}</div>
          <p className="pt-3 text-small text-muted">{dna.colors.slice(0, 9).map((c) => c.name).join(", ")}</p>
        </section>
        <section className="grid gap-8 md:w-3/4">{dna.observations.map((o) => <p key={o} className="font-display text-title">{o}</p>)}</section>
        <section className="grid gap-10 md:grid-cols-3">
          <div><h2 className="pb-2 text-small text-muted">You reach for</h2><ul className="text-lead">{dna.types.slice(0, 6).map((t) => <li key={t.id}>{cap(t.name)}</li>)}</ul></div>
          <div><h2 className="pb-2 text-small text-muted">Cut and cloth</h2><ul className="text-lead">{[...dna.fits.slice(0, 3), ...dna.fabrics.slice(0, 3)].map((t) => <li key={t.id}>{t.name}</li>)}</ul></div>
          <div><h2 className="pb-2 text-small text-muted">Together</h2>{dna.pairs.length ? <ul className="text-lead">{dna.pairs.map((x) => <li key={x.a + x.b}>{cap(x.a)} and {x.b}</li>)}</ul> : <p className="text-ink-soft">No pairing has repeated yet.</p>}</div>
        </section>
      </>}
      {story.periods.length > 0 && (
        <section>
          <h2 className="pb-6 font-display text-title">Over time</h2>
          <ol className="-mx-gutter flex gap-12 overflow-x-auto px-gutter">
            {story.periods.map((m) => (
              <li key={m.month} className="w-40 shrink-0"><LookPicture look={m.lead} sizes="160px" className="h-52 w-40" /><div aria-hidden className="flex h-2">{m.colors.map((c) => <span key={c.id} style={{ background: c.hex, flexGrow: c.share }} />)}</div>
                <p className="pt-2 text-small">{new Date(`${m.month}-15T12:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" })}</p><p className="text-small text-muted">{m.looks} {m.looks === 1 ? "look" : "looks"}</p></li>
            ))}
          </ol>
          {story.changes.map((c) => <p key={c} className="max-w-lg pt-6 text-ink-soft">{c}</p>)}
        </section>
      )}
      <section className="grid max-w-2xl gap-6">
        <h2 className="font-display text-title">In your own words</h2>
        <p className="text-ink-soft">What you say here counts for the stylist and for suggestions, whatever your looks say.</p>
        <Choice label="Cuts you like" multiple options={FITS} value={p.fits} onChange={(fits) => setPreferences({ fits })} />
        <Choice label="Fabrics you like" multiple options={FABRIC_LIST} value={p.fabrics} onChange={(fabrics) => setPreferences({ fabrics })} />
        <Choice label="You dress for" multiple options={OCCASIONS} value={p.occasions} onChange={(occasions) => setPreferences({ occasions })} />
        <Words label="Colors you like" value={p.likedColors} onChange={(likedColors) => setPreferences({ likedColors })} />
        <Words label="Colors you avoid" value={p.avoidedColors} onChange={(avoidedColors) => setPreferences({ avoidedColors })} />
        <label className="text-small text-ink-soft">Anything else<textarea className="field py-2" rows={3} maxLength={600} defaultValue={p.notes} onBlur={(e) => setPreferences({ notes: e.target.value.trim() })} /></label>
        <div className="flex flex-wrap items-center gap-6">
          {sure ? <><span className="text-small">Forget what was learned? Your looks stay.</span><button type="button" className="btn text-danger" onClick={() => { resetStyle(); setSure(false); toast("Style DNA starts over"); }}>Forget it</button><button type="button" className="btn" onClick={() => setSure(false)}>Cancel</button></>
            : <button type="button" className="btn" onClick={() => setSure(true)}>Start over</button>}
          <Link href="/lookbook" className="btn">Lookbook</Link>
        </div>
      </section>
    </div>
  );
}

function Words({ label, value, onChange }: { label: string; value: string[]; onChange(v: string[]): void }) {
  return <label className="text-small text-ink-soft">{label}, separated by commas<input key={value.join()} className="field" maxLength={300} defaultValue={value.join(", ")} onBlur={(e) => { const next = [...new Set(e.target.value.split(",").map((w) => w.trim()).filter(Boolean))].slice(0, 20); if (next.join() !== value.join()) onChange(next); }} /></label>;
}
