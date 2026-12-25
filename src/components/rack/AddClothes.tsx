"use client";
import { useEffect, useRef, useState } from "react";
import { Camera } from "@/components/import/VideoSource";
import { IMAGE_TYPES } from "@/components/ui/image";
import { loadBlob, useShop } from "@/state";
import { takePicture, type Known } from "./paste";

const Way = ({ id, name, run }: { id: string; name: string; run(): void }) => <li><button type="button" data-testid={`add-${id}`} onClick={run} className="min-h-12 w-full text-left underline-offset-4 hover:underline">{name}</button></li>;
type Step = "ways" | "camera" | "link";

/** A picture or a link in. The sheet closes at once: the piece takes its place on the rack, and nothing has to be filled in. */
export function AddClothes({ onDone }: { onDone(): void }) {
  const [step, setStep] = useState<Step>("ways"), [link, setLink] = useState(""), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [known, setKnown] = useState<Known | null>(null);
  const gallery = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null), job = useRef<string | null>(null), gone = useRef(false);
  // Closing forgets the pictures of a link.
  useEffect(() => { gone.current = false; return () => { gone.current = true; if (job.current) useShop.getState().removeJob(job.current); job.current = null; }; }, []);

  const take = (file: File, k = known) => { void takePicture(file, k ?? undefined); onDone(); };
  async function follow(text: string) {
    setBusy(true); setError(null);
    const r = await useShop.getState().submitLink(text);
    if (gone.current) { if (r.ok) useShop.getState().removeJob(r.jobId); return; }
    setBusy(false);
    if (!r.ok) { setError(r.message); return; }
    if (job.current) useShop.getState().removeJob(job.current);
    job.current = r.jobId;
    const j = useShop.getState().jobs.find((x) => x.id === r.jobId), d = j?.draft, picture = j?.files[0];
    const k: Known | null = d ? { name: d.item.name, type: d.item.type, slot: d.item.slot, size: d.item.size, product: { ...d.product, ...(j.url ? { url: d.product.url ?? j.url } : {}), images: [] } } : null;
    const blob = picture ? await loadBlob(picture) : null;
    if (gone.current) return;
    if (blob) { take(new File([blob], "product", { type: blob.type }), k); return; }
    setKnown(k); setStep("ways"); setError("This shop does not share its picture. Add a screenshot of the product.");
  }
  async function paste() {
    setError(null);
    try {
      for (const entry of await navigator.clipboard.read()) {
        const type = entry.types.find((t) => t.startsWith("image/"));
        if (type) { take(new File([await entry.getType(type)], "pasted", { type })); return; }
        if (entry.types.includes("text/plain")) { const t = (await (await entry.getType("text/plain")).text()).trim(); if (/https?:\/\//.test(t)) { setLink(t); setStep("link"); return; } }
      }
      setError("There is no picture to paste. Copy one first.");
    } catch { setError("The browser did not allow pasting. Upload the picture instead."); }
  }
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) take(f); };
  const back = <button type="button" className="btn text-muted" onClick={() => { setStep("ways"); setError(null); }}>Back</button>;
  return (
    <div className="grid gap-4">
      <input ref={gallery} type="file" data-testid="add-file" accept={`${IMAGE_TYPES},image/heic,image/heif`} aria-label="Photo of your clothes" tabIndex={-1} className="sr-only" onChange={pick} />
      <input ref={camera} type="file" accept="image/*" capture="environment" aria-label="Take a photo" tabIndex={-1} className="sr-only" onChange={pick} />
      {step === "ways" && <ul>
        <Way id="upload" name="Upload a Photo" run={() => gallery.current?.click()} />
        <Way id="photo" name="Take a Photo" run={() => (matchMedia("(pointer: coarse)").matches ? camera.current?.click() : setStep("camera"))} />
        <Way id="paste" name="Paste an Image" run={() => void paste()} />
        {!known && <Way id="link" name="Paste a Shopping Link" run={() => { setError(null); setStep("link"); }} />}
      </ul>}
      {step === "camera" && <><Camera onFrame={(f) => take(f)} onError={setError} />{back}</>}
      {step === "link" && <form className="grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); if (link.trim()) void follow(link.trim()); }}>
        <label className="grid text-small text-ink-soft">Shopee, Lazada, TikTok Shop or another shop
          <input autoFocus data-testid="add-link-field" className="field" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={4000} value={link} onChange={(e) => setLink(e.target.value)} /></label>
        <div className="flex items-center gap-x-5"><button type="submit" data-testid="add-link-go" className="btn btn-solid" disabled={busy || !link.trim()}>{busy ? "Opening the link" : "Add"}</button>{back}</div>
      </form>}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
    </div>
  );
}
