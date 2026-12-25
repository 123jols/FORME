"use client";
import { useCallback, useEffect, useState } from "react";
import type { Outfit, SavedLook } from "@/contracts";
import { DEFAULT_LIGHTING } from "@/data/studio";
import { newId, nowIso } from "@/lib/id";
import { api, ApiError } from "@/lib/sync";
import { nextLookNumber, useLibrary } from "@/state";

/** What /api/posts answers. Mirrors PostView in src/server/social.ts. */
export interface Post {
  id: string; kind: "look" | "poll"; title: string; caption: string; outfit: Outfit | null; image: string | null; status: string; at: string; closesAt: string | null;
  author: { id: string; handle: string | null; name: string }; mine: boolean; liked: boolean; saved: boolean; likes: number; comments: number;
  options: { id: string; label: string; outfit: Outfit; votes: number | null }[]; myVote: string | null;
}
export type Feed = "recent" | "following" | "saved" | "mine";
export const say = (e: unknown) => (e instanceof ApiError ? e.message : "That did not work. Try again.");

/** `on`: this server has accounts and posts. */
export function usePosts(view: Feed, on: boolean, by?: string) {
  const only = by ? `&by=${encodeURIComponent(by)}` : "";
  const [s, setS] = useState<{ view: Feed | null; posts: Post[]; next: string | null; error: string | null }>({ view: null, posts: [], next: null, error: null });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!on) return;
    const abort = new AbortController();
    api<{ posts: Post[]; next: string | null }>(`/api/posts?view=${view}${only}`, { signal: abort.signal }).then(
      (r) => setS({ view, posts: r.posts, next: r.next, error: null }), (e: unknown) => { if (!abort.signal.aborted) setS({ view, posts: [], next: null, error: say(e) }); });
    return () => abort.abort();
  }, [view, on, turn, only]);
  const more = useCallback(async () => {
    if (!s.next) return;
    const r = await api<{ posts: Post[]; next: string | null }>(`/api/posts?view=${view}${only}&after=${encodeURIComponent(s.next)}`);
    setS((x) => (x.view === view ? { ...x, posts: [...x.posts, ...r.posts], next: r.next } : x));
  }, [s.next, view, only]);
  const put = (p: Post) => setS((x) => ({ ...x, posts: x.posts.map((q) => (q.id === p.id ? p : q)) }));
  const drop = (test: (p: Post) => boolean) => setS((x) => ({ ...x, posts: x.posts.filter((p) => !test(p)) }));
  const ready = s.view === view;
  return { posts: ready ? s.posts : [], next: ready ? s.next : null, error: ready ? s.error : null, loading: on && !ready, more, put, drop, reload: () => setTurn((n) => n + 1) };
}

/** Keeps a copy of someone's or FORME's look in the lookbook. */
export function keepLook(look: Outfit, source: SavedLook["source"]): SavedLook {
  const lib = useLibrary.getState(), now = nowIso();
  const copy: SavedLook = { ...look, id: newId("look"), number: nextLookNumber(lib.looks), scene: null, lighting: DEFAULT_LIGHTING, favorite: false, createdAt: now, updatedAt: now, ...(source ? { source } : {}) };
  lib.putLook(copy);
  return copy;
}
/** Looks that share the most: the same garments first, then the same words. */
export function similar(to: Outfit, all: Outfit[], count = 3): Outfit[] {
  const worn = new Set(to.items.map((i) => i.garmentId)), tags = new Set(to.tags);
  const score = (o: Outfit) => o.items.filter((i) => worn.has(i.garmentId)).length * 2 + o.tags.filter((t) => tags.has(t)).length;
  return all.filter((o) => o.id !== to.id && score(o) > 0).sort((a, b) => score(b) - score(a)).slice(0, count);
}
