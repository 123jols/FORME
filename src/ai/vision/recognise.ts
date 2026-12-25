"use client";
/** Recognising the kind of a garment needs a model of 54 MB from this site, once. It is fetched without asking, except where data is saved or paid for. */
const AGREED = "forme-tagger";
interface Connection { saveData?: boolean; type?: string }
export function mayRecognise(): boolean {
  try { if (localStorage.getItem(AGREED) === "yes") return true; } catch { /* private window: decide by the connection */ }
  const c = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { connection?: Connection }).connection;
  return !(c?.saveData || c?.type === "cellular");
}
export const allowRecognise = () => { try { localStorage.setItem(AGREED, "yes"); } catch { /* asks again next time */ } };
