"use client";
/** A word that opens the browser's own list. */
export function Pick<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; name: string }[]; value: T; onChange(v: T): void }) {
  return (
    <label className="btn relative focus-within:outline-1">{label}: {options.find((o) => o.id === value)?.name}
      <select aria-label={label} value={value} onChange={(e) => { const o = options.find((x) => x.id === e.target.value); if (o) onChange(o.id); }} className="absolute inset-0 cursor-pointer bg-raised text-ink opacity-0">
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );
}
