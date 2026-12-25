"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useState } from "react";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import { STARTER_LOOKS } from "@/data/looks";
import { api, useAccount } from "@/lib/sync";
import { useHydrated, useLibrary } from "@/state";
import { OpenedSheet, PostColumn, type Opened } from "./PostColumn";
import { say, usePosts, type Feed, type Post } from "./posts";

const FEEDS: { id: Feed; name: string }[] = [{ id: "recent", name: "Newest" }, { id: "following", name: "Following" }, { id: "saved", name: "Saved" }, { id: "mine", name: "Yours" }];
const EMPTY: Record<Feed, string> = {
  recent: "No one has shared a look yet. To be the first, open the menu beside one of yours in the lookbook.", following: "Nothing new from people you follow.",
  saved: "You have not saved a post yet.", mine: "You have not shared a look yet. Open the menu beside one in the lookbook.",
};

export function Discover() {
  const ready = useHydrated();
  return <main aria-busy={!ready} className="min-h-dvh pb-32 pt-[calc(24px+var(--safe-top))] md:pt-28"><h1 className="px-gutter font-display text-title md:sr-only">Discover</h1>{ready && <Suspense fallback={null}><Pages /></Suspense>}</main>;
}

function Pages() {
  const wanted = useSearchParams().get("post"), account = useAccount();
  const dismissed = useLibrary((s) => s.dismissed);
  const [feed, setFeed] = useState<Feed>("recent");
  const [open, setOpen] = useState<Opened>(null);
  useLayoutEffect(() => () => setOpen(null), []);
  const social = account.status === "guest" || account.status === "signed-in", signedIn = account.status === "signed-in";
  const list = usePosts(signedIn ? feed : "recent", social);
  useEffect(() => {
    if (!wanted || !social || !/^[0-9a-f-]{36}$/i.test(wanted)) return;
    const abort = new AbortController();
    api<Post>(`/api/posts/${wanted}`, { signal: abort.signal }).then((post) => setOpen({ post }), (e: unknown) => { if (!abort.signal.aborted) toast(say(e), { tone: "error" }); });
    return () => abort.abort();
  }, [wanted, social]);
  const looks = STARTER_LOOKS.filter((l) => !dismissed.some((e) => e.lookId === l.id)), [lead, ...rest] = looks;
  return (
    <>
      {lead && (
        <button type="button" onClick={() => setOpen({ look: lead })} className="grid w-full items-end gap-6 px-gutter pt-6 text-left md:grid-cols-[3fr_2fr] md:pt-0">
          <LookPicture look={lead} sizes="60vw" className="h-[62dvh] w-full md:aspect-[3/4] md:w-auto md:justify-self-start" />
          <span className="grid gap-3 md:pb-10"><span className="text-small text-muted">From FORME</span><span className="font-display text-display">{lead.name}</span><span className="max-w-sm text-ink-soft">{lead.note}</span></span>
        </button>
      )}
      {/* Pages of a magazine: a narrow and a wide figure take turns. */}
      <ul className="grid grid-cols-2 gap-x-5 gap-y-14 px-gutter pt-20 md:grid-cols-12 md:gap-x-10 md:gap-y-24">
        {rest.map((l, i) => (
          <li key={l.id} className={["md:col-span-4", "md:col-span-5 md:col-start-7 md:pt-24", "md:col-span-3 md:col-start-2", "md:col-span-5 md:col-start-6"][i % 4]}>
            <button type="button" className="w-full text-left" onClick={() => setOpen({ look: l })}><LookPicture look={l} sizes="(max-width: 767px) 50vw, 40vw" className="aspect-[3/4] w-full" /><span className="block pt-3 text-lead">{l.name}</span><span className="block max-w-xs text-small text-ink-soft max-md:hidden">{l.note}</span></button>
          </li>
        ))}
      </ul>
      <section className="px-gutter pt-28">
        <h2 className="font-display text-title">From people</h2>
        {!social ? <p className="pt-3 text-ink-soft">{account.status === "unavailable" ? "Sharing between people is not set up on this server." : account.status === "offline" ? "No connection, so only FORME's own looks are here." : ""}</p> : <>
          {signedIn && <div role="group" aria-label="Posts" className="flex gap-6">{FEEDS.map((f) => <button key={f.id} type="button" aria-pressed={feed === f.id} onClick={() => setFeed(f.id)} className="btn text-muted aria-pressed:text-ink">{f.name}</button>)}</div>}
          <PostColumn list={list} empty={EMPTY[signedIn ? feed : "recent"]} onOpen={(post) => setOpen({ post })} />
        </>}
      </section>
      <OpenedSheet open={open} setOpen={setOpen} list={list} />
    </>
  );
}
