"use client";
import { useState } from "react";
import { nameHex } from "@/ai/color/names";
import { findGarments } from "@/ai/vocab";
import { SURE } from "@/ai/vision/detect";
import { Choice } from "@/components/ui/Choice";
import type { DetectedGarment, FabricId, FitId, Slot } from "@/contracts";
import { FABRICS, FITS, SLOTS } from "@/data/studio";
import { newId } from "@/lib/id";

const TYPES = ["T-shirt", "shirt", "polo shirt", "sweatshirt", "hoodie", "sweater", "tank top", "leather jacket", "denim jacket", "bomber jacket", "blazer", "coat", "puffer jacket", "cardigan", "jeans", "trousers", "cargo trousers", "joggers", "shorts", "skirt", "sneakers", "loafers", "boots", "dress shoes", "sandals", "watch", "belt", "glasses", "bag", "hat", "scarf", "necklace"];
const STARTER: [Slot, string][] = [["top", "T-shirt"], ["bottom", "trousers"], ["shoes", "sneakers"], ["outerwear", "jacket"], ["accessory", "belt"]];

interface Props { garments: DetectedGarment[]; onChange(g: DetectedGarment[]): void; note: string | null; selected: string | null; onSelect(id: string | null): void; onConfirm(g: DetectedGarment[]): void; fromPhoto: boolean }

export function ConfirmStep({ garments, onChange, note, selected, onSelect, onConfirm, fromPhoto }: Props) {
  const persons = [...new Set(garments.map((g) => g.person ?? 0))].sort((a, b) => a - b);
  const [person, setPerson] = useState(persons[0] ?? 0);
  const who = persons.includes(person) ? person : persons[0] ?? 0, shown = garments.filter((g) => (g.person ?? 0) === who);
  const patch = (id: string, p: Partial<DetectedGarment>) => onChange(garments.map((g) => (g.id === id ? { ...g, ...p } : g)));
  const add = () => {
    const [slot, type] = STARTER.find(([s]) => !shown.some((g) => g.slot === s)) ?? STARTER[4], id = newId("own");
    onChange([...garments, { id, slot, type, color: "grey", hex: "#8f8f8d", details: [], confidence: 1, person: who }]);
    onSelect(id);
  };
  return (
    <section aria-label="Pieces found" className="grid gap-5">
      {note && <p role="status" className="text-small text-ink-soft">{note}</p>}
      {persons.length > 1 && <Choice label="Whose outfit" options={persons.map((p, i) => ({ id: String(p), name: `Person ${i + 1} from the left` }))} value={String(who)} onChange={(v) => { setPerson(Number(v)); onSelect(null); }} />}
      <datalist id="garment-types">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
      <ul className="rule-t">
        {shown.map((g) => {
          const open = selected === g.id;
          return (
            <li key={g.id} className="rule-b">
              <div className="flex items-center gap-3">
                <input type="color" value={g.hex} aria-label={`Colour of the ${g.type}`} className="size-11 shrink-0 cursor-pointer bg-transparent py-3 pr-3" onChange={(e) => patch(g.id, { hex: e.target.value, color: nameHex(e.target.value) })} />
                <button type="button" aria-expanded={open} className="flex min-h-14 flex-1 items-center justify-between gap-3 text-left" onClick={() => onSelect(open ? null : g.id)}>
                  <span><span className="block">{g.type || "Unnamed piece"}</span><span className="block text-small text-muted">{g.color || "Choose a colour"}</span></span>
                  {fromPhoto && g.confidence < 1 && <span className={`text-small ${g.confidence < SURE ? "text-accent" : "text-muted"}`}>{g.confidence < SURE ? "Please check" : `${Math.round(g.confidence * 100)}% sure`}</span>}
                </button>
              </div>
              {open && (
                <div className="grid gap-4 pb-6">
                  <label className="grid text-small text-ink-soft">What it is
                    <input className="field" list="garment-types" maxLength={60} value={g.type} onChange={(e) => { const t = findGarments(e.target.value)[0]; patch(g.id, { type: e.target.value, confidence: 1, ...(t ? { slot: t.slot } : {}) }); }} />
                  </label>
                  <div className="grid grid-cols-2 gap-5">
                    <label className="grid text-small text-ink-soft">Category
                      <select className="field" value={g.slot} onChange={(e) => patch(g.id, { slot: e.target.value as Slot })}>{SLOTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                    <label className="grid text-small text-ink-soft">Fabric
                      <select className="field" value={g.material ?? ""} onChange={(e) => patch(g.id, { material: (e.target.value || undefined) as FabricId | undefined })}><option value="">Not sure</option>{Object.entries(FABRICS).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
                    <label className="grid text-small text-ink-soft">Fit
                      <select className="field" value={g.fit ?? ""} onChange={(e) => patch(g.id, { fit: (e.target.value || undefined) as FitId | undefined })}><option value="">Not sure</option>{FITS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
                    <label className="grid text-small text-ink-soft">Pattern
                      <input className="field" maxLength={40} value={g.pattern ?? ""} onChange={(e) => patch(g.id, { pattern: e.target.value || undefined })} /></label>
                  </div>
                  <button type="button" className="btn justify-self-start text-muted" onClick={() => { onChange(garments.filter((x) => x.id !== g.id)); onSelect(null); }}>Remove this piece</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-6">
        <button type="button" data-testid="import-confirm" className="btn btn-solid" disabled={!shown.some((g) => g.type.trim())} onClick={() => onConfirm(shown.filter((g) => g.type.trim()))}>These are right</button>
        <button type="button" className="btn" onClick={add}>Add a piece</button>
      </div>
      {fromPhoto && shown.length > 0 && <p className="text-small text-muted">Colours are measured from the photo. Set fabric and fit yourself where they matter.</p>}
    </section>
  );
}
