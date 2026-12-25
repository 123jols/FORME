"use client";
import { useEffect } from "react";
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="relative z-panel mx-auto grid min-h-dvh max-w-xl content-center gap-4 px-gutter">
      <h1 className="font-display text-title">This page stopped working</h1>
      <p className="text-ink-soft">What you saved in this browser is untouched.</p>
      <button type="button" className="btn btn-solid justify-self-start" onClick={retry}>Try again</button>
    </main>
  );
}
