"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { palette, STYLES, type PosterAssets, type PosterConfig, type PosterFonts, type PosterLayout } from "@/components/poster";
import type { Box } from "@/contracts";
import { boxTransform, breakdownLength, breakdownPose, mixBox, piecePose, shaped } from "@/motion/breakdown";
import { revealClears, revealPiece, revealPose } from "@/motion/fit-reveal";
import { createGlide } from "@/motion/wardrobe/spring";
import { drawBase, drawText, padded, photoBox, shadowOf, tipColor } from "./layers";

interface Props {
  config: PosterConfig; layout: PosterLayout; assets: PosterAssets; fonts: PosterFonts;
  /** CSS px of the viewport the poster may fill. */ area: Box;
  /** Where the live mannequin stands now, CSS px. */ live(): Box | null;
  /** true plays to the poster, false back to the studio. May flip at any moment. */ open: boolean; onClosed(): void;
  /** Something moves. */ onPlaying?(playing: boolean): void;
  /** Counts up to play the Fit Reveal: pieces, dressing, one turn, then the breakdown again. */ reveal?: number;
  /** Turns the live mannequin, radians. */ onTurn?(yaw: number): void;
  reduced: boolean; selected: string | null; onSelect(id: string | null): void;
  /** Design units. */ onMove(id: string, dx: number, dy: number): void;
}

function Paint({ draw, style, className }: { draw(c: HTMLCanvasElement): void; style?: CSSProperties; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { if (ref.current) draw(ref.current); }, [draw]);
  return <canvas ref={ref} aria-hidden className={className} style={style} />;
}
function Picture({ image, mono }: { image: HTMLCanvasElement; mono: boolean }) {
  const draw = useCallback((c: HTMLCanvasElement) => { c.width = image.width; c.height = image.height; c.getContext("2d")?.drawImage(image, 0, 0); }, [image]);
  return <Paint draw={draw} className="block size-full" style={mono ? { filter: "grayscale(1) contrast(1.14)" } : undefined} />;
}

function Shade({ image }: { image: HTMLCanvasElement }) {
  const draw = useCallback((c: HTMLCanvasElement) => shadowOf(c, image), [image]);
  return <Paint draw={draw} className="absolute -left-1/4 -top-1/4 h-[150%] w-[150%] max-w-none" />;
}

