import { afterAll, beforeAll, expect, it } from "vitest";
import { localAuth, verifyPassword } from "@/server/auth/local";
import { systemTx } from "@/server/db";
import { freshBackend, START_MS } from "./harness";

let stop: () => Promise<void>;
beforeAll(async () => { stop = await freshBackend(); }, START_MS);
afterAll(() => stop());
const request = (cookie?: string) => new Request("https://forme.test/", { headers: cookie ? { cookie: cookie.split(";")[0] } : {} });

it("signs up, in and out, and stores neither password nor token", async () => {
  const made = await localAuth.signUp(request(), "Ana@example.com", "correct horse battery");
  expect(made.cookies[0]).toMatch(/HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  await expect(localAuth.signUp(request(), "ana@EXAMPLE.com", "another password")).rejects.toMatchObject({ status: 409 });
  expect((await localAuth.signIn(request(), "ana@example.com", "wrong")).user).toBeNull();
  expect((await localAuth.signIn(request(), "nobody@example.com", "wrong")).user).toBeNull();
  const again = await localAuth.signIn(request(), "ana@example.com", "correct horse battery");
  expect((await localAuth.current(request(again.cookies[0]))).user?.id).toBe(made.user!.id);
  const [u] = await systemTx((q) => q<{ p: string; t: string }>("select encrypted_password as p, (select string_agg(token_hash, ',') from auth.local_sessions) as t from auth.users"));
  expect(u.p).toMatch(/^scrypt\$/);
  expect(u.t).not.toContain(again.cookies[0].split(/[=;]/)[1]);
  expect(await verifyPassword("correct horse battery", u.p)).toBe(true);
  await localAuth.signOut(request(again.cookies[0]));
  expect((await localAuth.current(request(again.cookies[0]))).user).toBeNull();
  expect((await localAuth.current(request(made.cookies[0]))).user).not.toBeNull();
});
it("ends every other session when the password changes", async () => {
  const one = await localAuth.signIn(request(), "ana@example.com", "correct horse battery"), two = await localAuth.signIn(request(), "ana@example.com", "correct horse battery");
  const [fresh] = await localAuth.changePassword(request(two.cookies[0]), two.user!, "a brand new password");
  for (const old of [one, two]) expect((await localAuth.current(request(old.cookies[0]))).user).toBeNull();
  expect((await localAuth.current(request(fresh))).user?.id).toBe(one.user!.id);
  expect(await localAuth.checkPassword(one.user!, "correct horse battery")).toBe(false);
});
it("does not accept an expired session", async () => {
  const s = await localAuth.signIn(request(), "ana@example.com", "a brand new password");
  await systemTx((q) => q("update auth.local_sessions set expires_at = now() - interval '1 second'"));
  expect((await localAuth.current(request(s.cookies[0]))).user).toBeNull();
});
