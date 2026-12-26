/** Supabase Auth. Written against the installed client; not yet tried on a hosted project. */
import { randomBytes } from "node:crypto";
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../config";
import { systemTx } from "../db";
import { HttpError, unavailable } from "../security";
import { hasTicket } from "./ticket";
import { nameNew } from "./name";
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
/** Known to nobody, and with every kind of character a project may ask for. */
const noPassword = () => `${randomBytes(32).toString("base64url")}aA1!`;
/**
 * Supabase keeps the first password when somebody signs up again before the address is confirmed. Which of the two owns the address is not known,
 * so neither password counts and the person who opens the link chooses a new one.
 */
async function contest(userId: string): Promise<void> {
  const { error } = await adminClient().auth.admin.updateUserById(userId, { password: noPassword(), app_metadata: { choose_password: true } });
  if (error) throw outage();
}
const confirmUrl = () => `${supabaseConfig()!.origin}/api/auth/confirm`;

export const supabaseAuth: AuthAdapter = {
  async signUp(request, email, password, name) {
    const { client, cookies } = open(request), signup = randomBytes(16).toString("hex");
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: confirmUrl(), data: { signup } } });
    if (error) {
      // A mail to this address left a moment ago, or the project sent too many. Saying so would tell that the address is known.
      if (error.code === "over_email_send_rate_limit") {
        const [open] = await systemTx((q) => q<{ id: string }>("select id from auth.users where lower(email) = lower($1) and email_confirmed_at is null", [email]));
        if (open) await contest(open.id);
        return { user: null, cookies: [], needsConfirmation: true };
      }
      if (error.code === "user_already_exists" || error.code === "email_exists") return { user: null, cookies: [], needsConfirmation: true };
      if (error.code === "weak_password") throw new HttpError(400, "weak_password", "That password is too easy to guess.");
      throw outage();
    }
    // An account made by an earlier signup still carries that one's mark. Without identities it is an owner's, who only gets a mail.
    if (!data.session && data.user?.identities?.length && data.user.user_metadata?.signup !== signup) await contest(data.user.id);
    // Only the signup that made the account names it.
    if (name && data.user?.user_metadata?.signup === signup) await systemTx((q) => nameNew(q, data.user!.id, name));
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
    const signedIn = (await supabaseAuth.current(request)).user, { client, cookies } = open(request);
    const { data } = await client.auth.verifyOtp({ token_hash: tokenHash, type }), user = data.user;
    if (!user || !data.session) return { user: null, cookies: [] };
    const other = !!signedIn && signedIn.id !== user.id;
    // The link that confirms an address may be a reset link. The password from before is then not known to be the owner's.
    if (type === "recovery" && Date.now() - Date.parse(user.email_confirmed_at ?? "") < FRESH_SECONDS * 1000) {
      const { error } = await client.auth.updateUser({ password: noPassword() });
      if (error) { await client.auth.signOut({ scope: "local" }); throw outage(); }
    }
    if (!other && (type === "recovery" || (user.email && here(user.email)))) return { user: person(user), cookies: cookies(), choose: user.app_metadata?.choose_password === true };
    await client.auth.signOut({ scope: "local" });
    // Supabase has used the link up by now, so the page has to offer a new one.
    return type === "recovery" ? { user: null, cookies: [], other } : { user: person(user), cookies: [] };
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
