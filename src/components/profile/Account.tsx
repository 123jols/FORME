"use client";
import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { say } from "@/components/discover/posts";
import { toast } from "@/components/shell/toast";
import { adoptAccountData, api, bringGuestData, signIn, signOut, signUp, syncNow, useAccount } from "@/lib/sync";

const MIN = 10;
type Mode = "in" | "up" | "reset";
const TITLE: Record<Mode, string> = { in: "Sign in", up: "Create an account", reset: "Reset your password" };

/** Runs one request at a time and keeps its error beside the form. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setError(null); try { await f(); return true; } catch (e) { setError(say(e)); return false; } finally { setBusy(false); } };
  return { busy, error, setError, run };
}
export function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  return <label className="text-small text-ink-soft">{label}<input {...input} className="field" />{hint && <span className="block pt-1 text-muted">{hint}</span>}</label>;
}

export function SignIn() {
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const { busy, error, setError, run } = useTask();
  const go = (m: Mode) => { setMode(m); setError(null); setSent(null); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "up" && password.length < MIN) { setError(`Use at least ${MIN} characters.`); return; }
    void run(async () => {
      if (mode === "in") await signIn(email, password);
      else if (mode === "up") { if ((await signUp(email, password)).needsConfirmation) setSent("Open the link in the mail we just sent to finish."); }
      else { await api("/api/auth/password", { json: { email } }); setSent("If that address has an account, a mail with a link is on its way."); }
      setPassword("");
    });
  };
  if (sent) return <div className="grid max-w-sm gap-4"><p role="status" className="text-lead">{sent}</p><button type="button" className="btn justify-self-start" onClick={() => go("in")}>Back to sign in</button></div>;
  return (
    <form onSubmit={submit} className="grid max-w-sm gap-5">
      <h2 className="font-display text-title">{TITLE[mode]}</h2>
      <p className="text-ink-soft">{mode === "reset" ? "Enter your address and we send you a link." : "An account keeps your looks and closet on every device. Everything also works without one."}</p>
      <Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      {mode !== "reset" && <Field label="Password" name="password" type="password" required autoComplete={mode === "in" ? "current-password" : "new-password"} hint={mode === "up" ? `At least ${MIN} characters` : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <button type="submit" data-testid="account-submit" className="btn btn-solid justify-self-start" disabled={busy}>{busy ? "One moment" : mode === "reset" ? "Send the link" : TITLE[mode]}</button>
      <div className="flex flex-wrap gap-x-6">
        {(["in", "up", "reset"] as const).filter((m) => m !== mode).map((m) => <button key={m} type="button" className="btn" onClick={() => go(m)}>{m === "reset" ? "Forgot your password" : TITLE[m]}</button>)}
      </div>
    </form>
  );
}

/** `recovering`: the person came from a mail, so the old password is not asked for. */
export function NewPassword({ recovering, onDone }: { recovering: boolean; onDone(): void }) {
  const [current, setCurrent] = useState(""), [next, setNext] = useState("");
  const { busy, error, setError, run } = useTask();
  return (
    <form className="grid max-w-sm gap-5" onSubmit={async (e) => {
      e.preventDefault();
      if (next.length < MIN) { setError(`Use at least ${MIN} characters.`); return; }
      if (await run(() => api("/api/auth/password", { method: "PUT", json: recovering ? { next } : { current, next } }))) { toast("Password changed. Other devices are signed out."); onDone(); }
    }}>
      {!recovering && <Field label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />}
      <Field label="New password" type="password" autoComplete="new-password" required hint={`At least ${MIN} characters`} value={next} onChange={(e) => setNext(e.target.value)} />
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <button type="submit" className="btn btn-solid justify-self-start" disabled={busy}>Save the password</button>
    </form>
  );
}

/** Nothing is sent or replaced until one of these is pressed. */
export function DataQuestion() {
  const { question, user } = useAccount();
  const [sure, setSure] = useState(false);
  const { busy, error, run } = useTask();
  if (!question || !user) return null;
  const guest = question === "guest-data";
  const button = (label: string, f: () => Promise<void>, kind = "") => <button type="button" className={`btn ${kind}`} disabled={busy} onClick={() => void run(f)}>{label}</button>;
  const answers: ReactNode = sure
    ? <>{button("Yes, replace it", adoptAccountData, "text-danger")}<button type="button" className="btn" onClick={() => setSure(false)}>Go back</button></>
    : <>{guest ? button("Add them to my account", bringGuestData, "btn-solid") : button("Sign out", signOut, "btn-solid")}<button type="button" className="btn" onClick={() => setSure(true)}>Use only what is in the account</button></>;
  return (
    <section aria-labelledby="data-question" className="grid max-w-lg gap-4 border-y border-line py-8">
      <h2 id="data-question" className="font-display text-title">{sure ? "Replace what is in this browser?" : guest ? "There is work in this browser" : "This browser holds another account's data"}</h2>
      <p className="text-ink-soft">{sure ? "The looks, closet and calendar saved here are removed and those of your account take their place." : guest ? `You made looks or closet entries here before signing in as ${user.email}. Add them to the account?` : `You are signed in as ${user.email}. Nothing has been sent or changed.`}</p>
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">{answers}</div>
    </section>
  );
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export function SyncStatus() {
  const { sync, syncedAt, message, report, question } = useAccount();
  if (question) return null;
  const notes = report ? [
    report.waiting > 0 && `Pictures still waiting to be sent: ${report.waiting}.`, report.refused > 0 && `Pictures that could not be stored and stay on this device: ${report.refused}.`,
    report.conflicts > 0 && `${count(report.conflicts, "item", "items")} changed on two devices. The other copy is kept among the versions.`, report.rejected.length > 0 && `Not accepted by the server: ${count(report.rejected.length, "item", "items")}.`,
  ].filter((n): n is string => !!n) : [];
  return (
    <div role="status" className="text-small text-ink-soft">
      <p>{sync === "syncing" ? "Syncing" : sync === "failed" ? message : syncedAt ? `Synced at ${new Date(syncedAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}` : "Not synced yet"}
        {sync !== "syncing" && <button type="button" className="btn ml-5" onClick={() => void syncNow()}>Sync now</button>}</p>
      {notes.map((n) => <p key={n}>{n}</p>)}
    </div>
  );
}
/** Signing out clears this browser, so that is said before it happens. */
export function SignOutButton() {
  const { busy, error, run } = useTask(), [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" data-testid="sign-out" className="btn" onClick={() => setAsking(true)}>Sign out</button>;
  return (
    <div role="group" aria-labelledby="sign-out-what" className="grid max-w-md gap-2 pt-2">
      <p id="sign-out-what" className="text-ink-soft">Your looks and clothes stay in your account and are removed from this browser. Anything the account could not store stays here, and never moves to another account.</p>
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <div className="flex gap-x-6"><button type="button" data-testid="sign-out-yes" className="btn btn-solid" disabled={busy} onClick={() => void run(signOut)}>{busy ? "Signing out" : "Sign out"}</button><button type="button" className="btn" disabled={busy} onClick={() => setAsking(false)}>Stay signed in</button></div>
    </div>
  );
}
