"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Page } from "@/components/ui/Page";
import { isOwned, isSample } from "@/lib/owned";
import { refreshAccount, useAccount } from "@/lib/sync";
import { useLibrary } from "@/state";
import { linkResult, type LinkResult } from "./link-result";
import { DataQuestion, NewPassword, SignIn, SignOutButton, SyncStatus } from "./Account";
import { Notices } from "./Notices";
import { PublicProfile } from "./PublicProfile";

interface Place { href: string; name: string; about: string }
const PLACES: Place[] = [
  { href: "/lookbook", name: "Lookbook", about: "Looks you saved, and collections" }, { href: "/wishlist", name: "Wishlist", about: "Clothes you want, with their real prices" }, { href: "/calendar", name: "Calendar", about: "What you planned and wore" },
  { href: "/body", name: "Measurements", about: "The body of your mannequin" }, { href: "/style-dna", name: "Style DNA", about: "Colors, cuts and pairings you return to" }, { href: "/settings", name: "Settings", about: "Units, motion, weather, privacy and data" },
];
const MODERATION: Place = { href: "/moderation", name: "Moderation", about: "Posts, comments and profiles waiting for review" };

function LinkNote({ result, onNewLink }: { result: LinkResult; onNewLink?(): void }) {
  return <div className="grid max-w-md justify-items-start gap-2"><p role={result.bad ? "alert" : "status"}>{result.text}</p>{result.step === "sign-out" ? <SignOutButton /> : result.step === "new-link" && onNewLink && <button type="button" className="btn" onClick={onNewLink}>Send me a new link</button>}</div>;
}
export function Profile() { return <Page title="Profile" back={null}><Suspense fallback={null}><Contents /></Suspense></Page>; }

function Contents() {
  const { status, user, message, question } = useAccount();
  const link = useSearchParams().get("link"), router = useRouter(), path = usePathname();
  const { looks, closet, collections } = useLibrary();
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
  const [ask, setAsk] = useState(false), result = linkResult(link, status === "signed-in");
  let account: ReactNode;
  if (status === "signed-in" && user) account = user.recovering
    ? <div className="grid content-start gap-5"><h2 className="font-display text-title">Choose a new password</h2><NewPassword recovering onDone={() => router.replace(path)} /></div>
    : <div className="grid content-start gap-12">
        {result && <LinkNote result={result} />}
        <DataQuestion />
        <section className="grid gap-1"><p>{user.email}</p><SyncStatus /><div><SignOutButton /></div></section>
        {!question && <>
          <section className="grid gap-3"><h2 className="font-display text-title">Public profile</h2><PublicProfile key={user.id} /></section>
          <section className="grid gap-3"><h2 className="font-display text-title">Notifications</h2><Notices key={user.id} /></section></>}
      </div>;
  else if (status === "guest") account = <div className="grid content-start gap-6">{result && <LinkNote result={result} onNewLink={() => setAsk(true)} />}{message && <p role="status">{message}</p>}<SignIn key={String(ask)} start={ask ? "reset" : "in"} /></div>;
  else if (status === "unknown") account = <p role="status" className="text-ink-soft">Checking your account</p>;
  else account = (
    <div className="grid max-w-md content-start gap-3"><h2 className="font-display text-title">On this device</h2>
      <p className="text-ink-soft">{status === "offline" ? "The server cannot be reached. Everything you make is kept in this browser." : message ?? "This server has no accounts. Everything you make is kept in this browser."}</p>
      {status === "offline" && <button type="button" className="btn justify-self-start" onClick={() => void refreshAccount()}>Try again</button>}
    </div>
  );
  return (
    <div className="grid gap-16 md:grid-cols-[3fr_2fr] md:gap-24">
      {account}
      <nav aria-label="Your pages" className={question || link ? "" : "max-md:order-first"}>
        <p className="pb-4 text-small text-muted">{n(looks.length, "look")}, {n(closet.filter((c) => isOwned(c) && !isSample(c)).length, "closet piece")}, {n(collections.length, "collection")}</p>
        <ul>{(user?.moderator ? [...PLACES, MODERATION] : PLACES).map((p) => <li key={p.href} className="border-t border-line"><Link href={p.href} className="block py-4"><span className="block text-lead">{p.name}</span><span className="text-small text-ink-soft">{p.about}</span></Link></li>)}</ul>
      </nav>
    </div>
  );
}
