import { z } from "zod";
import { badRequest, HttpError, safeFetch, safeHop, type Hop } from "../security";
import { deadline } from "./follow";
import { pictureSrc } from "./pictures";
import { parsePin, type Pin } from "./pin";
import type { PinAnswer } from "./types";

const oembed = z.object({
  title: z.string().max(2000).nullish(), author_name: z.string().max(200).nullish(), author_url: z.string().max(400).nullish(),
  thumbnail_url: z.string().max(1000).nullish(), thumbnail_width: z.number().int().positive().nullish(), thumbnail_height: z.number().int().positive().nullish(),
});
const PIN_HOSTS = ["pin.it", "api.pinterest.com", "www.pinterest.com"], unreadable = () => new HttpError(502, "bad_answer", "Pinterest sent an answer that could not be read. Use a screenshot instead.");

/** pin.it answers with redirects. Stops as soon as an address names the pin, so the page itself is never opened. */
async function resolve(url: string, hop?: Hop, signal?: AbortSignal): Promise<Pin> {
  let at = new URL(url);
  for (let i = 0; i < 4; i++) {
    const r = await safeHop(at, { hosts: PIN_HOSTS, maxBytes: 256 * 1024, signal }, hop), next = r.location ? URL.parse(r.location, at) : null;
    const pin = next && parsePin(next.href);
    if (pin?.kind === "pin") return pin;
    if (!next) break;
    at = next;
  }
  throw new HttpError(404, "not_a_pin", "That link does not lead to a pin. It may have expired.");
}

/** Creator, title and preview from Pinterest's public oEmbed endpoint. Its HTML is ignored. */
export async function lookUpPin(input: string, o: { signal?: AbortSignal; hop?: Hop } = {}): Promise<PinAnswer> {
  const parsed = parsePin(input), signal = deadline(20_000, o.signal);
  if (!parsed) throw badRequest("Paste the link of one pin, such as pinterest.com/pin/123 or pin.it/abc.");
  const { id } = parsed.kind === "short" ? await resolve(parsed.url, o.hop, signal) : parsed, url = `https://www.pinterest.com/pin/${id}/`;
  const r = await safeFetch(`https://www.pinterest.com/oembed.json?url=${encodeURIComponent(url)}`, { hosts: ["www.pinterest.com"], maxBytes: 64 * 1024, accept: "application/json", signal }, o.hop);
  if (r.status === 429 || r.status >= 500) throw new HttpError(503, "busy", "Pinterest is not answering right now. Try again in a minute, or use a screenshot.");
  if (r.status !== 200) throw new HttpError(404, "not_public", "Pinterest does not share this pin. It may be private or deleted.");
  let raw: unknown;
  try { raw = JSON.parse(r.bytes.toString("utf8")); } catch { throw unreadable(); }
  const d = oembed.safeParse(raw);
  if (!d.success) throw unreadable();
  const { thumbnail_url: thumb, thumbnail_width: width, thumbnail_height: height } = d.data;
  const src = thumb && /^https:\/\/i\.pinimg\.com\//.test(thumb) ? pictureSrc(thumb, url) : null;
  return {
    id, url, title: d.data.title?.trim() || null, creator: d.data.author_name?.trim() || null,
    creatorUrl: /^https:\/\/www\.pinterest\.com\/[\w.-]{1,60}\/$/.exec(d.data.author_url ?? "")?.[0] ?? null,
    picture: src && width && height ? { src, width, height } : null,
  };
}
