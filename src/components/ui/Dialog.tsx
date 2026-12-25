"use client";
import * as Radix from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { Icon } from "@/components/brand";

/** Side sheet on a desktop, full screen on a phone. */
export function Dialog({ open, onClose, title, children, closeId }: { open: boolean; onClose(): void; title: string; children: ReactNode; /** test id of the close button */ closeId?: string }) {
  return (
    <Radix.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-dialog bg-veil" />
        <Radix.Content aria-describedby={undefined} className="fixed inset-0 z-dialog overflow-y-auto overscroll-contain bg-paper px-5 pb-[calc(24px+var(--safe-bottom))] pt-[calc(8px+var(--safe-top))] outline-none md:left-auto md:w-[440px] md:px-9 md:pt-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <Radix.Title className="font-display text-title">{title}</Radix.Title>
            <Radix.Close aria-label="Close" data-testid={closeId} className="-mr-3 grid size-11 shrink-0 place-items-center"><Icon name="close" /></Radix.Close>
          </div>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
