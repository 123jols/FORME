/** Supabase Auth. Written against the installed client; not yet tried on a hosted project. */
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../config";
import { HttpError, unavailable } from "../security";
import { hasTicket } from "./ticket";
import type { AuthAdapter, SessionUser, SignInService } from "./types";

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
const FRESH_SECONDS = 15 * 60;
/** The token says how and when the person signed in. */
function lately(amr: unknown, methods: string[]): boolean {
  return Array.isArray(amr) && amr.some((e: unknown) => {
    const { method, timestamp } = (typeof e === "object" && e ? e : {}) as { method?: unknown; timestamp?: unknown };
    return typeof method === "string" && methods.includes(method) && typeof timestamp === "number" && Date.now() / 1000 - timestamp < FRESH_SECONDS;
  });
}
const SERVICES: SignInService[] = ["google", "apple"];
let known: { until: number; list: SignInService[] } | null = null;
const confirmUrl = () => `${supabaseConfig()!.origin}/api/auth/confirm`;

export const supabaseAuth: AuthAdapter = {
  async signUp(request, email, password) {
    const { client, cookies } = open(request);
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: confirmUrl() } });
    if (error) {
      if (error.code === "user_already_exists" || error.code === "email_exists") return { user: null, cookies: [], needsConfirmation: true };
      if (error.code === "weak_password") throw new HttpError(400, "weak_password", "That password is too easy to guess.");
      throw outage();
    }
    return data.session ? { user: person(data.user), cookies: cookies() } : { user: null, cookies: cookies(), needsConfirmation: true, ...(data.user ? { madeId: data.user.id } : {}) };
  },
  async resend(request, email) {
    const { error } = await open(request).client.auth.resend({ type: "signup", email, options: { emailRedirectTo: confirmUrl() } });
    if (error && (error.status ?? 500) >= 500) throw outage();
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
    return { user: claims ? { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "", ...(lately(claims.amr, ["recovery", "otp"]) && hasTicket(request, "recovery", claims.sub) ? { recovering: true } : {}), ...(lately(claims.amr, ["oauth"]) ? { fresh: true } : {}) } : null, cookies: cookies() };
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
  async confirm(request, tokenHash, type, here) {
    const { client, cookies } = open(request);
    const { data } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
    if (type === "recovery" || (data.user?.email && here(data.user.email))) return { user: person(data.user), cookies: cookies() };
    if (data.session) await client.auth.signOut({ scope: "local" });
    return { user: person(data.user), cookies: [] };
  },
  async services() {
    if (known && known.until > Date.now()) return known.list;
    const c = supabaseConfig()!;
    let list: SignInService[] = [];
    // The project itself says what is switched on, so a button can never lead nowhere.
    try {
      const r = await fetch(`${c.url}/auth/v1/settings`, { headers: { apikey: c.publishableKey }, signal: AbortSignal.timeout(2500) });
      const { external } = (await r.json()) as { external?: Record<string, unknown> };
      list = SERVICES.filter((s) => external?.[s] === true);
    } catch { /* offered again once the service answers */ }
    known = { until: Date.now() + (list.length ? 10 : 1) * 60_000, list };
    return list;
  },
  async startService(request, service) {
    const { client, cookies } = open(request);
    const { data } = await client.auth.signInWithOAuth({ provider: service, options: { redirectTo: `${supabaseConfig()!.origin}/api/auth/callback`, skipBrowserRedirect: true } });
    if (!data.url) throw outage();
    return { url: data.url, cookies: cookies() };
  },
  async finishService(request, code) {
    const { client, cookies } = open(request);
    const { data } = await client.auth.exchangeCodeForSession(code);
    return { user: person(data.user), cookies: cookies() };
  },
  async deleteUser(user) {
    const { error } = await adminClient().auth.admin.deleteUser(user.id);
    if (error) throw outage();
  },
};
