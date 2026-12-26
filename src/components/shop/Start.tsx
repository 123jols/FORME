"use client";
import { useRef, useState } from "react";
import { Icon, type IconName } from "@/components/brand";
import { IMAGE_TYPES } from "@/components/ui/image";

interface Props {
  busy: boolean; error: string | null; onError(text: string | null): void;
  onLink(text: string): void; onFiles(files: File[]): void; onCode(picture: File): void; onManual(): void;
}
/** The first screen: one field, one calm line, and the other ways in as words. */
export function Start({ busy, error, onError, onLink, onFiles, onCode, onManual }: Props) {
  const [text, setText] = useState("");
  const shots = useRef<HTMLInputElement>(null), gallery = useRef<HTMLInputElement>(null), code = useRef<HTMLInputElement>(null);
  const picked = (then: (f: File[]) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) then(f); };
  const paste = async () => {
    onError(null);
    try {
      for (const entry of await navigator.clipboard.read()) {
        const type = entry.types.find((t) => IMAGE_TYPES.split(",").includes(t));
        if (type) return onFiles([new File([await entry.getType(type)], "pasted", { type })]);
        if (entry.types.includes("text/plain")) { const t = await (await entry.getType("text/plain")).text(); if (t.trim()) { setText(t.trim()); return onLink(t); } }
      }
      onError("The clipboard is empty. Copy a link or a picture first.");
    } catch { onError("The browser did not allow reading the clipboard. Press the field and paste there."); }
  };
  const ways: { id: string; icon: IconName; name: string }[] = [
    { id: "screenshot", icon: "screenshot", name: "Add screenshots" }, { id: "gallery", icon: "picture", name: "Choose a product photo" },
    { id: "paste", icon: "paste", name: "Paste from clipboard" }, { id: "code", icon: "code", name: "Scan a QR code" },
    { id: "manual", icon: "write", name: "Type it in" },
  ];
  const go = (id: string) => { if (id === "paste") void paste(); else if (id === "manual") onManual(); else ({ screenshot: shots, gallery, code })[id]?.current?.click(); };
  return (
    <div onPaste={(e) => { const f = [...e.clipboardData.files].filter((x) => x.type.startsWith("image/")); if (f.length) { e.preventDefault(); onFiles(f); } }}>
      <h2 className="font-display text-title">Found something you like?</h2>
      <form className="grid gap-6 pt-8" noValidate onSubmit={(e) => { e.preventDefault(); onLink(text); }}>
        <label className="grid gap-1 text-ink-soft">Paste a product link to try it on.
          <input data-testid="shop-link" className="field" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={4000} placeholder="Shopee, Lazada or any product page"
            value={text} aria-invalid={!!error} aria-describedby={error ? "shop-link-error" : undefined} onChange={(e) => { setText(e.target.value); if (error) onError(null); }} />
        </label>
        {error && <p id="shop-link-error" role="alert" data-testid="shop-error" className="-mt-3 text-small text-danger">{error}</p>}
        <button type="submit" data-testid="shop-import" disabled={busy || !text.trim()} className="btn btn-solid justify-self-start">{busy ? "Opening the link" : "Import product"}</button>
      </form>
      <ul className="pt-12">
        {ways.map((w) => (
          <li key={w.id}><button type="button" data-testid={`shop-way-${w.id}`} onClick={() => go(w.id)} className="group flex min-h-12 w-full items-center gap-4 text-left"><Icon name={w.icon} /><span className="underline-offset-4 group-hover:underline">{w.name}</span></button></li>
        ))}
      </ul>
      <input ref={shots} type="file" multiple accept={IMAGE_TYPES} data-testid="shop-files" aria-label="Screenshots of products" tabIndex={-1} className="sr-only" onChange={picked(onFiles)} />
      <input ref={gallery} type="file" accept={IMAGE_TYPES} data-testid="shop-photo" aria-label="Product photo" tabIndex={-1} className="sr-only" onChange={picked(onFiles)} />
      <input ref={code} type="file" accept={IMAGE_TYPES} capture="environment" data-testid="shop-code" aria-label="Photo of a QR code" tabIndex={-1} className="sr-only" onChange={picked((f) => onCode(f[0]))} />
      <p className="max-w-sm pt-8 text-small text-muted">Screenshots are read on this device and removed once you confirm.</p>
    </div>
  );
}
