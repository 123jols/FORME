"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import type { Outfit } from "@/contracts";
import { api } from "@/lib/sync";
import { useLibrary } from "@/state";
import { Comments } from "./Comments";
import { LookSheet } from "./LookSheet";
import type { Post } from "./posts";
import { Report, useAct } from "./Report";

const day = (iso: string) => new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long" });

/** A look or a poll by a real person. Counts come from the server. */
export function PostSheet({ post: p, onChange, onGone, onOpen }: { post: Post; onChange(p: Post): void; onGone(): void; onOpen(l: Outfit): void }) {
  const act = useAct();
  const [report, setReport] = useState(false), [now] = useState(() => Date.now());
  const live = p.status === "approved", closed = !!p.closesAt && Date.parse(p.closesAt) <= now;
  const save = () => act(async () => { await api(`/api/posts/${p.id}/save`, { method: p.saved ? "DELETE" : "PUT" }); onChange({ ...p, saved: !p.saved }); });
  /** Also teaches Style DNA, like the like of any other look. */
  const like = () => act(async () => {
    await api(`/api/posts/${p.id}/like`, { method: p.liked ? "DELETE" : "PUT" });
    onChange({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) });
    const taste = useLibrary.getState();
    if (p.outfit && p.liked) taste.clearTaste(p.outfit.id); else if (p.outfit) taste.like(p.outfit);
  });
  const about = (
    <div className="grid gap-2">
      <p className="text-small text-muted">By {p.author.handle ? <Link href={`/u/${p.author.handle}`} className="text-ink underline underline-offset-4">{p.author.name}</Link> : p.author.name || "a member"}, {day(p.at)}</p>
      {!live && <p role="status">{p.status === "pending" ? "Waiting for a moderator. Only you can see it until then." : p.status === "rejected" ? "A moderator did not accept it. Only you can see it." : "Hidden by a moderator. Only you can see it."}</p>}
      {p.caption && <p className="whitespace-pre-wrap break-words text-ink-soft">{p.caption}</p>}
    </div>
  );
  const tools = (
    <>
      <div className="flex flex-wrap gap-x-6">
        {live && <button type="button" className="btn" aria-pressed={p.liked} onClick={() => void like()}>{p.liked ? "You like this" : "Like the post"}</button>}
        {live && <button type="button" className="btn" aria-pressed={p.saved} onClick={() => void save()}>{p.saved ? "Post saved" : "Save the post"}</button>}
        {live && <button type="button" className="btn" onClick={() => void share(p)}>Copy link</button>}
        {p.mine ? <button type="button" className="btn text-danger" onClick={() => void act(async () => { await api(`/api/posts/${p.id}`, { method: "DELETE" }); onGone(); toast("Post deleted"); })}>Delete the post</button>
          : <button type="button" className="btn" onClick={() => setReport(true)}>Report</button>}
      </div>
      {p.likes > 0 && <p className="text-small text-muted">{p.likes} {p.likes === 1 ? "person likes" : "people like"} this</p>}
      {report && <Report target="post" id={p.id} onDone={() => setReport(false)} />}
    </>
  );
  const talk = live && <Comments post={p} />;
  if (p.kind === "look" && p.outfit) return (
    <div className="grid gap-6">
      {p.image ? <Image unoptimized src={p.image} alt="" width={600} height={800} className="h-auto w-full" /> : <LookPicture look={p.outfit} className="h-80 w-full" />}
      {about}
      <LookSheet look={p.outfit} source={{ kind: "shared", id: p.id }} onOpen={onOpen}>{tools}{talk}</LookSheet>
    </div>
  );
  const total = p.options.reduce((n, o) => n + (o.votes ?? 0), 0);
  return (
    <div className="grid gap-6">
      {about}
      <ul className="grid grid-cols-2 gap-x-5 gap-y-8">
        {p.options.map((o) => <li key={o.id}><button type="button" className="w-full text-left disabled:cursor-default" disabled={!live || closed} aria-pressed={p.myVote === o.id} onClick={() => void act(async () => onChange(await api<Post>(`/api/posts/${p.id}/vote`, { method: "PUT", json: { optionId: o.id } })))}>
          <LookPicture look={o.outfit} className="aspect-[3/4] w-full" /><span className={`block pt-2 ${p.myVote === o.id ? "underline underline-offset-4" : ""}`}>{o.label}</span>{o.votes !== null && <span className="text-small text-muted">{o.votes} of {total}</span>}</button>
          <button type="button" className="btn text-small" onClick={() => onOpen(o.outfit)}>See the pieces</button></li>)}
      </ul>
      <p className="text-small text-muted">{closed ? "The poll has closed." : p.myVote || p.mine ? "" : "Pick one to see the votes."} {p.closesAt && !closed && `Open until ${day(p.closesAt)}.`}</p>
      {tools}{talk}
    </div>
  );
}

async function share(p: Post) {
  try { await navigator.clipboard.writeText(`${location.origin}/discover?post=${p.id}`); toast("Link copied"); }
  catch { toast("The link could not be copied.", { tone: "error" }); }
}
