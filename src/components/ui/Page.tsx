"use client";
import type { ReactNode } from "react";
import { MobileTop } from "@/components/shell/Nav";
import { useHydrated } from "@/state";

/** Frame of a plain page: title, one line of actions, and content once saved data is there. */
export function Page({ title, back = "/", actions, children }: { title: string; /** null: one of the five main pages, which have no way back. */ back?: string | null; actions?: ReactNode; children: ReactNode }) {
  const ready = useHydrated();
  return (
    <main aria-busy={!ready} className="min-h-dvh px-gutter pb-32 md:pt-28">
      {back === null ? <div className="h-6 md:hidden" /> : <MobileTop title="" back={back} />}
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pb-8 max-md:pt-4">
        <h1 className="font-display text-display">{title}</h1>
        {ready && actions && <div className="flex flex-wrap gap-x-6">{actions}</div>}
      </header>
      {ready && children}
    </main>
  );
}
