"use client";
import { useEffect, useRef, useState } from "react";

/** The picture showing in a video right now. Drawn on a canvas, so nothing leaves the browser. */
async function grab(video: HTMLVideoElement): Promise<File> {
  const canvas = Object.assign(document.createElement("canvas"), { width: video.videoWidth, height: video.videoHeight });
  canvas.getContext("2d")?.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob || !video.videoWidth) throw new Error("This frame could not be read. Move a little and try again.");
  return new File([blob], "frame.png", { type: "image/png" });
}
interface Props { onFrame(f: File): void; onError(text: string): void }

export function OwnVideo({ onFrame, onError }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [length, setLength] = useState(0);
  const [at, setAt] = useState(0);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const seek = (t: number) => { setAt(t); if (ref.current) { ref.current.pause(); ref.current.currentTime = t; } };
  return (
    <div className="grid gap-4">
      {url && <video ref={ref} src={url} muted playsInline preload="auto" className="max-h-[56dvh] w-full bg-sunk object-contain" onError={() => { setUrl(null); onError("This browser cannot play that video. Try an MP4, or take a screenshot of it."); }}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; setLength(Number.isFinite(d) ? d : 0); seek(Math.min(0.1, d || 0)); }} />}
      {url && length > 0 && (
        <label className="grid text-small text-ink-soft"><span className="flex justify-between"><span>Choose the frame</span><span className="measure">{at.toFixed(1)} s</span></span>
          <input type="range" min={0} max={length} step={0.04} value={at} aria-valuetext={`${at.toFixed(1)} seconds`} className="h-11 w-full accent-[var(--ink)]" onChange={(e) => seek(Number(e.target.value))} />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-6">
        {url && <button type="button" className="btn btn-solid" onClick={() => { if (ref.current) grab(ref.current).then(onFrame, (e: Error) => onError(e.message)); }}>Use this frame</button>}
        <label className="btn cursor-pointer underline focus-within:outline-1">{url ? "Another video" : "Choose a video"}
          <input type="file" accept="video/*" data-testid="import-video" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setLength(0); setAt(0); setUrl(URL.createObjectURL(f)); } }} />
        </label>
      </div>
      <p className="text-small text-muted">Use a video that you made or may use. It stays on this device.</p>
    </div>
  );
}

export function Camera({ onFrame, onError }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!on) return;
    let live = true, stream: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } }, audio: false }).then(
      (s) => { stream = s; if (!live) { s.getTracks().forEach((t) => t.stop()); return; } if (ref.current) ref.current.srcObject = s; },
      () => { if (live) { setOn(false); onError("The camera is not available. Allow it for this site, or choose a photo instead."); } });
    return () => { live = false; setReady(false); stream?.getTracks().forEach((t) => t.stop()); };
  }, [on, onError]);
  const start = () => { if (typeof navigator.mediaDevices?.getUserMedia === "function") setOn(true); else onError("This browser cannot open the camera here. Choose a photo instead."); };
  if (!on) return <button type="button" className="btn justify-self-start underline" onClick={start}>Open the camera</button>;
  return (
    <div className="grid gap-4">
      <video ref={ref} autoPlay muted playsInline className="max-h-[60dvh] w-full bg-sunk object-contain" onLoadedData={() => setReady(true)} />
      <div className="flex gap-6">
        <button type="button" className="btn btn-solid" disabled={!ready} onClick={() => { if (ref.current) grab(ref.current).then((f) => { setOn(false); onFrame(f); }, (e: Error) => onError(e.message)); }}>Take the photo</button>
        <button type="button" className="btn" onClick={() => setOn(false)}>Close the camera</button>
      </div>
    </div>
  );
}
