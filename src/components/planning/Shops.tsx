import { shopLinks } from "@/lib/shopping";

/** Searches, not offers: FORME knows neither price nor stock at these shops. */
export function Shops({ query }: { query: string }) {
  return (
    <details>
      <summary className="btn cursor-pointer">Search shops</summary>
      <p className="text-small text-muted">Search on, for “{query}”. FORME does not know their prices or stock.</p>
      <ul className="flex flex-wrap gap-x-5">{shopLinks(query).map((s) => <li key={s.id}><a href={s.href} target="_blank" rel="noopener noreferrer" className="btn">{s.name}</a></li>)}</ul>
    </details>
  );
}