/** The poster on screen, built from the numbers of solveLayout. Per frame only transform, opacity and the stroke of the lines change. */
export function PosterStage({ config, layout, assets, fonts, area, live, open, onClosed, onPlaying, reveal = 0, onTurn, reduced, selected, onSelect, onMove }: Props) {
  const k = Math.min(area.width / layout.width, area.height / layout.height);
  const frame = useMemo<Box>(() => ({ x: area.x + (area.width - layout.width * k) / 2, y: area.y + (area.height - layout.height * k) / 2, width: layout.width * k, height: layout.height * k }), [area, layout, k]);
  const mono = STYLES[config.style].mono;
  const color = palette(config);
  const n = layout.garments.length;

  /** Resting place of everything, CSS px in the viewport. */
  const rest = useMemo(() => {
    const at = (b: Box): Box => ({ x: frame.x + b.x * k, y: frame.y + b.y * k, width: b.width * k, height: b.height * k });
    const boxes: Record<string, Box> = {};
    layout.figures.forEach((f, i) => { boxes[`figure-${i}`] = at(photoBox(f, assets.figures[i])); });
    for (const g of layout.garments) boxes[g.id] = at(g.rect);
    return boxes;
  }, [frame, k, layout, assets]);
  /** Where each piece is worn on the figure of the poster, CSS px. */
  const worn = useMemo(() => {
    const f = layout.figures[0], boxes: Record<string, Box> = {};
    if (f) for (const [id, g] of Object.entries(assets.figures[0].shape.garments)) boxes[id] = { x: frame.x + (f.x + g.box.x * f.width) * k, y: frame.y + (f.y + g.box.y * f.height) * k, width: g.box.width * f.width * k, height: g.box.height * f.height * k };
    return boxes;
  }, [frame, k, layout, assets]);
  /** What lies under a jacket comes out from behind the figure instead of through the jacket. */
  const under = useMemo(() => new Set(config.items.some((i) => i.visible && i.slot === "outerwear") ? config.items.filter((i) => i.slot === "top").map((i) => i.id) : []), [config.items]);
  // Pieces leave from the head down.
  const order = useMemo(() => {
    const y = (id: string) => assets.figures[0].shape.garments[id]?.anchor.y ?? 0;
    return new Map([...layout.garments].sort((a, b) => y(a.id) - y(b.id)).map((g, i) => [g.id, i]));
  }, [layout, assets]);

  const nodes = useRef(new Map<string, HTMLElement>());
  const node = (key: string) => (el: HTMLElement | null) => { if (el) nodes.current.set(key, el); else nodes.current.delete(key); };
  const backdrop = useRef<HTMLDivElement>(null), ground = useRef<HTMLDivElement>(null);
  const lines = useRef(new Map<string, SVGGElement>());

  const clock = useRef(0);
  const shown = useRef<Record<string, Box>>({}), from = useRef<Record<string, Box>>({}), start = useRef<Record<string, Box>>({});
  const [shift] = useState(() => createGlide(1, 420));
  const drag = useRef<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null);

  /** Time in the Fit Reveal, null while it is not playing. */
  const film = useRef<number | null>(null);
  const apply = useCallback(() => {
    const t = clock.current, p = breakdownPose(t, reduced), q = shift.value;
    const whole = reduced ? Math.min(1, t / 180) : 1;
    if (backdrop.current) backdrop.current.style.opacity = String(p.backdrop * whole);
    if (ground.current) ground.current.style.opacity = String(p.ground * whole);
    const place = (key: string, travelled: number, opacity: number, off?: { from?: Box; lift: number; swing: number }) => {
      const el = nodes.current.get(key), end = rest[key];
      if (!el || !end) return;
      const home = q < 1 && from.current[key] ? mixBox(from.current[key], end, q) : end;
      const begin = off ? off.from : start.current[key];
      let now = begin ? mixBox(begin, home, travelled) : home;
      const d = drag.current;
      if (d?.id === key) now = { ...now, x: now.x + d.dx, y: now.y + d.dy };
      shown.current[key] = now;
      const lift = off?.lift ?? 0, big = 1 + 0.05 * lift;
      const near = lift ? { x: now.x - (now.width * (big - 1)) / 2, y: now.y - (now.height * (big - 1)) / 2 - 6 * lift, width: now.width * big, height: now.height * big } : now;
      // The hem trails: to the left while it goes right.
      const turn = off?.from ? 2.6 * off.swing * Math.max(-1, Math.min(1, (home.x + home.width / 2 - off.from.x - off.from.width / 2) / 260)) : 0;
      el.style.transform = boxTransform(end, near, Math.abs(turn) > 0.01 ? turn : 0); el.style.opacity = String(opacity * whole);
      const shade = nodes.current.get(`shade-${key}`);
      if (shade) { shade.style.opacity = String(0.34 * lift * opacity); shade.style.transform = boxTransform(end, { ...near, x: near.x + 5 * lift, y: near.y + 20 * lift }, turn); }
    };
    const r = film.current;
    if (r !== null) {
      const v = revealPose(r, n, reduced);
      if (backdrop.current) backdrop.current.style.opacity = String(v.paper);
      if (ground.current) ground.current.style.opacity = "0";
      layout.figures.forEach((_, i) => place(`figure-${i}`, 0, i ? 0 : v.body * v.paper));
      for (const g of layout.garments) {
        const { opacity, on } = revealPiece(r, n - 1 - (order.get(g.id) ?? 0), reduced), own = start.current[g.id] ?? worn[g.id], cut = assets.garments[g.id];
        place(g.id, 1 - on, on === 1 ? 0 : opacity, { from: own && cut && shaped(own, cut.image.width / cut.image.height), lift: Math.sin(Math.PI * on) ** 2, swing: 0 });
        for (const key of [`label-${g.id}`, `key-${g.id}`]) { const el = nodes.current.get(key); if (el) el.style.opacity = "0"; }
        const line = lines.current.get(g.id), el = nodes.current.get(g.id);
        if (line) line.style.opacity = "0";
        if (el) el.style.zIndex = "2";
      }
      return;
    }
    layout.figures.forEach((_, i) => place(`figure-${i}`, p.figure, i ? p.figure : p.backdrop));
    // The sheet belongs to the figure: it starts larger than the window and shrinks with it into the poster.
    const now = shown.current["figure-0"], end = rest["figure-0"];
    if (ground.current && now && end) {
      const z = p.figure < 1 ? now.width / end.width : 1;
      ground.current.style.transform = z === 1 ? "none" : `translate(${now.x + (frame.x - end.x) * z - frame.x}px, ${now.y + (frame.y - end.y) * z - frame.y}px) scale(${z})`;
    }
    for (const g of layout.garments) {
      const pose = piecePose(t, order.get(g.id) ?? 0, n, reduced), held = drag.current?.id === g.id ? 0 : 1;
      // It leaves from the body where the body is now, which may still be moving.
      const live = start.current[g.id], own = worn[g.id], cut = assets.garments[g.id];
      const body = own && shaped(live ? mixBox(live, own, p.figure) : own, cut ? cut.image.width / cut.image.height : own.width / own.height);
      place(g.id, pose.travel, pose.opacity, { from: body, lift: pose.lift, swing: pose.swing });
      const el = nodes.current.get(g.id);
      if (el) el.style.zIndex = under.has(g.id) && pose.travel < 0.995 ? "0" : "2";
      const label = nodes.current.get(`label-${g.id}`), key = nodes.current.get(`key-${g.id}`), line = lines.current.get(g.id);
      if (label) label.style.opacity = String(pose.label * q * held * whole);
      if (key) key.style.opacity = String(pose.label * q * whole);
      if (line) { line.style.opacity = String(held * whole); line.style.setProperty("--draw", String(1 - pose.line * q)); }
    }
  }, [assets, frame, layout, n, order, reduced, rest, shift, under, worn]);

  // A new layout: everything glides on from wherever it is on screen now.
  const before = useRef(rest);
  useLayoutEffect(() => {
    const old = before.current;
    before.current = rest;
    // The finished pictures replacing the drafts differ by less than a pixel or two; that is not a new layout.
    const far = (a: Box | undefined, b: Box) => !a || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.width - b.width), Math.abs(a.height - b.height)) > 2;
    if (old !== rest && Object.entries(rest).some(([id, b]) => far(old[id], b))) {
      from.current = { ...shown.current };
      if (!reduced) { shift.set(0); shift.to(1); }
    }
    apply();
  }, [rest, apply, reduced, shift]);

  const outside = useRef({ onClosed, live, onTurn });
  useEffect(() => { outside.current = { onClosed, live, onTurn }; });
  const [playing, setPlaying] = useState(true), played = useRef(0);
  useEffect(() => { onPlaying?.(playing); }, [playing, onPlaying]);
  useEffect(() => {
    const box = outside.current.live(), cut = assets.figures[0];
    if (box) {
      const starts: Record<string, Box> = { "figure-0": photoBox(box, cut) };
      for (const [id, g] of Object.entries(cut.shape.garments)) starts[id] = { x: box.x + g.box.x * box.width, y: box.y + g.box.y * box.height, width: g.box.width * box.width, height: g.box.height * box.height };
      start.current = starts;
    }
    const end = reduced ? 180 : breakdownLength(n);
    if (open && reveal !== played.current) { played.current = reveal; film.current = 0; }
    // Left early: put the clothes on and clear the paper, without the turn.
    if (!open && film.current !== null) { film.current = Math.max(film.current, revealClears(n)); clock.current = 0; }
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      // A long stall (tab hidden, image upload) must not skip the sequence.
      const dt = Math.min(50, Math.max(0, now - last)); last = now;
      if (film.current !== null) {
        film.current += dt;
        const v = revealPose(film.current, n, reduced);
        outside.current.onTurn?.(v.yaw);
        if (v.done || (!open && v.paper === 0)) { film.current = null; clock.current = 0; outside.current.onTurn?.(0); }
        apply(); setPlaying(true); raf = requestAnimationFrame(tick); return;
      }
      // Going back is the same path, a little quicker.
      clock.current = open ? Math.min(end, clock.current + dt) : Math.max(0, Math.min(end, clock.current) - dt * 1.5);
      shift.step(dt / 1000);
      apply();
      if (!open && clock.current === 0) { outside.current.onClosed(); return; }
      const busy = !shift.settled || !open || clock.current < end;
      setPlaying(busy);
      if (busy) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, reveal, apply, assets, n, reduced, shift]);

  const density = Math.min(3, window.devicePixelRatio || 1);
  const base = useCallback((c: HTMLCanvasElement) => drawBase(c, config, layout, fonts, k * density), [config, layout, fonts, k, density]);

  function release() {
    const d = drag.current;
    if (!d) return;
    // `shown` keeps the dropped position, so the next layout starts from it.
    drag.current = null;
    if (Math.hypot(d.dx, d.dy) > 3) onMove(d.id, d.dx / k, d.dy / k); else apply();
  }
  const pointer = (id: string) => ({
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      onSelect(id); apply();
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      const d = drag.current;
      if (d?.id !== id) return;
      d.dx = e.clientX - d.x; d.dy = e.clientY - d.y; apply();
    },
    onPointerUp: release, onPointerCancel: release,
  });

  const at = (b: Box): CSSProperties => ({ left: frame.x + b.x * k, top: frame.y + b.y * k, width: b.width * k, height: b.height * k });
  const names = new Map(config.items.map((i) => [i.id, i.name]));
  return (
    <div data-testid="breakdown-stage" data-state={playing ? "playing" : "ready"} className="fixed inset-0 z-chrome overflow-hidden" onPointerDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }}>
      <div ref={backdrop} aria-hidden className="pointer-events-none absolute inset-0 bg-paper opacity-0" />
      <div ref={ground} className="pointer-events-none absolute origin-top-left opacity-0" style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}>
        <Paint draw={base} className="block size-full" />
      </div>
      {layout.figures.map((_, i) => (
        <div key={i} ref={node(`figure-${i}`)} aria-hidden className="pointer-events-none absolute left-0 top-0 z-[1] origin-top-left opacity-0 will-change-transform" style={{ width: rest[`figure-${i}`].width, height: rest[`figure-${i}`].height }}>
          <Picture image={assets.figures[i].image} mono={mono} />
        </div>
      ))}
      <svg aria-hidden className="pointer-events-none absolute z-[1]" style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }} viewBox={`0 0 ${layout.width} ${layout.height}`} fill="none">
        {layout.garments.map((g) => {
          const c = g.connector;
          if (!c) return null;
          const last = c.points.length - 1, end = c.points[last], entry = c.enters ?? last;
          const i = layout.figures.findIndex((f) => end.x > f.x && end.x < f.x + f.width);
          const tip = c.enters !== undefined && i >= 0 ? tipColor(assets.figures[i], photoBox(layout.figures[i], assets.figures[i]), c.points[entry], end) : color.line;
          const path = (a: number, b: number) => c.points.slice(a, b + 1).map((p) => `${p.x},${p.y}`).join(" ");
          const stroke = { pathLength: 1, strokeDasharray: 1, strokeWidth: STYLES[config.style].lineWidth, style: { strokeDashoffset: "var(--draw, 1)" } };
          return (
            <g key={g.id} ref={(el) => { if (el) lines.current.set(g.id, el); else lines.current.delete(g.id); }}>
              <polyline points={path(0, entry)} stroke={color.line} {...stroke} />
              {c.enters !== undefined && <polyline points={path(entry, last)} stroke={tip} {...stroke} />}
              {c.dot && <circle cx={end.x} cy={end.y} r={3.2} fill={tip} style={{ opacity: "calc(1 - var(--draw, 1))" }} />}
            </g>
          );
        })}
      </svg>
      {layout.garments.flatMap((g) => ([["label", g.label], ["key", g.key]] as const).map(([kind, block]) => block && (
        <div key={`${kind}-${g.id}`} ref={node(`${kind}-${g.id}`)} aria-hidden className="pointer-events-none absolute opacity-0" style={at(padded(block.rect))}>
          <Paint draw={(c) => drawText(c, config, block, fonts, k * density)} className="block size-full" />
        </div>
      )))}
      {!reduced && playing && layout.garments.map((g) => assets.garments[g.id] && (
        <div key={g.id} ref={node(`shade-${g.id}`)} aria-hidden className="pointer-events-none absolute left-0 top-0 origin-top-left opacity-0 will-change-transform" style={{ zIndex: under.has(g.id) ? 0 : 1, width: rest[g.id].width, height: rest[g.id].height }}>
          <Shade image={assets.garments[g.id].image} />
        </div>
      ))}
      {layout.garments.map((g) => assets.garments[g.id] && (
        <button key={g.id} type="button" ref={node(g.id)} data-testid={`breakdown-item-${g.id}`} aria-pressed={selected === g.id} aria-label={`${names.get(g.id)}. Drag, or use the arrow keys, to move it`}
          className="absolute left-0 top-0 origin-top-left cursor-grab touch-none opacity-0 outline-offset-4 will-change-transform active:cursor-grabbing aria-pressed:outline aria-pressed:outline-1 aria-pressed:outline-line-strong focus-visible:outline-2 focus-visible:outline-focus"
          style={{ width: rest[g.id].width, height: rest[g.id].height }} {...pointer(g.id)} onClick={() => onSelect(g.id)}
          onKeyDown={(e) => {
            const by = e.shiftKey ? 40 : 8;
            const d = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
            if (d) { e.preventDefault(); onMove(g.id, d[0], d[1]); }
          }}>
          <Picture image={assets.garments[g.id].image} mono={mono} />
        </button>
      ))}
    </div>
  );
}
