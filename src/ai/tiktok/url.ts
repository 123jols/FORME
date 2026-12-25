/** TikTok links. Only shapes TikTok itself uses are accepted; anything else is refused before a request is made. */
export const TIKTOK_HOSTS = ["www.tiktok.com", "tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"] as const;
export interface TikTokPost { kind: "post"; id: string; /** without @, when the link names it */ creator: string | null; photo: boolean }
export interface TikTokShort { kind: "short"; url: string }

export function parseTikTok(input: string): TikTokPost | TikTokShort | null {
  const text = input.trim();
  if (text.length > 2000 || /\s/.test(text)) return null;
  let url: URL;
  try { url = new URL(/^[a-z]+:/i.test(text) ? text : `https://${text}`); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port || !(TIKTOK_HOSTS as readonly string[]).includes(url.hostname)) return null;
  const path = url.pathname.replace(/\/+$/, "");
  if (url.hostname === "vm.tiktok.com" || url.hostname === "vt.tiktok.com") return /^\/[A-Za-z0-9]{5,20}$/.test(path) ? { kind: "short", url: `https://${url.hostname}${path}/` } : null;
  if (/^\/t\/[A-Za-z0-9]{5,20}$/.test(path)) return { kind: "short", url: `https://www.tiktok.com${path}/` };
  const post = /^\/@([A-Za-z0-9._]{0,32})\/(video|photo)\/(\d{8,25})$/.exec(path) ?? null;
  if (post) return { kind: "post", id: post[3], creator: post[1] || null, photo: post[2] === "photo" };
  const old = /^\/(?:v|embed|embed\/v2|player\/v1)\/(\d{8,25})(?:\.html)?$/.exec(path);
  return old ? { kind: "post", id: old[1], creator: null, photo: false } : null;
}
export const canonicalUrl = (p: Pick<TikTokPost, "id" | "creator">) => `https://www.tiktok.com/@${p.creator ?? ""}/video/${p.id}`;
/** TikTok's official player. */
export const playerUrl = (id: string) => `https://www.tiktok.com/player/v1/${id}?autoplay=0&rel=0`;

export interface TikTokInfo { id: string; url: string; creator: string | null; creatorUrl: string | null; title: string | null }
