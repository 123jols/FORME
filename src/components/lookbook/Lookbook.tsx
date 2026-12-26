"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { MobileTop } from "@/components/shell/Nav";
import { Dialog } from "@/components/ui/Dialog";
import type { Collection, Outfit, SavedLook } from "@/contracts";
import { COLLECTION_NAMES, STARTER_COLLECTIONS } from "@/data/collections";
import { STARTER_LOOKS } from "@/data/looks";
import { lookNumber } from "@/lib/outfit";
import { findLook, useHydrated, useLibrary, useStudio } from "@/state";
import { CollectionHead } from "./CollectionHead";
import { isSaved, LookMenu } from "./LookMenu";
import { LookPicture } from "./LookPicture";

type Look = Outfit | SavedLook;

export function Lookbook() {
  const ready = useHydrated();
  return (
    <main aria-busy={!ready} className="min-h-dvh px-gutter pb-32 md:pt-28">
      <MobileTop title="Profile" back="/profile" />
      <div className="flex items-start justify-between gap-6 pb-6">
        <h1 className="font-display text-title md:sr-only">Lookbook</h1>
        <div className="ml-auto flex gap-6"><Link href="/calendar" className="btn">Calendar</Link><Link href="/style-dna" className="btn">Style DNA</Link></div>
      </div>
      {ready && <Shelves />}
    </main>
  );
}

function Shelves() {
  const { looks, collections, addCollection } = useLibrary();
  const [open, setOpen] = useState(looks.length ? "saved" : "forme");
  const [naming, setNaming] = useState(false);
  useLayoutEffect(() => () => setNaming(false), []);
  const favorites = looks.filter((l) => l.favorite), pick = (c: Collection) => c.lookIds.flatMap((id) => findLook(looks, id) ?? []);
  const own = collections.find((c) => c.id === open), theirs = STARTER_COLLECTIONS.find((c) => c.id === open);
  const shelves: { id: string; name: string; cover?: Look }[] = [
    { id: "saved", name: "Your looks", cover: looks[0] }, ...(favorites.length ? [{ id: "favorites", name: "Favorites", cover: favorites[0] }] : []),
    ...collections.map((c) => ({ id: c.id, name: c.name, cover: findLook(looks, c.coverLookId ?? c.lookIds[0] ?? "") })),
    { id: "forme", name: "From FORME", cover: STARTER_LOOKS[0] }, ...STARTER_COLLECTIONS.map((c) => ({ id: c.id, name: c.name, cover: findLook(looks, c.coverLookId ?? "") })),
  ];
  const known = shelves.some((s) => s.id === open) ? open : "saved";
  const shown: Look[] = own ? pick(own) : theirs ? pick(theirs) : known === "favorites" ? favorites : known === "forme" ? STARTER_LOOKS : looks;

  return (
    <>
      <nav aria-label="Collections" className="-mx-gutter flex gap-7 overflow-x-auto px-gutter pb-12 [scrollbar-width:none] md:pb-16">
        {shelves.map((s) => (
          <button key={s.id} type="button" data-testid={`collection-${s.id}`} aria-pressed={known === s.id} onClick={() => setOpen(s.id)} className="group grid w-24 shrink-0 content-start gap-2 text-left">
            {s.cover ? <LookPicture look={s.cover} sizes="96px" className="h-32 w-24" /> : <span className="block h-32 w-24 border border-line" />}
            <span className="text-small text-muted underline decoration-transparent underline-offset-4 group-aria-pressed:text-ink group-aria-pressed:decoration-current">{s.name}</span>
          </button>
        ))}
        <button type="button" data-testid="collection-new" className="btn shrink-0 self-start" onClick={() => setNaming(true)}>New collection</button>
      </nav>
      <CollectionHead key={known} name={shelves.find((s) => s.id === known)?.name ?? ""} note={(own ?? theirs)?.note} own={own} lineUp={shown.length > 1 ? (own ?? theirs)?.id ?? "all" : null} onGone={() => setOpen("saved")} />
      {shown.length ? <Figures looks={shown} inside={own} /> : (
        <p className="max-w-sm pt-10 text-lead text-ink-soft">{own ? "Nothing here yet. Open the menu beside any look and choose this collection." : "No looks saved yet. Dress the mannequin, then press Save look."}</p>
      )}
      <Dialog open={naming} onClose={() => setNaming(false)} title="New collection">
        <NewCollection used={collections.map((c) => c.name)} onDone={(name) => { setOpen(addCollection(name).id); setNaming(false); }} />
      </Dialog>
    </>
  );
}

/** Figures standing beside each other on one ground, every second one a step lower. */
function Figures({ looks, inside }: { looks: Look[]; inside?: Collection }) {
  const router = useRouter();
  const { patchLook, moveInCollection } = useLibrary();
  const [drag, setDrag] = useState<number | null>(null);
  return (
    <ol className="grid grid-cols-2 gap-x-4 gap-y-12 pt-10 md:grid-cols-3 md:gap-x-10 xl:grid-cols-4">
      {looks.map((l, i) => (
        <li key={l.id} className={`${i % 2 ? "pt-10 md:pt-0" : ""} md:[&:nth-child(3n+2)]:pt-16 xl:[&:nth-child(3n+2)]:pt-0 xl:[&:nth-child(even)]:pt-16 ${drag === i ? "opacity-40" : ""}`}
          draggable={!!inside} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag(i); }} onDragEnd={() => setDrag(null)}
          onDragOver={(e) => { if (drag !== null) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (inside && drag !== null) moveInCollection(inside.id, inside.lookIds.indexOf(looks[drag].id), inside.lookIds.indexOf(l.id)); setDrag(null); }}>
          <button type="button" data-testid={isSaved(l) ? `saved-outfit-${l.id}` : `starter-outfit-${l.id}`} aria-label={`Open ${l.name}`} className="block w-full" onClick={() => { useStudio.getState().load(l); router.push("/studio"); }}>
            <LookPicture look={l} className="aspect-[3/4] w-full" />
          </button>
          <div className="flex items-start gap-1 pt-2">
            <p className="grid min-w-0 flex-1"><span className="text-small text-muted">Look {lookNumber(l.number)}</span><span className="truncate">{l.name}</span></p>
            {isSaved(l) && <button type="button" className="btn max-md:hidden" aria-pressed={l.favorite} onClick={() => patchLook(l.id, { favorite: !l.favorite })}>Favorite</button>}
            <LookMenu look={l} inside={inside} at={inside ? inside.lookIds.indexOf(l.id) : i} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function NewCollection({ used, onDone }: { used: string[]; onDone(name: string): void }) {
  const [name, setName] = useState("");
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onDone(name); }}>
      <label className="text-small text-ink-soft">Name<input autoFocus className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="flex flex-wrap gap-x-5">{COLLECTION_NAMES.filter((n) => !used.includes(n)).map((n) => <button key={n} type="button" className="btn text-muted" onClick={() => setName(n)}>{n}</button>)}</div>
      <button type="submit" className="btn btn-solid justify-self-start" disabled={!name.trim()}>Make collection</button>
    </form>
  );
}
