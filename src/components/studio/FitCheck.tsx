"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveFitUrl } from "@/components/my-wardrobe/SaveRoute";
import { toast } from "@/components/shell/toast";
import { usePhone } from "@/components/ui/use-phone";
import { fitCheck } from "@/lib/fit-check";
import { localDay } from "@/lib/id";
import { formatPHP } from "@/lib/units";
import { useGarments, useLibrary, useStudio } from "@/state";
import { useWishlist } from "@/state/shop";
import { saveLook } from "./actions";
import { endFitCheck, useFitCheck, useTurn } from "./fit-check";
import { LookCaption } from "./LookCaption";

const today = new Intl.DateTimeFormat("en-PH", { weekday: "long", day: "numeric", month: "long" });
const STATE = { owned: "Yours", test: "Test piece", wanted: "On your list", missing: "Not yours yet" } as const;

/** One slow turn without the interface, then what the outfit is made of and what is still open. */
export function FitCheck() {
  const phone = usePhone(), phase = useFitCheck((s) => s.phase);
  const { byId } = useGarments(), outfit = useStudio((s) => s.outfit), closet = useLibrary((s) => s.closet), wishes = useWishlist(), logWear = useLibrary((s) => s.logWear), removeWear = useLibrary((s) => s.removeWear);
  const sum = useMemo(() => fitCheck(outfit, byId, closet, wishes), [outfit, byId, closet, wishes]);
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLElement>(null), veil = useRef<HTMLDivElement>(null), title = useRef<HTMLDivElement>(null);
  useTurn(box, veil);
  const shown = phase === "summary";
  useEffect(() => { if (shown) title.current?.focus({ preventScroll: true }); }, [shown]);
  useEffect(() => {
    if (!box.current) return;
    const el = box.current, ro = new ResizeObserver(() => useFitCheck.setState({ foot: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const wear = () => { const e = logWear({ outfit }); toast(`${outfit.name} is logged for today`, { action: { label: "Undo", run: () => removeWear(e.id) } }); endFitCheck(); };
  const buy = sum.toBuy;
  return (
    <div onKeyDown={(e) => { if (e.key === "Escape") endFitCheck(); }}>
      <div ref={veil} aria-hidden className="pointer-events-none fixed inset-0 z-stage bg-paper" style={{ opacity: 0 }} />
      <p role="status" className="sr-only">{shown ? "" : "Fit Check. The mannequin makes one full turn. Press any key to see the summary."}</p>
      <aside ref={box} data-testid="fit-check" data-phase={phase} aria-label="Fit Check" inert={!shown} style={{ opacity: 0 }}
        className={phone ? "fixed inset-x-0 bottom-0 z-panel max-h-[52dvh] overflow-y-auto overscroll-contain bg-paper px-4 pb-[calc(12px+var(--safe-bottom))] pt-4" : "fixed bottom-[104px] right-gutter top-[104px] z-panel flex w-[312px] flex-col justify-between gap-6 border-l border-line pl-7"}>
        <div className="grid min-h-0 content-start gap-4 md:-mr-2 md:gap-6 md:overflow-y-auto md:pr-2">
          <div ref={title} tabIndex={-1} className="outline-none"><LookCaption number={outfit.number} name={outfit.name} /></div>
          <ul className="grid gap-2 md:gap-5">{sum.pieces.map((p) => (
            <li key={p.garmentId} data-state={p.state} className="flex items-baseline justify-between gap-4"><span>{p.name}{p.color && <span className="block text-small text-muted">{p.color}</span>}</span>
              <span className={`shrink-0 text-small ${p.state === "owned" ? "" : "text-muted"}`}>{STATE[p.state]}{p.pricePHP !== undefined && p.state !== "owned" ? `, ${formatPHP(p.pricePHP)}` : ""}</span></li>
          ))}</ul>
          {(buy.count > 0 || sum.notes.length > 0) && <div className="grid gap-1.5 border-t border-line pt-4 text-small text-ink-soft">
            {buy.count > 0 && <p>{buy.knownPHP > 0 ? `${formatPHP(buy.knownPHP)} still to buy${buy.unknown ? `, and ${buy.unknown} without a known price` : ""}` : `${buy.count} still to buy, ${buy.count === 1 ? "price" : "prices"} not known`}</p>}
            {sum.notes.map((n) => <p key={n}>{n}</p>)}
          </div>}
        </div>
        <div className="pt-3 md:pt-0">
          {asking ? <div className="grid gap-1"><p>Log this outfit for {today.format(new Date(`${localDay()}T12:00`))}?</p>
            <div className="flex gap-x-5"><button type="button" autoFocus data-testid="fit-wear-yes" className="btn btn-solid" onClick={wear}>Yes, I wear it</button><button type="button" className="btn" onClick={() => setAsking(false)}>Not yet</button></div></div>
            : <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <button type="button" data-testid="fit-wear" className="btn btn-solid" onClick={() => setAsking(true)}>Wear today</button>
              <button type="button" data-testid="fit-save-look" className="btn" onClick={() => void saveLook()}>Save</button>
              <button type="button" data-testid="fit-change" className="btn" onClick={endFitCheck}>Change something</button>
              {buy.count > 0 && <Link href={saveFitUrl()} className="btn text-muted" onClick={endFitCheck}>Save fit to my wardrobe</Link>}
            </div>}
        </div>
      </aside>
    </div>
  );
}
