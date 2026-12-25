"use client";
import { useEffect, useState } from "react";
import { say } from "@/components/discover/posts";
import { toast } from "@/components/shell/toast";
import { api } from "@/lib/sync";
import { useLibrary } from "@/state";

interface ShareLink { id: string; kind: "look" | "collection"; targetId: string; expiresAt: string; revokedAt: string | null }
interface Blocked { id: string; handle: string | null; name: string | null }
const day = (iso: string) => new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long" });

/** Private links that still work, and people who are blocked. Both can be undone here. */
export function LinksAndBlocks() {
  const { looks, collections } = useLibrary();
  const [links, setLinks] = useState<ShareLink[] | null>(null), [blocked, setBlocked] = useState<Blocked[] | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const abort = new AbortController(), o = { signal: abort.signal }, fail = (e: unknown) => { if (!abort.signal.aborted) setError(say(e)); };
    api<{ links: ShareLink[] }>("/api/share", o).then((r) => { const now = Date.now(); setLinks(r.links.filter((l) => !l.revokedAt && Date.parse(l.expiresAt) > now)); }, fail);
    api<{ blocked: Blocked[] }>("/api/blocks", o).then((r) => setBlocked(r.blocked), fail);
    return () => abort.abort();
  }, []);
  const act = async (f: () => Promise<unknown>, done: () => void) => { try { await f(); done(); } catch (e) { toast(say(e), { tone: "error" }); } };
  const nameOf = (l: ShareLink) => (l.kind === "collection" ? collections : looks).find((x) => x.id === l.targetId)?.name ?? "Something you deleted";
  const row = "flex items-center justify-between gap-6";
  return (
    <>
      {error && <p role="alert" className="text-small text-ink-soft">{error}</p>}
      {links && <div><h3 className="text-small text-muted">Private links</h3>{links.length ? <ul>{links.map((l) => <li key={l.id} className={row}><span>{nameOf(l)}, until {day(l.expiresAt)}</span><button type="button" className="btn" onClick={() => void act(() => api(`/api/share/${l.id}`, { method: "DELETE" }), () => setLinks(links.filter((x) => x.id !== l.id)))}>Stop sharing</button></li>)}</ul> : <p className="text-ink-soft">No link is open.</p>}</div>}
      {blocked && <div><h3 className="text-small text-muted">Blocked people</h3>{blocked.length ? <ul>{blocked.map((b) => <li key={b.id} className={row}><span>{b.name || (b.handle ? `@${b.handle}` : "Member")}</span><button type="button" className="btn" onClick={() => void act(() => api(`/api/blocks/${b.id}`, { method: "DELETE" }), () => setBlocked(blocked.filter((x) => x.id !== b.id)))}>Unblock</button></li>)}</ul> : <p className="text-ink-soft">Nobody.</p>}</div>}
    </>
  );
}
