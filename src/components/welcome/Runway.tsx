"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, Wordmark } from "@/components/brand";
import { RUNWAY } from "@/data/runway";
import { applyTint, createPlayer, getStartedLine, openingLine, placeAt, runwayLayout, skipOnInput, useRunway, useRunwayGestures, type Place } from "@/motion/runway";
import { prefersReducedMotion } from "@/motion/use-reduced-motion";
import { pictureUrl, type Kind, type Pictures } from "./pictures";
import type { Screen } from "./screen";

let opened = false;

export interface RunwayProps {
  screen: Screen; start: number; /** null: not drawn yet. Then the live mannequin of the studio stands here alone, in the look that was chosen. */ pictures: Pictures | null; /** Turns by itself until somebody touches it. */ firstVisit: boolean;
  /** Get Started or Sign in was pressed: the runway leaves and shows the live studio behind it, then calls onGone. */ leaving: boolean; onGone(): void;
  onFront(index: number): void; onStart(): void; onSignIn(): void; onGuest(): void;
}
export function Runway({ screen, start, pictures, firstVisit, leaving, onGone, onFront, onStart, onSignIn, onGuest }: RunwayProps) {
  const desk = screen.kind === "desktop", phone = screen.kind === "phone", low = phone && screen.height < 700, G = screen.gutter;
  const layout = useMemo(() => runwayLayout({ width: screen.width, height: screen.height, safeTop: screen.safeTop, safeBottom: screen.safeBottom, columnRight: desk ? G + 360 : undefined }), [screen, desk, G]);
  const { runway, front, resting, idle } = useRunway({ layout, start });
  const root = useRef<HTMLDivElement>(null), word = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), track = useRef<HTMLSpanElement>(null), figures = useRef<(HTMLDivElement | null)[]>([]);
  const places = useRef<Place[]>([]), look = RUNWAY[front], [near, setNear] = useState(false);

  useEffect(() => { onFront(front); }, [front, onFront]);
  // Neighbours first, then the others: the front one is wanted at once.
  useEffect(() => { const t = setTimeout(() => setNear(true), 900); return () => clearTimeout(t); }, []);

  useEffect(() => runway.onFrame((f) => {
    places.current = f.places;
    if (root.current) applyTint(root.current, f.mix);
    if (track.current) track.current.style.transform = `translateX(${(((f.turn % 9) + 9) % 9) * 100}%)`;
    for (const p of f.places) {
      const el = figures.current[p.index];
      if (!el) continue;
      const seen = p.visibility * f.fade;
      el.style.visibility = seen < 0.01 ? "hidden" : "visible";
      if (seen < 0.01) continue;
      el.style.opacity = String(seen); el.style.zIndex = String(Math.round((p.z + 5) * 100));
      el.style.transform = `translate(${p.screenX}px, ${p.screenFeet}px) scale(${p.size})`;
      const far = Math.min(1, Math.max(0, (Math.abs(p.angle) - 54) / 14)), [shade, front, left, right, farLeft, farRight, wall] = el.children as unknown as HTMLElement[];
      const beside = far === 1 ? 0 : p.side, onLeft = p.angle < 0;
      shade.style.opacity = String(p.shadow); front.style.opacity = String(p.side < 1 ? 1 : 0); left.style.opacity = String(onLeft ? beside : 0); right.style.opacity = String(onLeft ? 0 : beside);
      farLeft.style.opacity = String(onLeft ? far : 0); farRight.style.opacity = String(onLeft ? 0 : far); wall.style.opacity = String(p.wall);
      const mask = `url(${pictureUrl(RUNWAY[p.index].id, onLeft ? "far-left" : "far-right")})`;
      // The layer comes a moment after the figure, so the mark of what it shows is kept on the layer itself.
      const paint = wall.firstElementChild as HTMLElement | null;
      if (paint && paint.dataset.mask !== mask) { paint.dataset.mask = mask; paint.style.maskImage = mask; }
    }
  }), [runway]);

  // The callback runs on frames, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [player] = useState(() => createPlayer((v) => {
    runway.setStage({ leave: v.leave ?? 0, near: v.near ?? 1, far: v.far ?? 1 });
    if (word.current) word.current.style.opacity = String(v.word ?? 1);
    if (panel.current) panel.current.style.opacity = String(v.controls ?? 1);
    // The live mannequin already stands behind the picture, so the whole picture may fade while the camera sets off.
    if (root.current) root.current.style.opacity = String((v.light ?? 1) * (1 - Math.min(1, (v.camera ?? 0) * 3)));
  }, { reduced: prefersReducedMotion }));
  useEffect(() => {
    const turns = firstVisit && !!pictures;
    if (opened) { if (turns) runway.startIdle(); return; }
    opened = true;
    player.play(openingLine, () => { if (turns) runway.startIdle(); });
    return skipOnInput(player);
  }, [player, runway, firstVisit, pictures]);
  const gone = useRef(onGone);
  useEffect(() => { gone.current = onGone; }, [onGone]);
  useEffect(() => { if (leaving) player.play(getStartedLine, () => gone.current()); }, [leaving, player]);

  const gestures = useMemo(() => ({ hit: (x: number, y: number) => placeAt(places.current, layout, x, y) }), [layout]);
  const ref = useRunwayGestures(runway, gestures), v = layout.view, foot = phone ? (low ? 176 : 240) : 182;
  const place = (style: React.CSSProperties) => ({ position: "absolute" as const, ...style });
  const selector = (
    <div style={desk ? place({ width: 360, left: v.frontX - 180, bottom: 40 }) : place({ left: G, right: G, bottom: foot + screen.safeBottom })}>
      <p aria-live={resting ? "polite" : "off"} className="pointer-events-none absolute left-0 top-0 flex items-baseline gap-3 leading-none"><span className="measure text-small">{String(look.number).padStart(2, "0")} / 09</span><span key={look.id} className="transition-opacity duration-200 starting:opacity-0">{look.name}</span></p>
      <div className="relative flex h-hit items-stretch">
        <span aria-hidden className="absolute inset-x-0 bottom-2 h-px overflow-visible bg-line-strong"><span ref={track} className="absolute -top-px block h-0.5 bg-ink" style={{ width: `${100 / 9}%` }} /></span>
        {RUNWAY.map((l, i) => <button key={l.id} type="button" aria-label={`Look ${l.number}, ${l.name}`} aria-current={i === front} onClick={() => runway.go(i)} className="flex-1" />)}
        {desk && <><button type="button" aria-label="Previous look" onClick={() => runway.previous()} className="absolute -left-14 bottom-0 grid size-11 place-items-center"><Icon name="back" /></button><button type="button" aria-label="Next look" onClick={() => runway.next()} className="absolute -right-14 bottom-0 grid size-11 rotate-180 place-items-center"><Icon name="back" /></button></>}
      </div>
    </div>
  );
  const links = <><button type="button" data-testid="welcome-sign-in" className="btn text-small" onClick={onSignIn}>{phone ? "" : "Already have an account? "}<span className="underline">Sign in</span></button><button type="button" data-testid="welcome-guest" className="btn text-small" onClick={onGuest}>Explore as guest</button></>;
  const say = <><h1 className={`font-display ${low ? "text-[24px] leading-tight" : "text-headline"}`}>Your style.{low ? " " : <br />}<span className="whitespace-nowrap">Your proportions.</span></h1>{!low && <p className="pt-2 text-small text-ink-soft md:pt-4 md:text-body">Build your mannequin and try on your wardrobe.</p>}</>;
  const go = <button type="button" data-testid="get-started" className="btn btn-solid h-cta w-full" onClick={onStart}>Get Started</button>;
  const share = Math.round(((v.feet - 0.36 * 1.72 * v.ppm) / screen.height) * 100);

  return (
    <div ref={root} data-testid="runway" inert={leaving} className="fixed inset-0 z-chrome overflow-hidden" style={pictures ? { background: `linear-gradient(to bottom, var(--runway-wall) ${share}%, var(--runway-floor) ${Math.round((v.feet / screen.height) * 100)}%)` } : undefined}>
      {/* The studio is opaque, so without pictures the word would lie over the mannequin. */}
      {pictures && <div ref={word} aria-hidden style={place(desk ? { left: "9%", top: "9%", width: "82%" } : { left: G, right: G, top: (phone ? 52 : 72) + screen.safeTop })} className="text-[var(--runway-word)] [&_svg]:h-auto [&_svg]:w-full"><Wordmark /></div>}
      <div ref={ref} tabIndex={0} role="group" aria-roledescription="carousel" aria-label="Nine looks. Turn with the arrow keys." className="absolute inset-x-0 top-0 select-none outline-offset-[-4px]" style={{ height: desk ? "100%" : screen.height - foot - 44 - screen.safeBottom }}>
        {pictures && RUNWAY.map((l, i) => {
          const { top, bottom } = pictures[l.id], frame = { height: (top - bottom) * v.ppm, below: -bottom * v.ppm }, away = Math.min(Math.abs(i - front), 9 - Math.abs(i - front));
          const image = (kind: Kind, wanted: boolean) => <Fit {...frame}>{wanted
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={pictureUrl(l.id, kind)} alt="" draggable={false} decoding="async" fetchPriority={away === 0 ? "high" : "auto"} className="absolute bottom-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2" /> : <span />}</Fit>, beside = near ? away <= 2 : away === 1, distant = near && !phone;
          return (
            <div key={l.id} ref={(el) => { figures.current[i] = el; }} aria-hidden className="pointer-events-none absolute left-0 top-0 will-change-transform" style={{ visibility: "hidden", transformOrigin: "0 0" }}>
              <span className="absolute rounded-[50%]" style={{ width: v.ppm * 0.95, height: v.ppm * 0.16, left: -v.ppm * 0.4, top: -v.ppm * 0.1, background: "radial-gradient(closest-side, var(--ink), transparent)" }} />
              {image("front", away <= 1)}{image("left", beside)}{image("right", beside)}{image("far-left", distant)}{image("far-right", distant)}
              <Fit {...frame}>{distant && <span className="absolute bottom-0 left-1/2 aspect-[3/4] h-full -translate-x-1/2 bg-[var(--runway-wall)] [mask-image:linear-gradient(transparent,transparent)]" style={{ maskPosition: "center bottom", maskSize: "contain", maskRepeat: "no-repeat" }} />}</Fit>
            </div>
          );
        })}
      </div>
      <div ref={panel} className="pointer-events-none absolute inset-0 z-[2000] [&_button]:pointer-events-auto">
        <div className="absolute flex items-center" style={{ left: G, top: 14 + screen.safeTop }}><Wordmark height={phone ? 14 : 16} title="FORME" /></div>
        {idle === "running" && <button type="button" className="btn absolute text-small" style={{ right: G, top: screen.safeTop }} onClick={() => runway.pauseIdle()}>Pause</button>}
        {idle === "paused" && <button type="button" className="btn absolute text-small" style={{ right: G, top: screen.safeTop }} onClick={() => runway.resumeIdle()}>Play</button>}
        {selector}
        {desk ? <div style={place({ left: G, bottom: 40, width: 360 })}>{say}<div className="w-[220px] pt-7">{go}</div><div className="flex gap-6 pt-3">{links}</div></div>
          : phone ? <div style={place({ left: G, right: G, bottom: 8 + screen.safeBottom })}>{say}<div className="pt-4">{go}</div><div className="flex justify-between">{links}</div></div>
            : <div style={place({ left: G, right: G, bottom: 24 + screen.safeBottom })} className="grid grid-cols-[1fr_328px] gap-6"><div>{say}</div><div>{go}<div className="flex justify-between">{links}</div></div></div>}
      </div>
    </div>
  );
}
/** The frame of a picture around its place on the floor line. */
const Fit = ({ height, below, children }: { height: number; below: number; children: ReactNode }) => <div className="absolute left-0" style={{ height, top: below - height, width: 0 }}>{children}</div>;
