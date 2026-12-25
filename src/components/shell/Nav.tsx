"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, Wordmark } from "@/components/brand";
import { useFitCheck } from "@/components/studio/fit-check";
import { useOpened } from "@/motion/use-opening";
import { usePhone } from "@/components/ui/use-phone";
import { activeMain, MAIN, type MainId } from "./routes";

const current = (path: string, id: MainId) => (activeMain(path) === id ? "page" as const : undefined);
/** Away during the opening and while a Fit Check turns. */
function useStudioShown() { const opened = useOpened(), checking = useFitCheck((f) => f.phase !== "off"); return opened && !checking; }
const isHidden = (path: string) => path === "/stage-lab";

export function DesktopNav() {
  const phone = usePhone();
  const path = usePathname();
  const hidden = isHidden(path), opened = useStudioShown();
  if (hidden) return null;
  return (
    <header inert={!opened} className={`${opened ? "" : "opacity-0"} transition-opacity duration-300 pointer-events-none fixed inset-x-0 top-0 z-chrome hidden h-bar grid-cols-[1fr_auto_1fr] items-center px-gutter md:grid [&_a]:pointer-events-auto`}>
      <Link href="/" aria-label="FORME, open the studio" className="flex min-h-hit items-center justify-self-start"><Wordmark height={17} /></Link>
      <nav aria-label="Main" className="flex gap-8">
        {MAIN.map((d) => <Link key={d.id} href={d.href} data-testid={phone ? undefined : `open-${d.id}`} aria-current={current(path, d.id)} className="btn">{d.label}</Link>)}
      </nav>
      <div className="flex gap-7 justify-self-end">
        <Link href="/import" data-testid={phone ? undefined : "open-import"} aria-current={path === "/import" ? "page" : undefined} className="btn">Import fit</Link>
      </div>
    </header>
  );
}

export function MobileNav() {
  const phone = usePhone();
  const path = usePathname();
  const hidden = isHidden(path), opened = useStudioShown();
  if (hidden) return null;
  return (
    <nav aria-label="Main" inert={!opened} className={`${opened ? "" : "opacity-0"} transition-opacity duration-300 fixed inset-x-0 bottom-0 z-chrome flex bg-paper pb-[var(--safe-bottom)] rule-t md:hidden`}>
      {MAIN.map((d) => (
        <Link key={d.id} href={d.href} data-testid={phone ? `open-${d.id}` : undefined} aria-current={current(path, d.id)} className="btn min-h-12 flex-1 text-muted aria-[current]:text-ink">{d.label}</Link>
      ))}
    </nav>
  );
}

/** Compact bar for every page on a phone except the studio, which has its own. */
export function MobileTop({ title, back = "/" }: { title: string; back?: string }) {
  return (
    <div className="flex h-14 items-center gap-1 pt-[var(--safe-top)] md:hidden">
      <Link href={back} aria-label="Back" className="-ml-3 grid size-11 place-items-center"><Icon name="back" /></Link>
      <span className="text-small">{title}</span>
    </div>
  );
}
