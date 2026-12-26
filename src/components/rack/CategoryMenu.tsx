"use client";
import * as Popover from "@radix-ui/react-popover";
import { useLayoutEffect, useState } from "react";
import { Icon } from "@/components/brand";
import { RACK_CATEGORIES, RACK_MENU } from "@/data/rack";
import { rackCategoryOf, useLibrary, useRackStore } from "@/state";

/** What hangs on the rack. Choosing swaps the rack and nothing else. */
export function CategoryMenu() {
  const [open, setOpen] = useState(false), category = useRackStore((s) => s.category), setCategory = useRackStore((s) => s.setCategory);
  const dresses = useLibrary((s) => s.closet.some((c) => rackCategoryOf(c) === "dresses")), shown = RACK_CATEGORIES.filter((c) => RACK_MENU.includes(c.id) && (c.id !== "dresses" || dresses));
  useLayoutEffect(() => () => setOpen(false), []);
  const step = (e: React.KeyboardEvent<HTMLElement>) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll("button")], at = all.findIndex((b) => b === document.activeElement);
    all[(at + by + all.length) % all.length]?.focus();
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger data-testid="rack-category" data-category={category} aria-label={`Category: ${RACK_CATEGORIES.find((c) => c.id === category)?.name}`} className="flex min-h-hit items-center gap-2 font-display text-title">
        {RACK_CATEGORIES.find((c) => c.id === category)?.name}<Icon name="down" size={18} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4} collisionPadding={16} aria-label="Category" onKeyDown={step} className="z-dialog max-h-[var(--radix-popover-content-available-height)] w-56 overflow-y-auto overscroll-contain rounded-panel border border-line bg-raised py-2 outline-none">
          {shown.map((c) => (
            <button key={c.id} type="button" data-testid={`rack-category-${c.id}`} aria-pressed={c.id === category} onClick={() => { setCategory(c.id); setOpen(false); }}
              className="flex min-h-10 w-full items-center px-5 text-left text-muted outline-offset-[-2px] hover:text-ink aria-pressed:text-ink aria-pressed:underline aria-pressed:underline-offset-6 [@media(pointer:coarse)]:min-h-11">{c.name}</button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
