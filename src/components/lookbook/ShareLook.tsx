"use client";
import Link from "next/link";
import { useState } from "react";
import { say } from "@/components/discover/posts";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import type { Outfit, SavedLook } from "@/contracts";
import { api, ApiError } from "@/lib/sync";
import { useBlobUrl, useLibrary } from "@/state";
import { PrivateLink } from "./PrivateLink";
import { ShareGate } from "./ShareGate";

type Way = "link" | "post" | "poll";
const WAYS = [{ id: "link", name: "Private link" }, { id: "post", name: "Post" }, { id: "poll", name: "Poll" }] as const;
const OPEN = [{ id: "1", name: "1 day" }, { id: "7", name: "1 week" }, { id: "0", name: "No end" }] as const;

/** What leaves the browser: the clothes and nothing about their owner. The server filters again. */
function bare(l: Outfit): Outfit {
  return { id: l.id, number: l.number, name: l.name, pose: l.pose, appearance: l.appearance, tags: l.tags, occasions: l.occasions, createdAt: l.createdAt, updatedAt: l.updatedAt,
    items: l.items.map((i) => { const c = { ...i }; delete c.size; delete c.closetItemId; return c; }) };
}

export function ShareLook({ look, onDone }: { look: SavedLook; onDone(): void }) {
  const [way, setWay] = useState<Way>("link");
  return (
    <ShareGate><div className="grid gap-5">
      <Choice hideLabel label="How to share" options={WAYS} value={way} onChange={(v) => setWay(v)} />
      {way === "link" ? <PrivateLink kind="look" id={look.id} onDone={onDone} /> : <PostForm key={way} poll={way === "poll"} look={look} onDone={onDone} />}
    </div></ShareGate>
  );
}

function PostForm({ poll, look, onDone }: { poll: boolean; look: SavedLook; onDone(): void }) {
  const looks = useLibrary((s) => s.looks);
  const [title, setTitle] = useState(poll ? "" : look.name), [caption, setCaption] = useState("");
  const [others, setOthers] = useState<string[]>([]), [days, setDays] = useState<(typeof OPEN)[number]["id"]>("7"), [picture, setPicture] = useState(false);
  const [error, setError] = useState<{ text: string; profile: boolean } | null>(null), [busy, setBusy] = useState(false);
  const thumb = useBlobUrl(poll ? undefined : look.thumb);
  const candidates = looks.filter((l) => l.id !== look.id);
  const send = async () => {
    setBusy(true); setError(null);
    try {
      const image = picture && thumb ? await (await fetch(thumb)).blob() : undefined;
      const mediaId = image && (await api<{ id: string }>("/api/uploads?kind=post", { body: image })).id;
      const what = poll
        ? { kind: "poll", options: [look, ...looks.filter((l) => others.includes(l.id))].map((l) => ({ label: l.name.slice(0, 60), outfit: bare(l) })), ...(days === "0" ? {} : { closesAt: new Date(Date.now() + Number(days) * 86_400_000).toISOString() }) }
        : { kind: "look", lookId: look.id, outfit: bare(look), mediaId };
      await api("/api/posts", { json: { ...what, title: title.trim(), caption: caption.trim() } });
      toast("Sent. It appears in Discover once a moderator has approved it."); onDone();
    } catch (e) { setError({ text: say(e), profile: e instanceof ApiError && e.code === "profile_private" }); } finally { setBusy(false); }
  };
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label className="text-small text-ink-soft">{poll ? "Question" : "Title"}<input className="field" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="text-small text-ink-soft">Text<textarea className="field" rows={3} maxLength={1000} value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
      {thumb && <label className="flex min-h-hit items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-[var(--ink)]" checked={picture} onChange={(e) => setPicture(e.target.checked)} />Add the studio picture. It shows the mannequin in the shape you gave it.</label>}
      {poll && <fieldset><legend className="text-small text-muted">Against one to three other looks</legend>{candidates.length ? candidates.map((l) => (
        <label key={l.id} className="flex min-h-hit items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-[var(--ink)]" checked={others.includes(l.id)} disabled={!others.includes(l.id) && others.length >= 3} onChange={(e) => setOthers(e.target.checked ? [...others, l.id] : others.filter((x) => x !== l.id))} />{l.name}</label>)) : <p className="text-ink-soft">Save another look first.</p>}</fieldset>}
      {poll && <Choice label="Open for" options={OPEN} value={days} onChange={(v) => setDays(v)} />}
      <p className="text-small text-muted">Your notes, sizes, body and closet are never included. A moderator looks at it before others can see it.</p>
      {error && <p role="alert" className="text-small text-danger">{error.text} {error.profile && <Link href="/profile" className="underline underline-offset-4">Open your profile</Link>}</p>}
      <button type="submit" className="btn btn-solid justify-self-start" disabled={busy || !title.trim() || (poll && !others.length)}>{busy ? "One moment" : poll ? "Start the poll" : "Post it"}</button>
    </form>
  );
}
