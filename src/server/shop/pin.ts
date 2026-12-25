/** Pinterest links. Pure, so the form can check them before asking the server. */
export interface Pin { kind: "pin"; id: string }
export function parsePin(input: string): Pin | { kind: "short"; url: string } | null {
  const text = input.trim();
  if (text.length > 2000 || /\s/.test(text)) return null;
  const url = URL.parse(/^[a-z]+:/i.test(text) ? text.replace(/^http:/i, "https:") : `https://${text}`);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (url.hostname === "pin.it") return /^\/[A-Za-z0-9]{4,20}\/?$/.test(url.pathname) ? { kind: "short", url: `https://pin.it${url.pathname}` } : null;
  // www., a country such as ph., or a country domain such as pinterest.co.uk
  if (!/^((www|m|[a-z]{2})\.)?pinterest\.(com|com\.[a-z]{2}|co\.[a-z]{2}|[a-z]{2})$/.test(url.hostname)) return null;
  const id = /^\/pin\/(?:[^/]*--)?(\d{6,25})(\/|$)/.exec(url.pathname)?.[1];
  return id ? { kind: "pin", id } : null;
}
