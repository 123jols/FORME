"use client";
import { useLayoutEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import type { Collection } from "@/contracts";
import { PrivateLink } from "./PrivateLink";
import { ShareGate } from "./ShareGate";

/** The word that opens a private link for one of the person's own collections. */
export function ShareCollection({ collection: c }: { collection: Collection }) {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => () => setOpen(false), []);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>Share</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Share ${c.name}`}>{open && <ShareGate><PrivateLink kind="collection" id={c.id} onDone={() => setOpen(false)} /></ShareGate>}</Dialog>
    </>
  );
}
