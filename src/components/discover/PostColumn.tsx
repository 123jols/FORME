"use client";
import Image from "next/image";
import { useState } from "react";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import { Dialog } from "@/components/ui/Dialog";
import type { Outfit } from "@/contracts";
import { LookSheet } from "./LookSheet";
import { PostSheet } from "./PostSheet";
import { say, type Post, type usePosts } from "./posts";

/** What a sheet can show: a look on its own, or a post. */
export type Opened = { look: Outfit } | { post: Post } | null;
export function OpenedSheet({ open, setOpen, list }: { open: Opened; setOpen(o: Opened): void; list: ReturnType<typeof usePosts> }) {
  return (
    <Dialog open={!!open} onClose={() => setOpen(null)} title={!open ? "" : "post" in open ? open.post.title : open.look.name}>
      {open && ("post" in open
        ? <PostSheet key={open.post.id} post={open.post} onOpen={(look) => setOpen({ look })} onChange={(post) => { setOpen({ post }); list.put(post); }} onGone={() => { list.drop((p) => p.id === open.post.id); setOpen(null); }} />
        : <LookSheet key={open.look.id} look={open.look} source={open.look.id.startsWith("starter-") ? { kind: "starter", id: open.look.id } : { kind: "shared", id: open.look.id }} onOpen={(look) => setOpen({ look })} />)}
    </Dialog>
  );
}

function Picture({ post: p }: { post: Post }) {
  if (p.image) return <Image unoptimized src={p.image} alt="" width={720} height={960} className="max-h-[80dvh] w-full object-contain object-left" />;
  if (p.outfit) return <LookPicture look={p.outfit} className="aspect-[4/5] max-h-[80dvh] w-full" />;
  return <span className="flex gap-4">{p.options.map((o) => <LookPicture key={o.id} look={o.outfit} className="aspect-[2/5] max-h-[70dvh] min-w-0 flex-1" />)}</span>;
}

/** One post at a time, the picture changing sides. */
export function PostColumn({ list, empty, author = true, onOpen }: { list: ReturnType<typeof usePosts>; empty: string; author?: boolean; onOpen(p: Post): void }) {
  const [busy, setBusy] = useState(false);
  if (list.loading) return <p role="status" className="pt-3 text-ink-soft">Looking for posts</p>;
  if (list.error) return <p role="alert" className="pt-3 text-ink-soft">{list.error} <button type="button" className="btn ml-3" onClick={list.reload}>Try again</button></p>;
  if (!list.posts.length) return <p className="max-w-md pt-3 text-ink-soft">{empty}</p>;
  const more = async () => { setBusy(true); try { await list.more(); } catch (e) { toast(say(e), { tone: "error" }); } finally { setBusy(false); } };
  return (
    <>
      <ul className="grid gap-16 pt-10 md:gap-28">{list.posts.map((p, i) => (
        <li key={p.id}><button type="button" onClick={() => onOpen(p)} className="grid w-full items-end gap-4 text-left md:grid-cols-12 md:gap-10">
          <span className={`block md:col-span-6 ${i % 2 ? "md:order-2 md:col-start-7" : ""}`}><Picture post={p} /></span>
          <span className={`grid gap-1 md:col-span-4 md:pb-8 ${i % 2 ? "md:col-start-2" : ""}`}>
            <span className="break-words font-display text-title">{p.title}</span>
            {p.caption && <span className="line-clamp-3 break-words text-ink-soft">{p.caption}</span>}
            <span className="text-small text-muted">{[p.kind === "poll" && "Poll", author && (p.mine ? "Yours" : p.author.name), p.status !== "approved" && (p.status === "pending" ? "waiting for review" : "not public")].filter(Boolean).join(", ")}</span>
          </span></button></li>))}
      </ul>
      {list.next && <button type="button" className="btn mt-10" disabled={busy} onClick={() => void more()}>Show more</button>}
    </>
  );
}
