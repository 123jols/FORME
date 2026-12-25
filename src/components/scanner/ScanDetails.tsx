"use client";
import { useId, type ReactNode } from "react";
import { NECKLINES, PATTERNS, SLEEVES } from "@/ai/vision/traits";
import { findGarments } from "@/ai/vocab";
import { Choice } from "@/components/ui/Choice";
import type { FabricId, FitId, Slot } from "@/contracts";
import { FABRICS, FITS, SLOTS } from "@/data/studio";
import { useGarments, wearable, type NewClosetItem } from "@/state";
import { similarShape } from "./similar";

export type DetailKey = "name" | "category" | "slot" | "colors" | "fabric" | "size" | "fit" | "pattern" | "sleeve" | "neckline" | "length" | "details" | "garmentId" | "brand" | "price";
interface Props {
  value: Partial<NewClosetItem>; onChange(patch: Partial<NewClosetItem>): void;
  /** Field key to a short phrase about where it came from. */ sources?: Partial<Record<string, string>>;
  /** Fields the reading was not sure of. */ check?: readonly string[];
  /** Fields the caller shows itself. */ omit?: readonly string[];
}
const TYPES = ["T-shirt", "Polo shirt", "Shirt", "School uniform", "Hoodie", "Sweatshirt", "Sweater", "Denim jacket", "Leather jacket", "Jeans", "Trousers", "Cargo trousers", "Joggers", "Shorts", "Skirt", "Dress", "Sneakers", "Slippers", "Loafers", "Boots", "Watch", "Glasses", "Bag", "Hat", "Belt", "Necklace", "Bracelet", "Wallet"];

/** Everything about one piece of clothing, one line each, every line editable. */
export function ScanDetails({ value: v, onChange, sources = {}, check = [], omit = [] }: Props) {
  const { garments } = useGarments(), list = useId();
  const slot = v.slot ?? "top", shapes = garments.filter((g) => wearable(g) && g.slot === slot), upper = slot === "top" || slot === "outerwear";
  const row = (key: DetailKey, label: string, field: ReactNode) => omit.includes(key) ? null : (
    <div className="grid content-start"><label className="grid text-small text-ink-soft"><span className="flex justify-between gap-3">{label}{check.includes(key) && <span className="text-accent">Please check</span>}</span>{field}</label>{sources[key] && <span className="pt-1 text-small text-muted">{sources[key]}</span>}</div>
  );
  const text = (key: "name" | "size" | "brand" | "length" | "pattern" | "sleeve" | "neckline", label: string, max: number, words?: readonly { name: string }[], id?: string) => row(key, label, <>
    <input className="field" data-testid={id} maxLength={max} value={v[key] ?? ""} list={words && `${list}-${key}`} onChange={(e) => onChange({ [key]: e.target.value || undefined })} />
    {words && <datalist id={`${list}-${key}`}>{words.map((w) => <option key={w.name} value={w.name} />)}</datalist>}</>);
  /** Free text. Known words also set where it is worn and the nearest shape; unknown ones are kept as they are. */
  function rename(category: string) {
    const known = findGarments(category)[0], type = known?.label ?? (category.trim() || v.type), next = known?.slot ?? slot;
    onChange({ category: category || undefined, ...(type ? { type } : {}), slot: next, ...(known ? { garmentId: similarShape({ ...v, slot: next, type: known.label }, garments) } : {}) });
  }
  const colors = v.colors ?? [];
  return (
    <div className="grid gap-5">
      {omit.includes("name") ? null : row("name", "Name", <input className="field text-body" data-testid="item-name" maxLength={120} value={v.name ?? ""} onChange={(e) => onChange({ name: e.target.value })} />)}
      <div className="grid grid-cols-2 gap-5">
        {row("category", "Category", <><input className="field" data-testid="item-category" maxLength={60} value={v.category ?? ""} list={`${list}-types`} placeholder="Any word you like" onChange={(e) => rename(e.target.value)} /><datalist id={`${list}-types`}>{TYPES.map((t) => <option key={t} value={t} />)}</datalist></>)}
        {row("slot", "Worn as", <select className="field" value={slot} onChange={(e) => onChange({ slot: e.target.value as Slot, garmentId: undefined })}>{SLOTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>)}
      </div>
      {!omit.includes("colors") && (
        <fieldset>
          <legend className="flex w-full justify-between text-small text-ink-soft">Colors{check.includes("colors") && <span className="text-accent">Please check</span>}</legend>
          <div className="flex flex-wrap items-center gap-x-1">
            {colors.map((c, i) => <span key={i} className="flex items-center">
              <input type="color" value={c} aria-label={i ? `Color ${i + 1}` : "Main color"} className="size-11 cursor-pointer bg-transparent p-2" onChange={(e) => onChange({ colors: colors.map((x, n) => (n === i ? e.target.value : x)) })} />
              {colors.length > 1 && <button type="button" className="btn text-muted" aria-label={`Remove color ${i + 1}`} onClick={() => onChange({ colors: colors.filter((_, n) => n !== i) })}>Remove</button>}</span>)}
            {colors.length < 4 && <button type="button" className="btn ml-1" onClick={() => onChange({ colors: [...colors, "#c7c3ba"] })}>Add a color</button>}
          </div>
          {sources.colors && <span className="text-small text-muted">{sources.colors}</span>}
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-5">
        {row("fabric", "Material", <select className="field" value={v.fabric ?? ""} onChange={(e) => onChange({ fabric: (e.target.value || undefined) as FabricId | undefined })}><option value="">Not sure</option>{Object.entries(FABRICS).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>)}
        {text("size", "Size", 20)}
        {upper && text("sleeve", "Sleeves", 40, SLEEVES)}
        {upper && text("neckline", "Neckline", 40, NECKLINES)}
        {text("pattern", "Pattern", 40, PATTERNS)}
        {slot !== "accessory" && slot !== "shoes" && text("length", "Length", 40, [{ name: "Cropped" }, { name: "Regular" }, { name: "Long" }])}
      </div>
      {!omit.includes("fit") && slot !== "accessory" && slot !== "shoes" && <div><Choice<FitId> label="Fit" options={FITS} value={v.fit ?? null} onChange={(fit) => onChange({ fit })} />{sources.fit && <span className="text-small text-muted">{sources.fit}</span>}</div>}
      {row("details", "Details, separated by commas", <input className="field" maxLength={240} defaultValue={v.details?.join(", ") ?? ""} onBlur={(e) => { const d = e.target.value.split(",").map((s) => s.trim().slice(0, 60)).filter(Boolean).slice(0, 8); onChange({ details: d.length ? d : undefined }); }} />)}
      {row("garmentId", "Similar 3D shape", <>
        <select className="field" data-testid="item-garment" value={v.garmentId ?? ""} onChange={(e) => onChange({ garmentId: e.target.value || undefined })}><option value="">None, keep the picture only</option>{shapes.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <span className="pt-1 text-muted">{v.garmentId ? "The mannequin wears this shape in your color. It is not a copy of your garment." : "Without a shape it cannot be worn on the mannequin yet."}</span></>)}
      <div className="grid grid-cols-2 gap-5">
        {text("brand", "Brand", 80)}
        {row("price", "Price paid, PHP", <input className="field measure" inputMode="decimal" type="number" min={0} max={100000000} value={v.pricePHP ?? ""} onChange={(e) => onChange({ pricePHP: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value)) })} />)}
      </div>
    </div>
  );
}
