/** A signed cookie that remembers, for a short while, what this very browser did. It proves nothing alone and opens nothing alone. */
import { createHash } from "node:crypto";
import { sign, verify } from "../security";

/** signup: typed this address into the signup form. typed: with this password, see typed(). recovery: opened a reset link of this account. */
export type Ticket = "signup" | "typed" | "recovery";
/** Address and password in one. Only its signature goes into the cookie, which nobody can check a guess against without the key of the server. */
export const typed = (email: string, password: string) => createHash("sha256").update(`${email.toLowerCase()}\n${password}`).digest("hex");
const SECONDS: Record<Ticket, number> = { signup: 24 * 3600, typed: 24 * 3600, recovery: 15 * 60 };
const text = (kind: Ticket, about: string, until: string) => `ticket\n${kind}\n${about.toLowerCase()}\n${until}`;
const set = (request: Request, kind: Ticket, value: string, seconds: number) => {
  const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https" || !!process.env.VERCEL;
  return `forme_${kind}=${value}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? "; Secure" : ""}`;
};
export function giveTicket(request: Request, kind: Ticket, about: string): string {
  const until = String(Math.floor(Date.now() / 1000) + SECONDS[kind]);
  return set(request, kind, `${until}.${sign(text(kind, about, until))}`, SECONDS[kind]);
}
export const dropTicket = (request: Request, kind: Ticket) => set(request, kind, "", 0);
export function hasTicket(request: Request, kind: Ticket, about: string): boolean {
  const m = new RegExp(`(?:^|;\\s*)forme_${kind}=(\\d+)\\.([\\w-]+)(?:;|$)`).exec(request.headers.get("cookie") ?? "");
  return !!m && Number(m[1]) * 1000 > Date.now() && verify(text(kind, about, m[1]), m[2]);
}
