"use client";
import { useRef } from "react";
import { Icon } from "@/components/brand";
import { IMAGE_TYPES } from "@/components/ui/image";
import { linkWords, shopHref } from "./words";

/** The link was understood and kept, but brought no picture. The next step is already on the screen. */
export function NeedsPicture({ shop, why, name, url, onFiles, onManual, onRetry }: { shop: string; why: string; /** read from the address */ name?: string; url?: string; onFiles(f: File[]): void; onManual(): void; onRetry(): void }) {
  const file = useRef<HTMLInputElement>(null), href = shopHref(url);
  return (
    <div data-testid="shop-needs-picture" data-why={why} className="grid gap-8">
      <div className="grid gap-4">
        <h2 className="font-display text-title">{name ?? "Your link is safe"}</h2>
        <p className="max-w-sm text-ink-soft">{linkWords(why, shop)}</p>
        {href && <a href={href} target="_blank" rel="noopener noreferrer" data-testid="shop-original" className="btn justify-self-start">Open original shop</a>}
      </div>
      <button type="button" data-testid="shop-add-screenshot" onClick={() => file.current?.click()} className="group grid min-h-56 place-content-center justify-items-center gap-3 bg-sunk">
        <Icon name="screenshot" /><span className="underline-offset-4 group-hover:underline">Add screenshots</span><span className="max-w-60 text-small text-muted">The product page, and the size chart if there is one</span>
      </button>
      <input ref={file} type="file" multiple accept={IMAGE_TYPES} data-testid="shop-needs-files" aria-label="Screenshots of this product" tabIndex={-1} className="sr-only" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) onFiles(f); }} />
      <div className="flex gap-7"><button type="button" data-testid="shop-manual" className="btn" onClick={onManual}>Type it in instead</button>{why === "unreachable" && <button type="button" className="btn" onClick={onRetry}>Try the link again</button>}</div>
    </div>
  );
}
