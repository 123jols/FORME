"use client";
import { useState } from "react";
import { STYLES, type StyleId } from "@/lib/style-me";
import { allThings, useRackStore, useRackWorn } from "@/state";

/** Three ways to dress from the person's own clean clothes, by fixed rules on this device. What is kept stays on. */
export function StyleMe() {
  const worn = useRackWorn(), kept = useRackStore((s) => s.kept), toggleKept = useRackStore((s) => s.toggleKept);
  const [on, setOn] = useState<StyleId | null>(null), [said, setSaid] = useState<string[]>([]);
  const mine = allThings().filter((c) => worn.has(c.id));
  const wear = (id: StyleId) => {
    const { styleMe, wearAll } = useRackStore.getState(), a = styleMe(), look = a.looks.find((l) => l.id === id);
    if (look) wearAll(look.items);
    const wanted = look ? allThings().filter((c) => look.wanted.includes(c.id)) : [];
    setOn(look ? id : null);
    setSaid([...(wanted.length ? [`Not yours yet: ${wanted.map((c) => c.name).join(", ")}.`] : []), ...(look ? [] : a.notes.length ? a.notes : ["There are not enough different clothes for this one yet."])]);
  };
  return (
    <div data-testid="style-me" className="grid gap-4">
      <div className="grid">{STYLES.map((s) => <button key={s.id} type="button" data-testid={`style-${s.id}`} aria-pressed={on === s.id} onClick={() => wear(s.id)} className="min-h-12 text-left font-display text-title text-muted transition-colors hover:text-ink aria-pressed:text-ink">{s.name}</button>)}</div>
      {said.map((t) => <p key={t} role="status" className="text-small text-ink-soft">{t}</p>)}
      {mine.length > 0 && <div role="group" aria-label="Keep on" className="flex flex-wrap items-center gap-x-5 rule-t pt-2">
        <span className="text-small text-muted">Keep</span>
        {mine.map((c) => <button key={c.id} type="button" data-testid={`keep-${c.id}`} aria-pressed={kept.includes(c.id)} onClick={() => toggleKept(c.id)} className="btn text-muted aria-pressed:text-ink">{c.name}</button>)}
      </div>}
    </div>
  );
}
