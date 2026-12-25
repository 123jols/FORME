"use client";
import { useEffect } from "react";

/** Production only: in development a cached shell would hide code changes. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((e: unknown) => console.warn("Offline support is off", e));
  }, []);
  return null;
}
