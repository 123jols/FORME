"use client";
import type { SizeChart, SizeMeasure } from "@/contracts";
import { Choice } from "@/components/ui/Choice";

export const MEASURES: { id: SizeMeasure; name: string }[] = [
  { id: "chest", name: "Chest" }, { id: "shoulder", name: "Shoulder" }, { id: "length", name: "Length" }, { id: "sleeve", name: "Sleeve" }, { id: "waist", name: "Waist" },
  { id: "hip", name: "Hip" }, { id: "thigh", name: "Thigh" }, { id: "inseam", name: "Inseam" }, { id: "legOpening", name: "Leg opening" },
];
/** The seller's numbers, every one of them editable. An unreadable cell stays empty. */
export function SizeTable({ chart, onChange, measures }: { chart: SizeChart; onChange(c: SizeChart): void; /** columns for this kind of garment */ measures: SizeMeasure[] }) {
  const used = MEASURES.filter((m) => measures.includes(m.id) || chart.rows.some((r) => r.values[m.id] !== undefined));
  const mine = (p: Partial<SizeChart>) => onChange({ ...chart, ...p, source: "you" });
  const row = (i: number, p: Partial<SizeChart["rows"][number]>) => mine({ rows: chart.rows.map((r, n) => (n === i ? { ...r, ...p } : r)) });
  return (
    <div className="grid gap-5">
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full border-collapse text-small" data-testid="size-table">
          <thead><tr><th scope="col" className="py-2 pr-3 text-left font-normal text-muted">Size</th>{used.map((m) => <th key={m.id} scope="col" className="px-2 py-2 text-right font-normal text-muted">{m.name}</th>)}<td /></tr></thead>
          <tbody>{chart.rows.map((r, i) => (
            <tr key={i} className="rule-t">
              <td className="pr-3"><input aria-label={`Size ${i + 1}`} value={r.size} maxLength={20} onChange={(e) => row(i, { size: e.target.value })} className="min-h-hit w-14 bg-transparent text-body" /></td>
              {used.map((m) => (
                <td key={m.id} className="px-2 text-right">
                  <input aria-label={`${m.name}, ${r.size || `size ${i + 1}`}`} type="number" inputMode="decimal" min={0} max={400} step="any" value={r.values[m.id] ?? ""} onChange={(e) => {
                    const values = { ...r.values }, n = Number(e.target.value);
                    if (e.target.value === "" || !Number.isFinite(n)) delete values[m.id]; else values[m.id] = n;
                    row(i, { values });
                  }} className="measure min-h-hit w-14 bg-transparent text-right text-body [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none placeholder:text-muted" placeholder="–" />
                </td>
              ))}
              <td><button type="button" className="btn pl-2 text-muted" aria-label={`Remove ${r.size || `size ${i + 1}`}`} onClick={() => mine({ rows: chart.rows.filter((_, n) => n !== i) })}>Remove</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <button type="button" data-testid="size-add-row" className="btn justify-self-start" onClick={() => mine({ rows: [...chart.rows, { size: "", values: {} }] })}>Add a size</button>
      <Choice label="The numbers are in" options={[{ id: "cm", name: "Centimetres" }, { id: "in", name: "Inches" }]} value={chart.unit} onChange={(unit) => mine({ unit })} />
      <Choice label="Chest and waist are measured" options={[{ id: "flat", name: "Flat, seam to seam" }, { id: "around", name: "All the way around" }]} value={chart.measure} onChange={(measure) => mine({ measure })} />
    </div>
  );
}
