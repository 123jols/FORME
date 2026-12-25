import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Offline" };
export default function Offline() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-4 px-gutter">
      <h1 className="font-display text-title">This page is not saved on your device</h1>
      <p className="text-ink-soft">You are offline. Pages you have opened before, and everything you saved in this browser, still work.</p>
      <Link href="/" className="btn justify-self-start underline">Open the studio</Link>
    </main>
  );
}
