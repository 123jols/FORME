"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const TYPING = "input:not([type=range]):not([type=color]):not([type=checkbox]):not([type=file]), textarea, [contenteditable]";
const imageOf = (d: DataTransfer | null) => [...(d?.files ?? [])].find((f) => f.type.startsWith("image/") || /\.hei[cf]$/i.test(f.name));

/** Ctrl+V or a dropped file anywhere on the main screen: the picture becomes a piece. Pasting into a text field stays what it is. */
export function PasteCatcher() {
  const path = usePathname(), [over, setOver] = useState(false), on = path === "/" || path === "/wardrobe" || path === "/studio";
  useEffect(() => {
    if (!on) return;
    const take = (f: File) => {
      // Only fetched when there is a picture: this listens on every page.
      void import("./paste").then((m) => m.takePicture(f));
    };
    const paste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || (e.target instanceof HTMLElement && e.target.closest(TYPING))) return;
      const f = imageOf(e.clipboardData);
      if (f) { e.preventDefault(); take(f); }
    };
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const drag = (e: DragEvent) => { if (files(e)) { e.preventDefault(); setOver(true); } };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    // Without this the browser would leave the page and open the file.
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); setOver(false); const f = imageOf(e.dataTransfer); if (f) take(f); };
    const stop = new AbortController(), o = { signal: stop.signal };
    addEventListener("paste", paste, o); addEventListener("dragover", drag, o); addEventListener("dragleave", leave, o); addEventListener("drop", drop, o);
    return () => { stop.abort(); setOver(false); };
  }, [on]);
  return over ? <p className="pointer-events-none fixed inset-3 z-notice grid place-items-center rounded-panel border border-ink text-lead">Drop it here to add it</p> : null;
}
