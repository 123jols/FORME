/** robots.txt after RFC 9309: the group for our name, otherwise "*"; the longest matching rule decides, and allow wins a tie. */
interface Rule { allow: boolean; path: string }
export const AGENT = "link-preview";

/** Keeps only the rules for our name and for "*", so a file with thousands of names stays small. */
export function rulesFor(text: string, agent = AGENT): Rule[] {
  let own: Rule[] | null = null, open = false, forOwn = false, forAll = false;
  const all: Rule[] = [];
  for (const raw of text.slice(0, 500_000).split(/\r\n|\r|\n/)) {
    if (raw.length > 4096) continue;
    const m = /^\s*([A-Za-z-]+)\s*:(.*)$/.exec(raw.replace(/#.*/, ""));
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2].trim();
    if (key === "user-agent") {
      if (!open) forOwn = forAll = false;
      open = true;
      if (value.toLowerCase() === agent) { forOwn = true; own ??= []; }
      if (value === "*") forAll = true;
    } else if (key === "allow" || key === "disallow") {
      open = false;
      const rule = { allow: key === "allow", path: value };
      if (value && forOwn) own!.push(rule);
      if (value && forAll) all.push(rule);
    }
  }
  return own ?? all;
}
/** "*" stands for anything and "$" for the end. Compared piece by piece, so a hostile pattern cannot make it slow. */
function matches(pattern: string, path: string): boolean {
  const end = pattern.endsWith("$"), parts = (end ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (const [i, part] of parts.slice(1).entries()) {
    if (end && i === parts.length - 2) return path.length - part.length >= at && path.endsWith(part);
    const next = path.indexOf(part, at);
    if (next < 0) return false;
    at = next + part.length;
  }
  return !end || at === path.length;
}
export function allows(rules: Rule[], url: URL): boolean {
  const path = url.pathname + url.search;
  let best: Rule | null = null;
  for (const r of rules) if (matches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  return best?.allow ?? true;
}
