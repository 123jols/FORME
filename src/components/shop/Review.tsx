"use client";
import { useState, type ReactNode } from "react";
import type { ImportDraft, ItemDraft, ProductInfo } from "@/contracts";
import { nowIso } from "@/lib/id";
import { useBlobUrl } from "@/state";
import { draftPrice, Price } from "./Price";
import { Swatches } from "./Swatches";
import { shopHref, sourceNotes } from "./words";

export interface DraftPatch { item?: ItemDraft; product?: Partial<ProductInfo> }
interface Props {
  draft: ImportDraft; onPatch(p: DraftPatch): void;
  /** Whether the closest 3D shape is on the mannequin now. null: there is no such shape. */ trying: boolean | null; onTry(): void;
  onAdjust: (() => void) | null; onMore(): void; onStore(): void; onLater(): void; onSizes(): void;
  /** The shared form for the garment itself. */ children: ReactNode; error: string | null; busy: boolean;
}
/** Everything that was found, each fact with where it came from, all of it correctable. */
export function Review({ draft, onPatch, trying, onTry, onAdjust, onMore, onStore, onLater, onSizes, children, error, busy }: Props) {
  const { item, product } = draft, url = useBlobUrl(item.image ?? item.original), notes = sourceNotes(product.sources), href = shopHref(product.url);
  const [more, setMore] = useState(false);
  const offered = product.variants.filter((v) => v.name);
  return (
    <div data-testid="shop-review" className="grid gap-9">
      <figure className="grid gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
        {url ? <img src={url} alt={item.name || "The garment"} data-testid="shop-cutout" className="mx-auto max-h-[38dvh] max-w-full object-contain" /> : !item.image && !item.original && <div className="grid h-40 place-items-center bg-sunk text-small text-muted">No picture yet</div>}
        <figcaption className="flex flex-wrap items-center gap-x-6 text-small text-muted [&>.btn]:text-ink">
          <span className="w-full">{item.image ? "Cut out of the original photo" : item.original ? "Original photo" : ""}</span>
          {onAdjust && <button type="button" data-testid="shop-adjust" className="btn" onClick={onAdjust}>Adjust the cutout</button>}
          <button type="button" data-testid="shop-more-files" className="btn" onClick={onMore}>{url ? "Add another screenshot" : "Add a picture"}</button>
        </figcaption>
      </figure>

      <div className="grid gap-3">
        <label><span className="sr-only">Name</span>
          <input data-testid="shop-name" className="field font-display !text-title" maxLength={120} placeholder="Name this piece" value={item.name ?? ""} onChange={(e) => onPatch({ item: { name: e.target.value } })} />
        </label>
        {notes.name && <p className="text-small text-muted">{notes.name}</p>}
        <Price large product={product} onPrice={(amount) => onPatch({ product: { prices: draftPrice(product.prices, amount, nowIso()) } })} />
        {offered.length > 0 && <Swatches variants={offered} value={product.variantId} onChange={(variantId) => {
          const v = offered.find((x) => x.id === variantId);
          onPatch({ product: { variantId }, item: { ...(v?.hex ? { colors: [v.hex, ...(item.colors ?? []).slice(1)] } : {}), ...(v?.image ? { image: v.image } : {}), ...(v?.print ? { print: v.print } : {}) } });
        }} />}
      </div>

      <dl className="grid">
        <Fact label="Size" note={notes.sizes}>
          {product.sizes.length > 0 ? <span className="flex flex-wrap gap-x-5">{product.sizes.map((s) => <button key={s} type="button" aria-pressed={item.size === s} data-testid={`shop-size-${s}`} className="btn text-muted aria-pressed:text-ink" onClick={() => onPatch({ item: { size: s } })}>{s}</button>)}</span>
            : <Typed label="Size" value={item.size} onChange={(size) => onPatch({ item: { size } })} />}
          <button type="button" data-testid="shop-open-sizes" className="btn text-muted" onClick={onSizes}>{product.sizeChart ? "Which size fits me?" : "Add a size chart"}</button>
        </Fact>
        <Fact label="Brand" note={notes.brand}><Typed label="Brand" value={item.brand} onChange={(brand) => onPatch({ item: { brand } })} /></Fact>
        <Fact label="Store" note={notes.seller}><Typed label="Store" value={product.seller} onChange={(seller) => onPatch({ product: { seller } })} /></Fact>
        <Fact label="Shop">{href ? <a href={href} target="_blank" rel="noopener noreferrer" data-testid="shop-original" className="btn">{product.shopName ?? "Open original shop"}</a>
          : <Typed label="Shop" value={product.shopName} onChange={(shopName) => onPatch({ product: { shopName } })} />}</Fact>
      </dl>

      {more || error ? <section aria-label="The garment">{children}</section> : <button type="button" data-testid="shop-garment-details" className="btn justify-self-start" onClick={() => setMore(true)}>Category, fabric and fit</button>}
      {draft.notes.length > 0 && <ul className="grid gap-1 text-small text-muted">{draft.notes.map((n) => <li key={n}>{n}</li>)}</ul>}

      <div className="sticky bottom-0 grid gap-1 bg-raised pb-[calc(16px+var(--safe-bottom))] pt-3 rule-t">
        {error && <p role="alert" data-testid="shop-error" className="text-small text-danger">{error}</p>}
        {trying && <p className="text-small text-muted">Shown on a similar 3D shape, not an exact copy.</p>}
        <div className="flex flex-wrap items-center gap-x-7">
          <button type="button" data-testid="shop-store" disabled={busy} className="btn btn-solid" onClick={onStore}>Add to wardrobe</button>
          {trying !== null && <button type="button" data-testid="shop-try" aria-pressed={trying} className="btn" onClick={onTry}>{trying ? "Take it off" : "Try on"}</button>}
          <button type="button" data-testid="shop-later" disabled={busy} className="btn" onClick={onLater}>Save for later</button>
        </div>
      </div>
    </div>
  );
}
function Fact({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return <div className="grid min-h-12 grid-cols-[72px_1fr] items-center gap-x-4 rule-t py-1"><dt className="text-small text-muted">{label}</dt><dd className="flex min-w-0 flex-wrap items-center justify-between gap-x-5">{children}{note && <span className="text-label text-muted">{note}</span>}</dd></div>;
}
const Typed = ({ label, value, onChange }: { label: string; value?: string; onChange(v: string | undefined): void }) =>
  <input aria-label={label} data-testid={`shop-${label.toLowerCase()}`} maxLength={80} placeholder="Not known" value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} className="min-h-hit min-w-0 flex-1 bg-transparent placeholder:text-muted focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4" />;
