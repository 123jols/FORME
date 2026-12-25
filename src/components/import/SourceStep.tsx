"use client";
import { useCallback, useEffect, useState } from "react";
import { describe } from "@/ai/match/describe";
import type { TikTokInfo } from "@/ai/tiktok/url";
import { Choice } from "@/components/ui/Choice";
import { IMAGE_TYPES } from "@/components/ui/image";
import type { DetectedGarment } from "@/contracts";
import type { PinAnswer } from "@/server/shop/types";
import { PinterestLink } from "./PinterestLink";
import { TikTokLink } from "./TikTokLink";
import { Camera, OwnVideo } from "./VideoSource";

const SOURCES = [{ id: "photo", name: "Photo" }, { id: "tiktok", name: "TikTok" }, { id: "pinterest", name: "Pinterest" }, { id: "video", name: "Video" }, { id: "camera", name: "Camera" }, { id: "words", name: "Words" }] as const;
type Source = (typeof SOURCES)[number]["id"];
interface Props { /** A pin shared from another app. */ shared?: string; tiktok: TikTokInfo | null; onTikTok(i: TikTokInfo | null): void; pin: PinAnswer | null; onPin(p: PinAnswer | null): void; onPhoto(f: File): void; onWords(d: DetectedGarment[]): void; error: string | null; onError(t: string | null): void }

export function SourceStep({ shared, tiktok, onTikTok, pin, onPin, onPhoto, onWords, error, onError }: Props) {
  const [source, setSource] = useState<Source>(shared ? "pinterest" : "photo");
  const [text, setText] = useState("");
  const [over, setOver] = useState(false);
  const fail = useCallback((t: string) => onError(t), [onError]);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); onPhoto(f); } };
    addEventListener("paste", paste);
    return () => removeEventListener("paste", paste);
  }, [onPhoto]);
  function read() {
    const d = describe(text);
    if (d.length) onWords(d); else onError("No garment was recognised. Name the pieces, such as black bomber, white tee, grey trousers.");
  }
  return (
    <div className="grid gap-8 md:max-w-2xl">
      <Choice hideLabel label="Where the outfit comes from" options={SOURCES} value={source} onChange={(s) => { setSource(s); onError(null); }} />
      {source === "photo" && (
        <div className="grid gap-4">
          <label className={`relative grid min-h-[44dvh] cursor-pointer place-items-center bg-surface focus-within:outline-1 ${over ? "outline-1" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onPhoto(f); }}>
            <span className="grid gap-1 text-center"><span className="underline underline-offset-6">Choose a photo</span><span className="text-small text-muted">or drop or paste one</span></span>
            <input type="file" accept={IMAGE_TYPES} data-testid="import-file" aria-label="Photo of the outfit" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPhoto(f); }} />
          </label>
          <p className="text-small text-muted">{tiktok || pin ? `Screenshot from ${(tiktok ?? pin)?.creator ?? (tiktok ? "TikTok" : "Pinterest")}. ` : ""}Location and camera details are removed as soon as it opens.</p>
        </div>
      )}
      {source === "tiktok" && <TikTokLink info={tiktok} onInfo={onTikTok} onScreenshot={() => setSource("photo")} />}
      {source === "pinterest" && <PinterestLink start={shared} pin={pin} onPin={onPin} onPhoto={onPhoto} onScreenshot={() => setSource("photo")} />}
      {source === "video" && <OwnVideo onFrame={onPhoto} onError={fail} />}
      {source === "camera" && <Camera onFrame={onPhoto} onError={fail} />}
      {source === "words" && (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); read(); }}>
          <label className="grid gap-2 text-small text-ink-soft">Describe the outfit
            <textarea className="field min-h-28 resize-y py-2 text-body" data-testid="import-words" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder="Brown leather jacket over a white tee, wide light-wash jeans, white sneakers" />
          </label>
          <button type="submit" className="btn btn-solid justify-self-start" disabled={!text.trim()}>Read it</button>
        </form>
      )}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
    </div>
  );
}
