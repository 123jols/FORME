"use client";
import { useState } from "react";
import type { StorageKind } from "@/contracts";
import { STORAGE_KINDS } from "@/data/closet-space";
import { useClosetSpace } from "@/state";

export function NewUnit({ onDone }: { onDone(): void }) {
  const [kind, setKind] = useState<StorageKind>("drawer"), [name, setName] = useState("");
  return (
    <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); useClosetSpace.getState().addUnit(kind, name); onDone(); }}>
      <div role="group" aria-label="Kind" className="flex flex-wrap gap-x-6">
        {STORAGE_KINDS.filter((k) => k.id !== "basket" && k.id !== "favorites").map((k) => <button key={k.id} type="button" data-testid={`unit-kind-${k.id}`} aria-pressed={kind === k.id} onClick={() => setKind(k.id)} className="btn text-muted aria-pressed:text-ink">{k.name}</button>)}
      </div>
      <label className="grid text-small text-ink-soft">Name<input autoFocus data-testid="unit-name" className="field" maxLength={80} placeholder="Everyday shirts" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <button type="submit" data-testid="unit-save" className="btn btn-solid justify-self-start">Build it</button>
    </form>
  );
}
