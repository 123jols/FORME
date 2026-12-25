"use client";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** The outfit on the mannequin, saved or not. */
export const SAVE_LIVE = "now";
/** Address of the sheet that offers to save a look's pieces. Opening it only asks. */
export const saveFitUrl = (lookId: string = SAVE_LIVE) => `/wardrobe?save=${encodeURIComponent(lookId)}`;
export function SaveRoute({ onOpen, onTest }: { onOpen(lookId: string): void; onTest(): void }) {
  const params = useSearchParams(), wanted = params.get("save"), test = params.get("test") === "1";
  useEffect(() => { if (wanted) onOpen(wanted); }, [wanted, onOpen]);
  useEffect(() => { if (test) onTest(); }, [test, onTest]);
  return null;
}
