"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { Page } from "@/components/ui/Page";
import type { Outfit } from "@/contracts";
import { STARTER_LOOKS } from "@/data/looks";
import { api } from "@/lib/sync";
import { useStudio } from "@/state";
import { say } from "./posts";

/** `privatePieces`: how many pieces stayed behind because they are made from the sharer's own photos. */
type SharedLook = Outfit & { privatePieces?: number };
type Answer = { expiresAt: string } & ({ kind: "look"; look: SharedLook } | { kind: "collection"; name: string; looks: (SharedLook | { id: string })[] });

/** What a private link shows. */
export function Shared({ token }: { token: string }) {
  const router = useRouter();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    api<Answer>(`/api/shared/${encodeURIComponent(token)}`, { signal: abort.signal }).then(setAnswer, (e: unknown) => { if (!abort.signal.aborted) setError(say(e)); });
    return () => abort.abort();
  }, [token]);
  const looks = !answer ? [] : (answer.kind === "look" ? [answer.look] : answer.looks).flatMap((l): SharedLook[] | SharedLook => ("items" in l ? l : STARTER_LOOKS.find((s) => s.id === l.id)) ?? []);
  return (
    <Page title={!answer ? "Shared with you" : answer.kind === "look" ? answer.look.name : answer.name}>
      {error ? <p role="alert" className="text-lead text-ink-soft">{error}</p> : !answer ? <p role="status" className="text-ink-soft">Opening the link</p> : <>
        <p className="pb-8 text-small text-muted">This link works until {new Date(answer.expiresAt).toLocaleDateString("en", { day: "numeric", month: "long" })}.</p>
        <ul className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">{looks.map((l) => <li key={l.id}><LookPicture look={l} className="aspect-[3/4] w-full" /><span className="flex items-center justify-between gap-4 pt-2"><span>{l.name}</span><button type="button" className="btn" onClick={() => { useStudio.getState().load(l, { kind: "shared", id: l.id }); router.push("/studio"); }}>Try it on</button></span>{!!l.privatePieces && <p data-testid="private-pieces" className="text-small text-muted">{l.privatePieces === 1 ? "One piece is" : `${l.privatePieces} pieces are`} left out, because photos stay with the person who shared this.</p>}</li>)}</ul>
      </>}
    </Page>
  );
}
