import { createHash } from "node:crypto";
import { systemTx, withUser } from "./db";
import { loadOne } from "./library/store";
import { publicOutfit, sharedLook } from "./public-look";
import { HttpError } from "./security";

const gone = () => new HttpError(404, "link_gone", "This link has expired or was withdrawn.");
/** What a private link shows. Unknown, expired, revoked and emptied links all look the same. Usable from a page as well. */
export async function openShare(token: string) {
  if (!/^[\w-]{32}$/.test(token)) throw gone();
  const [link] = await systemTx((q) => q<{ user_id: string; kind: "look" | "collection"; target_id: string; expires_at: Date | string }>(
    "select user_id, kind, target_id, expires_at from public.share_links where token_hash = $1 and revoked_at is null and expires_at > now()", [createHash("sha256").update(token).digest("hex")]));
  if (!link) throw gone();
  // Read as the owner, so a link can never show more than its owner has.
  const content = await withUser(link.user_id, async (q) => {
    if (link.kind === "look") { const l = await loadOne(q, "looks", link.target_id); return l && { kind: "look" as const, look: sharedLook(l) }; }
    const c = await loadOne(q, "collections", link.target_id);
    if (!c) return null;
    const looks = [];
    // A look that is not saved is a starter look, which every copy of the app has: its id is enough.
    for (const id of c.lookIds.slice(0, 200)) { const l = await loadOne(q, "looks", id); looks.push(l ? publicOutfit(l) : { id }); }
    return { kind: "collection" as const, name: c.name, looks };
  });
  if (!content) throw gone();
  return { ...content, expiresAt: new Date(link.expires_at).toISOString() };
}
