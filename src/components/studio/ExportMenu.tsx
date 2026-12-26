"use client";
import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { exportImage } from "./actions";

export function ExportMenu() {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => () => setOpen(false), []);
  const run = (transparent: boolean) => { setOpen(false); void exportImage(transparent); };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="btn">Export</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" align="end" sideOffset={8} collisionPadding={16} aria-label="Export" className="z-dialog grid justify-items-start rounded-panel bg-raised px-5 py-2 outline-none">
          <button type="button" className="btn" onClick={() => run(false)}>Picture, 1080 × 1920</button>
          <button type="button" className="btn" onClick={() => run(true)}>Without background</button>
          <Link href="/breakdown" data-testid="open-breakdown" className="btn">Poster with every piece</Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
