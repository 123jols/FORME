"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/sync";

interface Notice { id: string; kind: string; postId: string | null; read: boolean; at: string; handle: string | null; name: string | null }
const TEXT: Record<string, (who: string) => string> = {
  like: (w) => `${w} likes your post`, comment: (w) => `${w} commented on your post`, follow: (w) => `${w} follows you`,
  post_approved: () => "Your post is public now", post_rejected: () => "Your post was not accepted", post_hidden: () => "Your post was hidden by a moderator",
};

/** Seeing the list marks it as read; what was new stays darker until the next visit. */
export function Notices() {
  const [list, setList] = useState<Notice[] | "failed" | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    api<{ unread: number; notifications: Notice[] }>("/api/notifications", { signal: abort.signal }).then((r) => {
      setList(r.notifications);
      if (r.unread) void api("/api/notifications", { method: "PATCH" }).catch(() => {});
    }, () => { if (!abort.signal.aborted) setList("failed"); });
    return () => abort.abort();
  }, []);
  if (!list) return <p role="status" className="text-ink-soft">Loading</p>;
  if (list === "failed") return <p role="alert" className="text-ink-soft">Your notifications could not be loaded.</p>;
  if (!list.length) return <p className="text-ink-soft">Nothing yet.</p>;
  return (
    <ul className="max-w-md">{list.slice(0, 20).map((n) => {
      const text = TEXT[n.kind]?.(n.name || (n.handle ? `@${n.handle}` : "Someone"));
      return text && <li key={n.id} className={`flex min-h-hit items-center justify-between gap-6 ${n.read ? "text-ink-soft" : ""}`}>{n.postId ? <Link href={`/discover?post=${n.postId}`} className="flex min-h-hit min-w-0 items-center underline-offset-4 hover:underline">{text}</Link> : <span>{text}</span>}<time dateTime={n.at} className="shrink-0 text-small text-muted">{new Date(n.at).toLocaleDateString("en", { day: "numeric", month: "short" })}</time></li>;
    })}</ul>
  );
}
