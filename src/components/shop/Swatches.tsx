"use client";
import type { ProductVariant } from "@/contracts";
import { useBlobUrl } from "@/state";

/** Colors the seller really offers. A recolor made here never appears in this row. */
export function Swatches({ variants, value, onChange }: { variants: ProductVariant[]; value?: string; onChange(id: string): void }) {
  const on = variants.find((v) => v.id === value);
  return (
    <div role="radiogroup" aria-label="Color">
      <div className="-ml-3 flex flex-wrap">{variants.map((v) => <Swatch key={v.id} v={v} on={v.id === value} onPick={() => onChange(v.id)} />)}</div>
      <p aria-live="polite" className="text-small">{on ? <>{on.name}{on.available === false && <span className="text-muted">, sold out when last read</span>}</> : <span className="text-muted">Choose the color you want</span>}</p>
    </div>
  );
}
function Swatch({ v, on, onPick }: { v: ProductVariant; on: boolean; onPick(): void }) {
  const url = useBlobUrl(v.hex ? undefined : v.image);
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={v.name} title={v.name} data-testid={`variant-${v.id}`} onClick={onPick} className="group grid size-11 place-items-center">
      <span className="relative block size-5">
        <span className="block size-5 border border-line-strong bg-cover bg-center" style={{ background: v.hex, ...(url ? { backgroundImage: `url(${url})` } : {}) }}>{!v.hex && !url && <span className="grid size-full place-items-center text-label">{v.name.slice(0, 1)}</span>}</span>
        <span aria-hidden className="absolute -bottom-1.5 left-0 h-px w-5 bg-transparent group-aria-checked:bg-ink" />
      </span>
    </button>
  );
}
