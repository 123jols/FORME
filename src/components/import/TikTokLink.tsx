"use client";
import { useState } from "react";
import { lookUpLink } from "@/ai/providers/remote";
import { parseTikTok, playerUrl, type TikTokInfo } from "@/ai/tiktok/url";

/** Shows a public TikTok post in TikTok's own player, with credit. Its pictures cannot be read, so a screenshot is the next step. */
export function TikTokLink({ info, onInfo, onScreenshot }: { info: TikTokInfo | null; onInfo(i: TikTokInfo | null): void; onScreenshot(): void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [play, setPlay] = useState(false);
  async function submit() {
    if (!parseTikTok(url)) { setError("Paste the link of one TikTok post, such as tiktok.com/@name/video/123."); return; }
    setBusy(true); setError(null); setPlay(false); onInfo(null);
    try { onInfo(await lookUpLink(url.trim())); } catch (e) { setError(e instanceof Error ? e.message : "The link could not be read."); }
    setBusy(false);
  }
  return (
    <div className="grid gap-6">
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label className="grid text-small text-ink-soft">TikTok link
          <input className="field" data-testid="import-link" type="url" inputMode="url" autoComplete="off" value={url} aria-invalid={!!error} onChange={(e) => { setUrl(e.target.value); setError(null); }} />
        </label>
        {error && <p role="alert" className="text-small text-danger">{error}</p>}
        <button type="submit" className={`btn justify-self-start ${info ? "underline" : "btn-solid"}`} disabled={busy || !url.trim()}>{busy ? "Asking TikTok" : "Open the link"}</button>
      </form>
      {info && (
        <div className="grid gap-4">
          {info.title && <p className="line-clamp-3 text-ink-soft">{info.title}</p>}
          <p className="text-small text-muted">{info.creator ? <>By {info.creatorUrl ? <a className="underline underline-offset-4" href={info.creatorUrl} target="_blank" rel="noopener noreferrer">{info.creator}</a> : info.creator}. </> : null}<a className="underline underline-offset-4" href={info.url} target="_blank" rel="noopener noreferrer">Open on TikTok</a></p>
          {play ? <iframe src={playerUrl(info.id)} title={`TikTok by ${info.creator ?? "its creator"}`} allow="fullscreen; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" className="aspect-[9/16] max-h-[64dvh] w-full max-w-[340px] bg-sunk" />
            : <button type="button" className="btn justify-self-start underline" onClick={() => setPlay(true)}>Play it here, from TikTok</button>}
          <p className="max-w-md text-small text-ink-soft">TikTok lets us show the video but not read its pictures. Pause where the outfit is clear, take a screenshot, and bring it here. The credit stays with your look.</p>
          <button type="button" className="btn btn-solid justify-self-start" onClick={onScreenshot}>Add the screenshot</button>
        </div>
      )}
    </div>
  );
}
