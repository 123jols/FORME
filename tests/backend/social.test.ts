import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { json, systemTx, withUser, type Q } from "@/server/db";
import { upkeep } from "@/server/cron";
import { publicOutfit } from "@/server/public-look";
import { readPosts, showPosts } from "@/server/social";
import { zip } from "@/server/zip";
import { freshBackend, START_MS, look, newUser } from "./harness";

let stop: () => Promise<void>, ana: string, ben: string, mod: string;
const outfit = json(publicOutfit(look("l1")));
const as = <T,>(user: string | null, sql: string, params: (string | number | boolean | null)[] = []) => withUser(user, (q) => q<T>(sql, params));
const post = async (user: string, title = "Look") => (await as<{ id: string }>(user, "insert into posts (user_id, title, outfit) values (auth.uid(), $1, $2::text::jsonb) returning id", [title, outfit]))[0].id;
const approve = (target: string, id: string, action = "approve") => as(mod, "select app_private.moderate($1, $2, $3, null)", [target, id, action]);
const sees = async (user: string | null, id: string) => (await as(user, "select id from posts where id = $1", [id])).length === 1;
const view = async (user: string | null, id: string) => (await showPosts(await withUser(user, (q: Q) => readPosts(q, "p.id = $1", [id], 1))))[0];

beforeAll(async () => {
  stop = await freshBackend();
  [ana, ben, mod] = [await newUser("ana"), await newUser("ben"), await newUser("mod")];
  await systemTx((q) => q("insert into app_private.moderators (user_id) values ($1)", [mod]));
  for (const [u, h] of [[ana, "ana"], [ben, "ben"]]) { await as(u, "update profiles set handle = $1, is_public = true where user_id = auth.uid()", [h]); await approve("profile", u); }
}, START_MS);
afterAll(() => stop());

