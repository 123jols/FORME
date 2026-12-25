"use client";
/** A row of words. One can be current, or several with `multiple`. */
interface Option<T extends string> { id: T; name: string }
type Props<T extends string> = { label: string; options: readonly Option<T>[]; hideLabel?: boolean } & (
  | { multiple?: false; value: T | null; onChange(v: T): void }
  | { multiple: true; value: readonly T[]; onChange(v: T[]): void });

export function Choice<T extends string>(p: Props<T>) {
  const on = (id: T) => (p.multiple ? p.value.includes(id) : p.value === id);
  const pick = (id: T) => { if (p.multiple) p.onChange(on(id) ? p.value.filter((x) => x !== id) : [...p.value, id]); else p.onChange(id); };
  return (
    <div role="group" aria-label={p.label}>
      {!p.hideLabel && <span aria-hidden className="text-small text-ink-soft">{p.label}</span>}
      <div className="flex flex-wrap gap-x-5">
        {p.options.map((o) => <button key={o.id} type="button" aria-pressed={on(o.id)} onClick={() => pick(o.id)} className="btn text-muted aria-pressed:text-ink">{o.name}</button>)}
      </div>
    </div>
  );
}
