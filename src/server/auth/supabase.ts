/** Supabase Auth. Written against the installed client; not yet tried on a hosted project. */
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../config";
import { HttpError, unavailable } from "../security";
import type { AuthAdapter, SessionUser } from "./types";

const outage = () => unavailable("The account service is not reachable. Please try again.");
const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
export const adminClient = () => { const c = supabaseConfig()!; return createClient(c.url, c.secretKey, noSession); };

function open(request: Request) {
  const c = supabaseConfig()!, jar = new Map<string, string>();
  const client = createServerClient(c.url, c.publishableKey, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    cookies: {
      getAll: () => parseCookieHeader(request.headers.get("cookie") ?? "").map(({ name, value }) => ({ name, value: value ?? "" })),
      setAll: (all) => { for (const { name, value, options } of all) jar.set(name, serializeCookieHeader(name, value, options)); },
    },
  });
  return { client, cookies: () => [...jar.values()] };
}
const person = (u: { id: string; email?: string } | null): SessionUser | null => (u ? { id: u.id, email: u.email ?? "" } : null);
const RECOVERY_SECONDS = 15 * 60;
/** Mail links are the only one-time codes this app uses, and the confirmation link never opens a session, so a fresh one means recovery. */
function recovering(amr: unknown): boolean {
  return Array.isArray(amr) && amr.some((e: unknown) => {
    const { method, timestamp } = (typeof e === "object" && e ? e : {}) as { method?: unknown; timestamp?: unknown };
    return (method === "recovery" || method === "otp") && typeof timestamp === "number" && Date.now() / 1000 - timestamp < RECOVERY_SECONDS;
  });
}
const confirmUrl = () => `${supabaseConfig()!.origin}/api/auth/confirm`;

export const supabaseAuth: AuthAdapter = {
  async signUp(request, email, password) {
    const { client, cookies } = open(request);
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: confirmUrl() } });
    if (error) {
      if (error.code === "user_already_exists") throw new HttpError(409, "email_taken", "There is already an account with this email. Sign in instead.");
      if (error.code === "weak_password") throw new HttpError(400, "weak_password", "That password is too easy to guess.");
      throw outage();
    }
    return data.session ? { user: person(data.user), cookies: cookies() } : { user: null, cookies: cookies(), needsConfirmation: true };
  },
  async signIn(request, email, password) {
    const { client, cookies } = open(request);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error?.code === "email_not_confirmed") return { user: null, cookies: [], needsConfirmation: true };
    if (error && error.code !== "invalid_credentials") throw outage();
    return { user: person(data.user), cookies: cookies() };
  },
  async signOut(request) {
    const { client, cookies } = open(request);
    await client.auth.signOut({ scope: "local" });
    return cookies();
  },
  async current(request) {
    if (!/(?:^|;\s*)sb-/.test(request.headers.get("cookie") ?? "")) return { user: null, cookies: [] };
    const { client, cookies } = open(request);
    // Checks the signature of the token and refreshes it when it has run out.
    const { data } = await client.auth.getClaims();
    const claims = data?.claims;
    return { user: claims ? { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "", ...(recovering(claims.amr) ? { recovering: true } : {}) } : null, cookies: cookies() };
  },
  async checkPassword(user, password) {
    const c = supabaseConfig()!, client = createClient(c.url, c.publishableKey, noSession);
    const { data } = await client.auth.signInWithPassword({ email: user.email, password });
    if (data.session) await client.auth.signOut({ scope: "local" });
    return data.user?.id === user.id;
  },
  async changePassword(request, _user, password) {
    const { client, cookies } = open(request);
    const { error } = await client.auth.updateUser({ password });
    if (error) throw new HttpError(400, "weak_password", "That password was not accepted. Choose a different, longer one.");
    await client.auth.signOut({ scope: "others" });
    return cookies();
  },
  async requestReset(request, email) {
    const { client, cookies } = open(request);
    // The answer is the same whether or not the address has an account.
    await client.auth.resetPasswordForEmail(email, { redirectTo: confirmUrl() });
    return cookies();
  },
  async confirm(request, tokenHash, type) {
    const { client, cookies } = open(request);
    const { data } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
    if (type === "recovery") return { user: person(data.user), cookies: cookies() };
    // Following a link must not sign anyone in: it could be somebody else's link, and this browser may hold private guest data.
    if (data.session) await client.auth.signOut({ scope: "local" });
    return { user: person(data.user), cookies: [] };
  },
  async deleteUser(user) {
    const { error } = await adminClient().auth.admin.deleteUser(user.id);
    if (error) throw outage();
  },
};
