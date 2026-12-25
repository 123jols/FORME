import { z } from "zod";
import { outfitSchema } from "@/state/schema";
import { json, type Q } from "./db";
import { ids, uuid } from "./http";
import { notFound } from "./security";
import type { PublicOutfit } from "./public-look";
import { storage } from "./storage";

export const visibleText = (max: number) => z.string().trim().max(max);
export const newPost = z.object({
  kind: z.enum(["look", "poll"]).default("look"), title: visibleText(120).min(1), caption: visibleText(1000).default(""),
  /** The saved look it came from, only for the author. */ lookId: z.string().max(120).optional(), outfit: outfitSchema.optional(), mediaId: z.uuid().optional(),
  closesAt: z.iso.datetime().optional(), options: z.array(z.object({ label: visibleText(60).min(1), outfit: outfitSchema })).min(2).max(4).optional(),
}).refine((p) => (p.kind === "poll" ? !!p.options : !!p.outfit && !p.options), "A look needs an outfit, a poll needs two to four options.");

interface PostRow {
  id: string; user_id: string; kind: "look" | "poll"; title: string; caption: string; outfit: PublicOutfit | null; image_path: string | null; closes_at: Date | string | null;
  status: string; at: Date | string; page: string; handle: string | null; display_name: string | null; likes: number; comments: number; votes: Record<string, number>;
  liked: boolean; saved: boolean; my_vote: string | null; options: { id: string; label: string; outfit: PublicOutfit }[]; mine: boolean;
}
export interface PostView {
  id: string; kind: "look" | "poll"; title: string; caption: string; outfit: PublicOutfit | null; image: string | null; status: string; at: string; closesAt: string | null;
  author: { id: string; handle: string | null; name: string }; mine: boolean; liked: boolean; saved: boolean;
  /** Counted from real rows. */ likes: number; comments: number;
  /** votes stays null until the person has voted, owns the poll, or it has closed. */ options: { id: string; label: string; outfit: PublicOutfit; votes: number | null }[]; myVote: string | null;
}

/** Row level security decides which posts exist for this caller. Images are signed afterwards, outside the transaction. */
export async function readPosts(q: Q, where: string, params: string[], limit: number, order = "coalesce(p.published_at, p.created_at) desc, p.id desc"): Promise<PostRow[]> {
  // Visitors have no right to look at the tables of likes, saves and votes at all.
  const [{ me }] = await q<{ me: string | null }>("select auth.uid()::text as me");
  const own = me ? `exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid()) as liked,
      exists (select 1 from public.post_saves s where s.post_id = p.id and s.user_id = auth.uid()) as saved,
      (select v.option_id from public.poll_votes v where v.post_id = p.id and v.user_id = auth.uid()) as my_vote` : "false as liked, false as saved, null::uuid as my_vote";
  const rows = await q<PostRow>(
    `select p.id, p.user_id, p.kind, p.title, p.caption, p.outfit, p.image_path, p.closes_at, p.status, coalesce(p.published_at, p.created_at) as at,
      coalesce(p.published_at, p.created_at)::text || '_' || p.id as page, a.handle, a.display_name, coalesce(p.user_id = auth.uid(), false) as mine,
      ${own},
      (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'outfit', o.outfit) order by o.position), '[]') from public.poll_options o where o.post_id = p.id) as options
     from public.posts p left join public.profiles a on a.user_id = p.user_id where ${where} order by ${order} limit ${limit}`, params);
  if (!rows.length) return rows;
  const stats = await q<{ post_id: string; likes: number; comments: number; votes: Record<string, number> }>(
    `select * from app_private.post_stats(array(select v::uuid from ${ids(1)} as t(v)))`, [json(rows.map((r) => r.id))]);
  const by = new Map(stats.map((s) => [s.post_id, s]));
  return rows.map((r) => ({ ...r, likes: by.get(r.id)?.likes ?? 0, comments: by.get(r.id)?.comments ?? 0, votes: by.get(r.id)?.votes ?? {} }));
}
const iso = (v: Date | string) => new Date(v).toISOString();
export const showPosts = (rows: PostRow[]): Promise<PostView[]> => Promise.all(rows.map(async (r) => {
  const closed = r.closes_at !== null && new Date(r.closes_at).getTime() <= Date.now(), open = r.mine || r.my_vote !== null || closed;
  return {
    id: r.id, kind: r.kind, title: r.title, caption: r.caption, outfit: r.outfit, image: r.image_path ? await storage().signedUrl(r.image_path, 600) : null, status: r.status, at: iso(r.at),
    closesAt: r.closes_at && iso(r.closes_at), author: { id: r.user_id, handle: r.handle, name: r.display_name || r.handle || "" }, mine: r.mine, liked: r.liked, saved: r.saved,
    likes: r.likes, comments: r.comments, options: r.options.map((o) => ({ ...o, votes: open ? (r.votes[o.id] ?? 0) : null })), myVote: r.my_vote,
  };
}));

export interface Person { user_id: string; handle: string | null; display_name: string; bio: string; is_public: boolean; review_status: string }
/** By handle or id. Someone who is private, not approved yet or blocked does not exist. */
export async function findPerson(q: Q, key: string): Promise<Person> {
  const [p] = await q<Person>(`select user_id, handle, display_name, bio, is_public, review_status from public.profiles where ${key.includes("-") ? "user_id = $1" : "handle = lower($1)"}`, [key.includes("-") ? uuid(key) : key]);
  if (!p) throw notFound();
  return p;
}
