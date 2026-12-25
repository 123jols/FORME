"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { say, type Post } from "@/components/discover/posts";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import { Page } from "@/components/ui/Page";
import { api, useAccount } from "@/lib/sync";

type Target = "post" | "comment" | "profile" | "report";
interface Queue {
  posts: Post[]; comments: { id: string; postId: string; body: string; postTitle: string; handle: string | null; name: string | null }[]; profiles: { id: string; handle: string | null; name: string | null; bio: string | null }[];
  reports: { id: string; postId: string | null; commentId: string | null; profileId: string | null; reason: string; details: string | null; about: string | null }[];
}
export function Moderation() { return <Page title="Moderation" back="/profile"><Gate /></Page>; }

function Gate() {
  const { status, user } = useAccount();
  if (status === "unknown") return <p role="status">Checking your account</p>;
  return user?.moderator ? <Desk /> : <p className="text-ink-soft">This page is for moderators.</p>;
}
function Desk() {
  const [q, setQ] = useState<Queue | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(() => api<Queue>("/api/moderation").then((r) => { setQ(r); setError(null); }, (e: unknown) => setError(say(e))), []);
  useEffect(() => { void load(); }, [load]);
  const act = async (target: Target, id: string, action: string) => { setBusy(true); try { await api("/api/moderation", { json: { target, id, action } }); await load(); } catch (e) { toast(say(e), { tone: "error" }); } finally { setBusy(false); } };
  const word = (label: string, target: Target, id: string, action: string) => <button type="button" className="btn" disabled={busy} onClick={() => void act(target, id, action)}>{label}</button>;
  const verdict = (target: Target, id: string) => <span className="flex gap-6">{word("Approve", target, id, "approve")}{word("Reject", target, id, "reject")}</span>;
  if (error) return <p role="alert">{error}</p>;
  if (!q) return <p role="status">Loading</p>;
  const part = (title: string, items: ReactNode[]) => <section className="border-t border-line py-8"><h2 className="pb-4 text-lead">{title}</h2>{items.length ? <ul className="grid max-w-2xl gap-6">{items}</ul> : <p className="text-ink-soft">Nothing is waiting.</p>}</section>;
  return (
    <div>
      {part("Reports", q.reports.map((r) => {
        const [target, id]: [Target, string | null] = r.postId ? ["post", r.postId] : r.commentId ? ["comment", r.commentId] : ["profile", r.profileId];
        return <li key={r.id}><p>A {target} was reported: {r.reason}</p>{r.about && <blockquote className="my-2 whitespace-pre-wrap break-words border-l border-ink pl-4">{r.about}</blockquote>}{r.details && <p className="text-ink-soft">They wrote: {r.details}</p>}<span className="flex flex-wrap gap-x-6">{r.postId && <Link className="btn" href={`/discover?post=${r.postId}`}>Look at it</Link>}{id && word("Hide it", target, id, "hide")}{word("Dismiss the report", "report", r.id, "dismiss")}</span></li>;
      }))}
      {part("Posts", q.posts.map((p) => (
        <li key={p.id}><div className="flex gap-3">{p.image && <Image unoptimized src={p.image} alt="Picture of the post" width={180} height={240} className="h-60 w-auto" />}{p.outfit && <LookPicture look={p.outfit} className="h-60 w-44" />}{p.options.map((o) => <LookPicture key={o.id} look={o.outfit} className="h-60 w-44" />)}</div>
          <p className="pt-2">{p.title}</p><p className="text-small text-muted">By {p.author.name || "a member"}</p>{p.options.length > 0 && <p className="text-small">{p.options.map((o) => o.label).join(", ")}</p>}<p className="text-ink-soft">{p.caption}</p>{verdict("post", p.id)}</li>)))}
      {part("Comments", q.comments.map((c) => <li key={c.id}><p className="whitespace-pre-wrap break-words">{c.body}</p><p className="text-small text-muted">{c.name || c.handle || "A member"} on <Link href={`/discover?post=${c.postId}`} className="underline underline-offset-4">{c.postTitle}</Link></p>{verdict("comment", c.id)}</li>))}
      {part("Profiles", q.profiles.map((p) => <li key={p.id}><p>{p.name} @{p.handle}</p><p className="text-ink-soft">{p.bio}</p>{verdict("profile", p.id)}</li>))}
    </div>
  );
}
