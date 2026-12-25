import { z } from "zod";
import { badRequest, HttpError, safeFetch } from "@/server/security";
import { httpsHop, type Hop } from "@/server/security/safe-fetch";
import { canonicalUrl, parseTikTok, TIKTOK_HOSTS, type TikTokInfo, type TikTokPost } from "./url";

const oembed = z.object({ title: z.string().max(4000).optional(), author_name: z.string().max(200).optional(), author_url: z.string().max(300).optional() });

/** Follows a short link hop by hop and stops as soon as an address names a post, so the page itself is never downloaded. */
async function resolve(url: string, hop: Hop, signal?: AbortSignal): Promise<TikTokPost> {
  let post: TikTokPost | null = null;
  const stopAtPost: Hop = async (next, options) => {
    const parsed = parseTikTok(next.href);
    if (parsed?.kind === "post") { post = parsed; return { status: 200, contentType: "", bytes: Buffer.alloc(0) }; }
    return hop(next, options);
  };
  await safeFetch(url, { hosts: TIKTOK_HOSTS, maxBytes: 64 * 1024, signal }, stopAtPost);
  if (!post) throw new HttpError(404, "not_a_post", "That link does not lead to a TikTok post. It may have expired.");
  return post;
}

/** Creator and title from TikTok's public oEmbed endpoint. Its HTML is ignored. */
export async function lookUpTikTok(input: string, o: { signal?: AbortSignal; hop?: Hop } = {}): Promise<TikTokInfo> {
  const hop = o.hop ?? httpsHop(), parsed = parseTikTok(input);
  if (!parsed) throw badRequest("Paste the link of one TikTok post, such as tiktok.com/@name/video/123.");
  const post = parsed.kind === "short" ? await resolve(parsed.url, hop, o.signal) : parsed;
  const url = canonicalUrl(post);
  const r = await safeFetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, { hosts: ["www.tiktok.com"], maxBytes: 64 * 1024, accept: "application/json", signal: o.signal }, hop);
  if (r.status === 429) throw new HttpError(503, "busy", "TikTok is not answering right now. Try again in a minute, or use a screenshot.");
  if (r.status !== 200) throw new HttpError(404, "not_public", "TikTok does not share this post. It may be private, deleted or limited by region.");
  let raw: unknown;
  try { raw = JSON.parse(r.bytes.toString("utf8")); } catch { throw new HttpError(502, "bad_answer", "TikTok sent an answer that could not be read. Use a screenshot instead."); }
  const data = oembed.safeParse(raw);
  if (!data.success) throw new HttpError(502, "bad_answer", "TikTok sent an answer that could not be read. Use a screenshot instead.");
  const handle = /^https:\/\/www\.tiktok\.com\/@([A-Za-z0-9._]{1,32})$/.exec(data.data.author_url ?? "")?.[1] ?? post.creator;
  return {
    id: post.id, url: canonicalUrl({ id: post.id, creator: handle }), title: data.data.title?.trim() || null,
    creator: data.data.author_name?.trim() || handle, creatorUrl: handle ? `https://www.tiktok.com/@${handle}` : null,
  };
}
