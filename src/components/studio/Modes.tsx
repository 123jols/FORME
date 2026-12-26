"use client";
import { toast } from "@/components/shell/toast";

/** The person's own photo needs a try-on service. None is connected, and the switch says so instead of pretending. */
export function Modes() {
  const word = "btn text-muted aria-pressed:text-ink";
  return (
    <div role="group" aria-label="Shown on" className="flex items-center gap-x-3">
      <button type="button" data-testid="mode-me" aria-pressed={false} className={word} onClick={() => toast("On Me needs a try-on service, and none is connected yet. The mannequin has your measurements.")}>On Me</button>
      <span aria-hidden className="h-3 w-px bg-line-strong" />
      <button type="button" data-testid="mode-mannequin" aria-pressed className={word}>Mannequin</button>
    </div>
  );
}
