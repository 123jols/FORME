import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-4 px-gutter">
      <h1 className="font-display text-title">No page here</h1>
      <p className="text-ink-soft">The address may be mistyped, or the look was removed.</p>
      <Link href="/" className="btn justify-self-start underline">Open the studio</Link>
    </main>
  );
}
