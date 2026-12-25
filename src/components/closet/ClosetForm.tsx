"use client";
import { useEffect, useRef, useState } from "react";
import { findFabric, findFit, findGarments } from "@/ai/vocab";
import { Choice } from "@/components/ui/Choice";
import { cleanImage, IMAGE_TYPES } from "@/components/ui/image";
import type { ClosetItem, FabricId, FitId, Occasion, Slot } from "@/contracts";
import { FABRICS, FITS, OCCASIONS, SLOTS } from "@/data/studio";
import { putBlob, useBlobUrl, useGarments, useLibrary, wearable, type NewClosetItem } from "@/state";

export const SEASONS = [{ id: "hot", name: "Hot" }, { id: "mild", name: "Mild" }, { id: "cool", name: "Cool" }] as const;
type Draft = Partial<ClosetItem> & Pick<ClosetItem, "name" | "colors" | "season" | "occasions">;
const EMPTY: Draft = { name: "", colors: [], season: [], occasions: [] };

/** Add or edit something the person owns. Colors are measured from the photo, on this device; everything else is typed or picked. */
export function ClosetForm({ item, start, file, onDone, onDraft }: { item?: ClosetItem; /** A photo that is already chosen. */ file?: File; /** Known already, such as a piece from an outfit. */ start?: Partial<Draft>; onDone?(saved: ClosetItem): void; /** Hands the confirmed piece on instead of saving it, so its place can be asked for. */ onDraft?(draft: NewClosetItem): void }) {
  const { addClosetItem, patchClosetItem } = useLibrary();
  const { garments } = useGarments();
  const [d, setD] = useState<Draft>(item ?? { ...EMPTY, ...start });
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(!!item);
  const saved = useBlobUrl(item?.image);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const term = findGarments(d.name)[0] ?? findGarments(d.category ?? "")[0];
  const slot: Slot | undefined = d.slot ?? term?.slot;
  const standIns = garments.filter((g) => wearable(g) && g.slot === slot);

  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const r = await cleanImage(file);
      setPhoto(r.blob); setPreview(URL.createObjectURL(r.blob)); set({ colors: r.colors });
    } catch (e) { setError(e instanceof Error ? e.message : "That picture could not be read."); }
    setBusy(false);
  }
  const given = useRef(file);
  useEffect(() => { const f = given.current; given.current = undefined; if (f) void choose(f); });
  async function cut() {
    const from = photo ?? (item?.image ? await fetch(saved ?? "").then((r) => r.blob()).catch(() => null) : null);
    if (!from) return;
    setBusy(true); setError(null);
    try {
      const { removeBackground } = await import("@/ai/vision/pixels"), out = await removeBackground(from);
      if (out) { setPhoto(out); setPreview(URL.createObjectURL(out)); } else setError("The background is too busy to remove, so the photo stays as it is. A plain wall or floor works best.");
    } catch { setError("The background could not be removed. The photo stays as it is."); }
    setBusy(false);
  }
  async function submit() {
    if (!d.name.trim()) { setError("Give it a name, such as linen shirt."); return; }
    if (!slot) { setError("Choose a category."); return; }
    setBusy(true); setError(null);
    try {
      const image = photo ? await putBlob(photo) : d.image;
      const next = {
        ...d, name: d.name.trim(), slot, type: d.type?.trim() || term?.label || d.name.trim(), image,
        fabric: d.fabric ?? findFabric(d.name), fit: d.fit ?? findFit(d.name),
      };
      if (item) { patchClosetItem(item.id, next); onDone?.({ ...item, ...next }); }
      else if (onDraft) onDraft(next);
      else onDone?.(addClosetItem(next));
    } catch { setError("There was no room to store the picture in this browser."); setBusy(false); }
  }
  const text = (label: string, key: "brand" | "size" | "notes" | "category", max = 80) => (
    <label className="grid text-small text-ink-soft">{label}<input data-testid={`item-${key}`} className="field" maxLength={max} value={d[key] ?? ""} onChange={(e) => set({ [key]: e.target.value || undefined })} /></label>
  );
  const shown = preview ?? saved;
  return (
    <form className="grid gap-6" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label className="relative grid h-60 cursor-pointer place-items-center bg-surface focus-within:outline-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
        {shown ? <img src={shown} alt="Your photo" className="size-full min-h-0 object-contain" /> : <span className="text-small underline underline-offset-6">Choose a photo</span>}
        <input type="file" accept={IMAGE_TYPES} data-testid="closet-file" aria-label="Photo of the garment" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => void choose(e.target.files?.[0])} />
      </label>
      <p className="-mt-4 text-small text-muted">Optional. The photo stays in this browser, without its location data.</p>
      {shown && <button type="button" className="btn -mt-4 justify-self-start" disabled={busy} onClick={() => void cut()}>Remove the background</button>}

      <label className="grid text-small text-ink-soft">Name<input required data-testid="item-name" className="field" maxLength={120} value={d.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <Choice label="Worn as" options={SLOTS} value={slot ?? null} onChange={(v) => set({ slot: v, garmentId: undefined })} />
      {text("Category, in your own words", "category", 60)}
      <fieldset>
        <legend className="text-small text-ink-soft">Colors</legend>
        <div className="flex flex-wrap items-center">
          {d.colors.map((c, i) => (
            <span key={i} className="flex items-center">
              <input type="color" value={c} aria-label={`Color ${i + 1}`} className="size-11 cursor-pointer bg-transparent p-2" onChange={(e) => set({ colors: d.colors.map((x, n) => (n === i ? e.target.value : x)) })} />
              <button type="button" className="btn text-muted" aria-label={`Remove color ${i + 1}`} onClick={() => set({ colors: d.colors.filter((_, n) => n !== i) })}>Remove</button>
            </span>
          ))}
          {d.colors.length < 4 && <button type="button" className="btn ml-2" onClick={() => set({ colors: [...d.colors, "#c7c3ba"] })}>Add a color</button>}
        </div>
      </fieldset>
      {standIns.length > 0 && (
        <label className="grid text-small text-ink-soft">Closest piece on the mannequin
          <select data-testid="item-garment" className="field" value={d.garmentId ?? ""} onChange={(e) => set({ garmentId: e.target.value || undefined })}>
            <option value="">None, keep it in the closet only</option>{standIns.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <span className="pt-1 text-muted">An approximation in your color, not a copy of your garment.</span>
        </label>
      )}
      {!full ? <button type="button" className="btn justify-self-start" onClick={() => setFull(true)}>Fabric, size, price and more</button> : <>
      <label className="grid text-small text-ink-soft">Fabric
        <select className="field" value={d.fabric ?? findFabric(d.name) ?? ""} onChange={(e) => set({ fabric: (e.target.value || undefined) as FabricId | undefined })}>
          <option value="">Not sure</option>{Object.entries(FABRICS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <Choice<FitId> label="Fit" options={FITS} value={d.fit ?? findFit(d.name) ?? null} onChange={(fit) => set({ fit })} />
      <Choice multiple label="Weather" options={SEASONS} value={d.season} onChange={(season) => set({ season })} />
      <Choice<Occasion> multiple label="Occasions" options={OCCASIONS} value={d.occasions} onChange={(occasions) => set({ occasions })} />
      <div className="grid grid-cols-2 gap-5">
        {text("Brand", "brand")}{text("Size", "size", 20)}
        <label className="grid text-small text-ink-soft">Price paid, PHP
          <input className="field measure" inputMode="decimal" type="number" min={0} max={100000000} value={d.pricePHP ?? ""} onChange={(e) => set({ pricePHP: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value)) })} />
        </label>
        <label className="grid text-small text-ink-soft">Bought on<input className="field" type="date" value={d.purchasedAt ?? ""} onChange={(e) => set({ purchasedAt: e.target.value || undefined })} /></label>
      </div>
      {text("Notes", "notes", 2000)}
      </>}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <button type="submit" data-testid={onDraft ? "item-confirm" : "closet-save"} disabled={busy} className="btn btn-solid justify-self-start">{item ? "Save changes" : onDraft ? "Next, where it goes" : "Add to closet"}</button>
    </form>
  );
}
