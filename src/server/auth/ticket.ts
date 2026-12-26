/** A signed cookie that remembers, for a short while, what this very browser did. It proves nothing alone and opens nothing alone. */
import { sign, verify } from "../security";

/** signup: typed this address into the signup form. recovery: opened a reset link of this account. */
export type Ticket = "signup" | "recovery";
const SECONDS: Record<Ticket, number> = { signup: 24 * 3600, recovery: 15 * 60 };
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
