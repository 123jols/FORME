"use client";
import { useState } from "react";
import type { PricePoint, ProductInfo } from "@/contracts";
import { latestPrice } from "@/lib/shop/price";
import { money, readAmount, seenWords } from "./words";

/** A price is always shown with its source and day. Pressing it lets the person correct it. */
export function Price({ product, onPrice, large = false }: { product: ProductInfo | undefined; onPrice(amount: number): void; large?: boolean }) {
  const now = latestPrice({ product }), currency = product?.currency ?? "PHP";
  const [text, setText] = useState<string | null>(null), [wrong, setWrong] = useState(false);
  const save = () => {
    const n = readAmount(text ?? "");
    if (n === null) { if (text?.trim()) return setWrong(true); return setText(null); }
    onPrice(n); setText(null); setWrong(false);
  };
  if (text !== null) return (
    <div>
      <div className="flex items-end gap-5">
        <label className="grid flex-1 text-small text-ink-soft">Price you saw, {currency}
          <input autoFocus data-testid="shop-price-input" className="field measure" inputMode="decimal" maxLength={14} value={text} aria-invalid={wrong} onChange={(e) => { setText(e.target.value); setWrong(false); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } if (e.key === "Escape") { e.stopPropagation(); setText(null); } }} />
        </label>
        <button type="button" data-testid="shop-price-save" className="btn" onClick={save}>Save</button>
      </div>
      {wrong && <p role="alert" className="pt-1 text-small text-danger">Write the price as a number, such as 399.</p>}
    </div>
  );
  return (
    <p className="flex flex-wrap items-baseline gap-x-4">
      {now ? <span data-testid="shop-price" className={`measure ${large ? "text-lead" : "text-small"}`}>{money(now.amount, currency)}</span> : <span className="text-ink-soft">No price yet</span>}
      {now && <span className="text-small text-muted">{seenWords(now)}</span>}
      <button type="button" data-testid="shop-price-edit" className="btn text-muted" onClick={() => setText(now ? String(now.amount) : "")}>{now ? "Update" : "Add the price"}</button>
    </p>
  );
}
/** While a draft is still being checked, correcting twice is one correction, not a price change. */
export const draftPrice = (prices: PricePoint[], amount: number, at: string): PricePoint[] => [...prices.filter((p) => p.source !== "you"), { amount, at, source: "you" }];
