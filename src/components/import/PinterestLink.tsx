"use client";
import { useState } from "react";
import { api, ApiError } from "@/lib/sync";
import { parsePin } from "@/server/shop/pin";
import type { PinAnswer } from "@/server/shop/types";

const HINT = "Paste the link of one pin, such as pinterest.com/pin/123 or pin.it/abc.";
/** A public pin: creator, link and the small preview Pinterest hands out. A screenshot shows more, so it is always offered. */
export function PinterestLink({ start = "", pin, onPin, onPhoto, onScreenshot }: { start?: string; pin: PinAnswer | null; onPin(p: PinAnswer | null): void; onPhoto(f: File): void; onScreenshot(): void }) {
  const [url, setUrl] = useState(start), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const run = async (f: () => Promise<void>, failed: string) => { setBusy(true); setError(null); try { await f(); } catch (e) { setError(e instanceof ApiError ? e.message : failed); } setBusy(false); };
  function submit() {
    if (!parsePin(url)) { setError(HINT); return; }
    onPin(null);
    void run(async () => onPin(await api<PinAnswer>("/api/import/pinterest", { json: { url: url.trim() } })), "The link could not be read.");
  }
  const use = (src: string) => run(async () => {
    const r = await fetch(src);
    if (!r.ok) throw new Error();
    onPhoto(new File([await r.blob()], "pin.webp", { type: "image/webp" }));
  }, "The preview could not be loaded. Add a screenshot of the pin instead.");
  return (
    <div className="grid gap-6">
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="grid text-small text-ink-soft">Pinterest link
          <input className="field" data-testid="import-pin" type="url" inputMode="url" autoComplete="off" value={url} aria-invalid={!!error} onChange={(e) => { setUrl(e.target.value); setError(null); }} />
        </label>
        {error && <p role="alert" className="text-small text-danger">{error}</p>}
        <button type="submit" className={`btn justify-self-start ${pin ? "underline" : "btn-solid"}`} disabled={busy || !url.trim()}>{busy && !pin ? "Asking Pinterest" : "Open the pin"}</button>
      </form>
      {pin && (
        <div className="grid gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed address that works for an hour */}
          {pin.picture && <img src={pin.picture.src} width={pin.picture.width} height={pin.picture.height} alt={pin.title ?? "Preview of the pin"} />}
          {pin.title && <p className="line-clamp-3 text-ink-soft">{pin.title}</p>}
          <p className="text-small text-muted">{pin.creator && <>By {pin.creatorUrl ? <a className="underline underline-offset-4" href={pin.creatorUrl} target="_blank" rel="noopener noreferrer">{pin.creator}</a> : pin.creator}. </>}<a className="underline underline-offset-4" href={pin.url} target="_blank" rel="noopener noreferrer">Open on Pinterest</a></p>
          <p className="max-w-md text-small text-ink-soft">{pin.picture ? `Pinterest hands out a small preview, ${pin.picture.width} pixels wide. Colors come through, details may not. A screenshot of the opened pin gives a better result.` : "Pinterest gave no preview for this pin. Open it, take a screenshot, and bring it here."} It stays private to you, and the credit stays with your look.</p>
          <div className="flex flex-wrap items-center gap-6">
            <button type="button" className="btn btn-solid" onClick={onScreenshot}>Add a screenshot</button>
            {pin.picture && <button type="button" className="btn" disabled={busy} onClick={() => void use(pin.picture!.src)}>Use the preview</button>}
          </div>
        </div>
      )}
    </div>
  );
}
