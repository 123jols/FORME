"use client";
import type { ReactNode, Ref } from "react";
import { Icon, Wordmark } from "@/components/brand";
import { useKeyboard, useScreen } from "./screen";

/** 56 high: Back, and the wordmark or the step. */
export function Head({ onBack, step }: { onBack?: () => void; step?: number }) {
  const { gutter } = useScreen();
  return (
    <header className="fixed inset-x-0 top-0 z-chrome pt-[var(--safe-top)]" style={{ paddingInline: gutter }}>
      <div className="grid h-14 grid-cols-[1fr_auto_1fr] items-center">
        {onBack ? <button type="button" data-testid="welcome-back" onClick={onBack} className="btn -ml-3 flex items-center gap-1 justify-self-start"><Icon name="back" />Back</button> : <span />}
        {step ? <span /> : <Wordmark height={14} title="FORME" />}
        {step && <span className="measure justify-self-end text-small" aria-label={`Step ${step} of 6`}>{String(step).padStart(2, "0")} / 06</span>}
      </div>
      {step && <div role="progressbar" aria-label="Signup" aria-valuemin={0} aria-valuemax={6} aria-valuenow={step} className="h-px bg-line"><div className="h-px origin-left bg-ink transition-transform duration-500" style={{ transform: `scaleX(${step / 6})` }} /></div>}
    </header>
  );
}

interface Props { title: string; sentence?: ReactNode; children?: ReactNode; /** Stays in reach above the keyboard. */ action?: ReactNode; /** Below the button; gone while typing. */ after?: ReactNode; /** Phone: fixed height, for a list that scrolls. */ top?: number; ref?: Ref<HTMLDivElement> }
/** Form over the studio: a sheet on phone and tablet, the left column on a desk. */
export function Sheet({ title, sentence, children, action, after, top, ref }: Props) {
  const s = useScreen(), open = useKeyboard(), desk = s.kind === "desktop", typing = !desk && !!open;
  return (
    <div ref={ref} className={desk ? "fixed top-1/2 z-panel grid max-h-[calc(100svh-144px)] w-form -translate-y-1/2 content-start overflow-y-auto" : "fixed inset-x-0 z-panel mx-auto flex max-w-[440px] flex-col rounded-t-[10px] bg-raised transition-[bottom] duration-[250ms]"}
      style={desk ? { left: s.gutter } : { bottom: typing ? open.below : 0, maxHeight: typing ? open.free - 56 : s.height - 72, ...(top && !typing ? { top } : {}), paddingInline: typing ? 16 : s.gutter }}>
      <div className={`shrink-0 ${desk ? "" : typing ? "pt-4" : "pt-6"}`}>
        <h1 className={typing ? "text-lead" : "font-display text-headline"}>{title}</h1>
        {sentence && !typing && <p className="pt-1 text-small text-muted md:text-body">{sentence}</p>}
      </div>
      <div className={`min-h-0 ${desk ? "" : "flex-1 overflow-y-auto overscroll-contain"} ${typing ? "pt-3" : "pt-5"} [&_input]:scroll-my-[72px]`}>{children}</div>
      {action && <div className={`grid shrink-0 pt-3 ${typing ? "pb-4" : ""}`}>{action}</div>}
      {!typing && <div className="grid shrink-0 pb-[calc(8px+var(--safe-bottom))] pt-1">{after}</div>}
    </div>
  );
}
