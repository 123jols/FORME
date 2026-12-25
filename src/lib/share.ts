/** What another app shared with FORME. public/sw.js laid it ready on this device and opened this page with ?shared=1. */
export interface Shared {
  /** Link and text together, as the other app sent them. Untrusted: put it in the field, do not act on it before a press. */
  text: string;
  files: File[];
  /** The share did not arrive. Ask for the link or the pictures again. */
  missed: boolean;
}
const CACHE = "forme-share", FRESH = 10 * 60_000, NOTHING: Shared = { text: "", files: [], missed: true };
let pending: Promise<Shared> | null = null;

/** Once per share: reading removes it. Null when this page was not opened by a share. Safe to call twice in a row (React in development). */
export function takeShared(): Promise<Shared> | null {
  const address = new URL(location.href), state = address.searchParams.get("shared");
  if (!state) return null;
  pending ??= (state === "1" ? read() : Promise.resolve(NOTHING)).catch(() => NOTHING).finally(() => {
    address.searchParams.delete("shared");
    history.replaceState(history.state, "", address);
    pending = null;
  });
  return pending;
}
async function read(): Promise<Shared> {
  const cache = await caches.open(CACHE);
  try {
    const list = (await (await cache.match("/share/list"))?.json()) as { at: number; text: string; files: number } | undefined;
    if (!list || Date.now() - list.at > FRESH) return NOTHING;
    const files = await Promise.all(Array.from({ length: list.files }, async (_, i) => {
      const blob = await (await cache.match(`/share/${i}`))?.blob();
      return blob ? [new File([blob], `shared-${i + 1}`, { type: blob.type })] : [];
    }));
    return { text: list.text, files: files.flat(), missed: false };
  } finally { await caches.delete(CACHE); }
}
