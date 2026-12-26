import type { LibraryData } from "@/contracts";
import { emptyLibrary } from "@/state/schema";
import type { SessionUser } from "./auth";
import { withUser, type Q } from "./db";
import { loadSettings, loadTaste } from "./library/sync";
import { load } from "./library/store";
import { storage } from "./storage";
import { zip, type ZipEntry } from "./zip";

/** Tables outside the library, with the column that names the owner. */
const MORE: Record<string, string> = {
  record_versions: "user_id", inspiration_imports: "user_id", rendered_images: "user_id", media: "user_id", posts: "user_id", poll_votes: "user_id", post_likes: "user_id",
  post_saves: "user_id", comments: "user_id", follows: "follower_id", blocks: "blocker_id", reports: "reporter_id", notifications: "user_id",
};

/** Everything stored about one person. `library` can be opened again by the app. */
export async function personalData(q: Q, user: SessionUser) {
  const all = async <K extends Parameters<typeof load>[1]>(kind: K) => (await load(q, kind, "true", [], "t.updated_at desc", 100_000)).map((r) => r.record);
  const settings = (await loadSettings(q))?.settings, taste = (await loadTaste(q, 0, 100_000)).map((t) => t.event);
  const verdict = (v: string) => taste.flatMap((t) => (t.verdict === v && t.outfit ? [{ lookId: t.lookId, at: t.at, outfit: t.outfit }] : []));
  const profiles = (await all("profiles")) as LibraryData["profiles"], base = emptyLibrary();
  const library = {
    looks: await all("looks"), collections: await all("collections"), closet: await all("closet"), wishlist: await all("wishlist"), calendar: await all("calendar"), wears: await all("wears"),
    profiles: profiles.length ? profiles : base.profiles, activeProfileId: settings?.activeProfileId ?? base.activeProfileId, preferences: settings?.preferences ?? base.preferences,
    liked: verdict("liked"), dismissed: verdict("dismissed"), deleted: {}, ...(settings?.layout ? { layout: settings.layout } : {}), ...(settings?.onboarding ? { onboarding: settings.onboarding } : {}),
  };
  const more: Record<string, unknown[]> = {};
  for (const [table, owner] of Object.entries(MORE)) more[table] = (await q<{ r: unknown }>(`select to_jsonb(t) as r from public.${table} t where t.${owner} = auth.uid()`)).map((x) => x.r);
  more.poll_options = (await q<{ r: unknown }>("select to_jsonb(o) as r from public.poll_options o join public.posts p on p.id = o.post_id where p.user_id = auth.uid()")).map((x) => x.r);
  more.share_links = await q("select id, kind, target_id, expires_at, revoked_at, created_at from public.share_links where user_id = auth.uid()");
  more.jobs = await q("select id, kind, provider, state, input, result, error, created_at, updated_at from public.generation_jobs where user_id = auth.uid()");
  const [profile] = await q("select handle, display_name, bio, is_public, review_status, created_at from public.profiles where user_id = auth.uid()");
  return {
    format: "forme-export", version: 1, exportedAt: new Date().toISOString(), account: { id: user.id, email: user.email }, profile, library, versions: await all("versions"),
    wardrobe: settings && { favorites: settings.favorites, recent: settings.recent, memory: settings.memory, wearing: settings.wearing }, ...more,
  };
}

export async function exportZip(user: SessionUser): Promise<ReadableStream<Uint8Array>> {
  const data = await withUser(user.id, (q) => personalData(q, user));
  const media = data as unknown as { media: { path: string }[] };
  async function* files(): AsyncGenerator<ZipEntry> {
    yield { name: "data.json", bytes: Buffer.from(JSON.stringify(data, null, 1)) };
    for (const { path } of media.media) {
      const bytes = await storage().read(path);
      if (bytes) yield { name: `images/${path.slice(user.id.length + 1)}`, bytes };
    }
  }
  const parts = zip(files());
  return new ReadableStream({
    async pull(c) { const { done, value } = await parts.next(); if (done) c.close(); else c.enqueue(value); },
    async cancel() { await parts.return(undefined); },
  });
}
