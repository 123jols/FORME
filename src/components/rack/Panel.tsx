"use client";
import * as Radix from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { Icon } from "@/components/brand";

/** A small sheet from the foot of a phone, or a small panel near its button on a desktop. */
export function Panel({ open, onClose, title, side = "left", children }: { open: boolean; onClose(): void; title: string; /** Desktop: over the rack, or in the middle of the bar. */ side?: "left" | "middle"; children: ReactNode }) {
  return (
    <Radix.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-dialog bg-veil md:bg-transparent" />
        <Radix.Content aria-describedby={undefined} className={`fixed inset-x-0 bottom-0 z-dialog max-h-[86dvh] overflow-y-auto overscroll-contain rounded-t-[10px] bg-raised px-5 pb-[calc(20px+var(--safe-bottom))] pt-3 outline-none md:inset-x-auto md:bottom-[76px] md:max-h-[calc(100dvh-160px)] md:w-[380px] md:rounded-panel md:border md:border-line md:px-7 md:pb-7 md:pt-5 ${side === "left" ? "md:left-gutter" : "md:left-1/2 md:-translate-x-1/2"}`}>
          <div className="mb-2 flex items-center justify-between gap-4">
            <Radix.Title className="text-lead">{title}</Radix.Title>
            <Radix.Close aria-label="Close" className="-mr-3 grid size-11 shrink-0 place-items-center"><Icon name="close" /></Radix.Close>
          </div>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
