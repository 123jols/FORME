"use client";
import { useState } from "react";
import { useLibrary, useStudio } from "@/state";

/** Several saved bodies. The one on screen is always the active one. */
export function BodyProfiles() {
  const { profiles, activeProfileId, setActiveProfile, addProfile, putProfile, removeProfile } = useLibrary();
  const body = useStudio((s) => s.body);
  const [form, setForm] = useState<"new" | "rename" | null>(null);
  const [name, setName] = useState("");
  const active = profiles.find((p) => p.id === activeProfileId);
  const submit = () => {
    if (!name.trim()) return;
    if (form === "new") addProfile(name, body); else putProfile({ ...body, name: name.trim(), updatedAt: new Date().toISOString() });
    setForm(null);
  };
  return (
    <div className="grid gap-2">
      <label className="grid text-small text-ink-soft">Saved body
        <select className="field" value={activeProfileId} onChange={(e) => setActiveProfile(e.target.value)}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </label>
      {form ? (
        <form className="grid gap-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="grid text-small text-ink-soft">{form === "new" ? "Name of the new body" : "New name"}<input autoFocus required maxLength={60} className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <div className="flex gap-5"><button type="submit" className="btn underline">Save</button><button type="button" className="btn" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      ) : (
        <div className="flex gap-5">
          <button type="button" className="btn" onClick={() => { setName(""); setForm("new"); }}>Save as new</button>
          <button type="button" className="btn" onClick={() => { setName(active?.name ?? ""); setForm("rename"); }}>Rename</button>
          {profiles.length > 1 && <button type="button" className="btn" onClick={() => removeProfile(activeProfileId)}>Delete</button>}
        </div>
      )}
    </div>
  );
}