describe("public content", () => {
  it("stays hidden until a moderator approves it, and again after an edit", async () => {
    const id = await post(ana);
    expect([await sees(ana, id), await sees(ben, id), await sees(null, id)]).toEqual([true, false, false]);
    await approve("post", id);
    expect([await sees(ben, id), await sees(null, id)]).toEqual([true, true]);
    await as(ana, "update posts set title = 'Changed' where id = $1", [id]);
    expect(await sees(ben, id)).toBe(false);
    await approve("post", id);
    await approve("post", id, "hide");
    expect(await sees(ben, id)).toBe(false);
  });
  it("lets nobody approve, publish or moderate by themselves, even with direct SQL", async () => {
    const id = await post(ana);
    for (const sql of ["update posts set status = 'approved'", "update posts set published_at = now()", "update profiles set review_status = 'approved'", "insert into posts (user_id, title, outfit, status) select auth.uid(), 'x', outfit, 'approved' from posts limit 1", "insert into app_private.moderators values (auth.uid())"])
      await expect(as(ana, sql), sql).rejects.toMatchObject({ code: "42501" });
    await expect(as(ana, "select app_private.moderate('post', $1, 'approve', null)", [id])).rejects.toMatchObject({ code: "42501" });
    await expect(as(ana, "insert into media (user_id, path, kind, mime, bytes, width, height) values (auth.uid(), auth.uid()::text || '/x', 'post', 'image/webp', 1, 1, 1)")).rejects.toMatchObject({ code: "42501" });
  });
  it("refuses private fields in a public outfit", async () => {
    for (const extra of [{ bodyProfileId: "b" }, { note: "n" }, { source: {} }, { items: [{ garmentId: "a", closetItemId: "c" }] }, { items: [{ garmentId: "a", size: "L" }] }])
      await expect(as(ana, "insert into posts (user_id, title, outfit) values (auth.uid(), 'x', $1::text::jsonb)", [json({ ...publicOutfit(look("l1")), ...extra })])).rejects.toMatchObject({ code: "23514" });
  });
  it("counts likes and comments from rows, and tells the author", async () => {
    const id = await post(ana, "Counted");
    await expect(as(ben, "insert into post_likes (post_id, user_id) values ($1, auth.uid())", [id])).rejects.toMatchObject({ code: "42501" });
    await approve("post", id);
    for (const u of [ana, ben]) await as(u, "insert into post_likes (post_id, user_id) values ($1, auth.uid())", [id]);
    const [c] = await as<{ id: string }>(ben, "insert into comments (post_id, user_id, body) values ($1, auth.uid(), 'Nice') returning id", [id]);
    expect(await view(ana, id)).toMatchObject({ likes: 2, comments: 0 });
    expect(await view(null, id), "a visitor without an account reads it too").toMatchObject({ title: "Counted", likes: 2, liked: false, saved: false, mine: false });
    expect(await as(ana, "select id from comments where post_id = $1", [id])).toEqual([]);
    await approve("comment", c.id);
    expect(await view(ana, id)).toMatchObject({ likes: 2, comments: 1, liked: true });
    expect((await as<{ kind: string }>(ana, "select kind from notifications where post_id = $1 order by kind", [id])).map((x) => x.kind)).toEqual(["comment", "like", "post_approved"]);
    await as(ben, "delete from post_likes where post_id = $1 and user_id = auth.uid()", [id]);
    expect((await view(ana, id)).likes).toBe(1);
  });
  it("runs a poll: one vote each, totals only after voting, options fixed once approved", async () => {
    const [{ id }] = await as<{ id: string }>(ana, "insert into posts (user_id, kind, title) values (auth.uid(), 'poll', 'Tonight?') returning id");
    const option = async (n: number) => (await as<{ id: string }>(ana, "insert into poll_options (post_id, position, label, outfit) values ($1, $2, $3, $4::text::jsonb) returning id", [id, n, `Fit ${n}`, outfit]))[0].id;
    const [a, b] = [await option(0), await option(1)];
    await approve("post", id);
    await expect(option(2)).rejects.toMatchObject({ code: "42501" });
    expect((await view(ben, id)).options.map((o) => o.votes)).toEqual([null, null]);
    await as(ben, "insert into poll_votes (post_id, user_id, option_id) values ($1, auth.uid(), $2)", [id, a]);
    await expect(as(ben, "insert into poll_votes (post_id, user_id, option_id) values ($1, auth.uid(), $2)", [id, b])).rejects.toMatchObject({ code: "23505" });
    await as(ben, "update poll_votes set option_id = $2 where post_id = $1", [id, b]);
    expect((await view(ben, id)).options.map((o) => o.votes)).toEqual([0, 1]);
    await systemTx((q) => q("update posts set closes_at = now() - interval '1 minute' where id = $1", [id]));
    await expect(as(mod, "insert into poll_votes (post_id, user_id, option_id) values ($1, auth.uid(), $2)", [id, a])).rejects.toMatchObject({ code: "42501" });
  });
  it("blocks in both directions and ends follows", async () => {
    const id = await post(ana, "Blocked");
    await approve("post", id);
    await as(ben, "insert into follows (follower_id, followee_id) values (auth.uid(), $1)", [ana]);
    await as(ana, "insert into blocks (blocker_id, blocked_id) values (auth.uid(), $1)", [ben]);
    expect(await sees(ben, id)).toBe(false);
    expect(await as(ana, "select 1 from profiles where user_id = $1", [ben])).toEqual([]);
    expect(await as(ben, "select 1 from follows")).toEqual([]);
    await expect(as(ben, "insert into follows (follower_id, followee_id) values (auth.uid(), $1)", [ana])).rejects.toMatchObject({ code: "42501" });
    await as(ana, "delete from blocks where blocked_id = $1", [ben]);
    expect(await sees(ben, id)).toBe(true);
  });
  it("takes reports, shows them to moderators, and closes them with the decision", async () => {
    const id = await post(ana, "Reported");
    await approve("post", id);
    await as(ben, "insert into reports (reporter_id, post_id, reason) values (auth.uid(), $1, 'spam')", [id]);
    expect(await as(ana, "select 1 from reports")).toEqual([]);
    expect(await as(mod, "select 1 from reports where status = 'open'")).toHaveLength(1);
    await approve("post", id, "hide");
    expect(await as(mod, "select 1 from reports where status = 'open'")).toEqual([]);
  });
});

describe("upkeep", () => {
  it("fills the catalogue from the manifest and can run twice", async () => {
    await upkeep();
    const first = await upkeep();
    expect(first.garments).toBeGreaterThan(0);
    const rows = await as<{ garments: number; variants: number; assets: number }>(null, "select (select count(*)::int from garments) as garments, (select count(*)::int from garment_variants) as variants, (select count(*)::int from garment_assets) as assets");
    expect(rows[0].garments).toBe(first.garments);
    expect(rows[0].variants).toBeGreaterThan(0);
    expect(rows[0].assets).toBeGreaterThan(0);
  });
});

describe("export file", () => {
  it("is a ZIP that another program opens", async () => {
    const parts: Uint8Array[] = [];
    async function* files() { yield { name: "data.json", bytes: Buffer.from('{"a":"ñ"}') }; yield { name: "images/closet/x.webp", bytes: Buffer.from([0, 255, 7]) }; }
    for await (const p of zip(files())) parts.push(p);
    const dir = mkdtempSync(join(tmpdir(), "forme-zip-")), file = join(dir, "a.zip");
    writeFileSync(file, Buffer.concat(parts));
    const script = "import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print([(n, z.read(n).hex()) for n in z.namelist()])";
    const out = execFileSync("python", ["-I", "-c", script, file], { encoding: "utf8" });
    rmSync(dir, { recursive: true, force: true });
    expect(out).toContain(`('data.json', '${Buffer.from('{"a":"ñ"}').toString("hex")}')`);
    expect(out).toContain("('images/closet/x.webp', '00ff07')");
  });
});
