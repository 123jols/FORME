import { syncCatalogue } from "./catalogue";
import { systemTx } from "./db";
import { runDue } from "./jobs";
import { emptyTrash } from "./media";

/** Daily upkeep. Every step can be repeated. */
export async function upkeep(): Promise<{ jobs: number; garments: number; files: number }> {
  const garments = await systemTx(async (q) => {
    await q("delete from app_private.rate_limits where reset_at < now()");
    await q("delete from public.share_links where least(expires_at, revoked_at) < now() - interval '30 days'");
    await q("delete from public.generation_jobs where updated_at < now() - interval '7 days' and guest_key is not null");
    await q("delete from public.generation_jobs where updated_at < now() - interval '90 days' and state in ('completed','failed','cancelled')");
    // It can point at a private photo. Without it the job cannot be started again.
    await q("update public.generation_jobs set input = '{}' where state = 'failed' and input <> '{}' and updated_at < now() - interval '24 hours'");
    await q("delete from public.media where expires_at < now()");
    // Pictures that were replaced or whose record is gone. A week leaves room for an undo and for an upload whose record follows later.
    await q(`delete from public.media m where m.kind in ('thumb', 'closet', 'cover', 'post') and m.created_at < now() - interval '7 days'
      and not exists (select 1 from public.outfits x where x.user_id = m.user_id and x.thumb_path = m.path)
      and not exists (select 1 from public.closet_items x where x.user_id = m.user_id and x.image_path = m.path)
      and not exists (select 1 from public.closet_images x where x.user_id = m.user_id and x.path = m.path)
      and not exists (select 1 from public.collections x where x.user_id = m.user_id and x.cover_path = m.path)
      and not exists (select 1 from public.posts x where x.user_id = m.user_id and x.image_path = m.path)`);
    const [{ local }] = await q<{ local: boolean }>("select to_regclass('auth.local_sessions') is not null as local");
    if (local) await q("delete from auth.local_sessions where expires_at < now()");
    if (local) await q("delete from auth.local_links where expires_at < now()");
    return syncCatalogue(q);
  });
  return { garments, jobs: await runDue(), files: await emptyTrash() };
}
