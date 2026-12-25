"use client";
import { useState } from "react";
import { FORMATS, STYLE_LIST, type PosterConfig, type PosterFile, type PosterFormatId, type PosterItem } from "@/components/poster";
import { Choice } from "@/components/ui/Choice";

const SHOW: { id: keyof PosterConfig["show"]; name: string }[] = [
  { id: "title", name: "Title" }, { id: "labels", name: "Names" }, { id: "colors", name: "Colors" }, { id: "brands", name: "Brands" },
  { id: "prices", name: "Prices" }, { id: "lines", name: "Lines" }, { id: "wordmark", name: "FORME mark" },
];
const FORMAT_LIST = (Object.keys(FORMATS) as PosterFormatId[]).map((id) => ({ id, name: FORMATS[id].name }));
const FILES: { id: PosterFile; name: string }[] = [{ id: "png", name: "PNG" }, { id: "transparent", name: "PNG, no background" }, { id: "jpeg", name: "JPEG" }, { id: "pdf", name: "PDF" }];

function Field({ label, value, max, onChange, number }: { label: string; value: string; max: number; onChange(v: string): void; number?: boolean }) {
  return (
    <label className="grid gap-1 text-small text-ink-soft">{label}
      <input value={value} maxLength={max} inputMode={number ? "numeric" : undefined} onChange={(e) => onChange(e.target.value)} className="min-h-hit w-full bg-transparent text-body text-ink rule-b focus-visible:outline-2 focus-visible:outline-focus" />
    </label>
  );
}

interface Props {
  config: PosterConfig; onConfig(c: PosterConfig): void; selected: string | null; onSelect(id: string | null): void;
  exporting: boolean; onExport(kind: PosterFile): void; onBack(): void; onReveal(): void; conflicts: number;
}
export function PosterControls({ config: c, onConfig, selected, onSelect, exporting, onExport, onBack, onReveal, conflicts }: Props) {
  const [file, setFile] = useState<PosterFile>("png");
  const item = c.items.find((i) => i.id === selected);
  const patch = (p: Partial<PosterItem>) => onConfig({ ...c, items: c.items.map((i) => (i.id === selected ? { ...i, ...p } : i)) });
  const arranged = c.items.some((i) => i.dx || i.dy || i.scale !== 1);
  return (
    <div className="grid content-start gap-6 pb-6">
      <div className="flex flex-wrap items-center gap-x-5">
        <button type="button" data-testid="close-breakdown" className="btn" onClick={onBack}>Back to studio</button>
        <button type="button" data-testid="play-reveal" className="btn" onClick={onReveal}>Play the reveal</button>
        <span className="flex-1" />
        <button type="button" data-testid="export-poster" className="btn btn-solid" disabled={exporting} onClick={() => onExport(file)}>{exporting ? "Preparing" : "Export"}</button>
      </div>
      {conflicts > 0 && <p role="status" className="text-small text-ink-soft">{conflicts === 1 ? "One piece overlaps" : `${conflicts} pieces overlap`} something else on the poster.</p>}
      {item && (
        <section aria-label={item.name} className="grid gap-3">
          <Field label="Name" value={item.name} max={80} onChange={(name) => patch({ name })} />
          <Field label="Color" value={item.color} max={60} onChange={(color) => patch({ color })} />
          <Field label="Brand" value={item.brand ?? ""} max={60} onChange={(brand) => patch({ brand: brand || undefined })} />
          <Field label={item.price?.estimate ? "Price in PHP, estimated" : "Price in PHP"} number value={item.price ? String(item.price.php) : ""} max={8}
            onChange={(v) => { const digits = v.replace(/\D/g, ""); patch({ price: digits ? { php: Number(digits), estimate: false } : undefined }); }} />
          <div className="flex flex-wrap gap-x-5">
            <button type="button" className="btn" disabled={item.scale <= 0.4} onClick={() => patch({ scale: Math.max(0.4, item.scale / 1.12) })}>Smaller</button>
            <button type="button" className="btn" disabled={item.scale >= 2.5} onClick={() => patch({ scale: Math.min(2.5, item.scale * 1.12) })}>Larger</button>
            <button type="button" className="btn" onClick={() => { patch({ visible: false }); onSelect(null); }}>Hide</button>
          </div>
        </section>
      )}
      <Choice label="Style" value={c.style} onChange={(style) => onConfig({ ...c, style })} options={STYLE_LIST} />
      <Choice label="Format" value={c.format} onChange={(format) => onConfig({ ...c, format })} options={FORMAT_LIST} />
      <Choice label="Show" multiple value={SHOW.filter((s) => c.show[s.id]).map((s) => s.id)} options={SHOW}
        onChange={(on) => onConfig({ ...c, show: Object.fromEntries(SHOW.map((s) => [s.id, on.includes(s.id)])) as PosterConfig["show"] })} />
      <Choice label="Pieces" multiple value={c.items.filter((i) => i.visible).map((i) => i.id)} options={c.items}
        onChange={(on) => onConfig({ ...c, items: c.items.map((i) => ({ ...i, visible: on.includes(i.id) })) })} />
      <div className="grid gap-3">
        <Field label="Title" value={c.title} max={80} onChange={(title) => onConfig({ ...c, title })} />
        <Field label="Note" value={c.note} max={140} onChange={(note) => onConfig({ ...c, note })} />
      </div>
      <Choice<PosterFile> label="File" value={file} onChange={setFile} options={FILES} />
      {arranged && <button type="button" className="btn justify-self-start" onClick={() => onConfig({ ...c, items: c.items.map((i) => ({ ...i, dx: 0, dy: 0, scale: 1 })) })}>Reset arrangement</button>}
    </div>
  );
}
