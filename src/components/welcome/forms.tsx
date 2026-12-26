"use client";
import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { DataQuestion, SignOutButton } from "@/components/profile/Account";
import type { LinkResult } from "@/components/profile/link-result";
import { authMessage, requestPasswordReset, resendVerification, setNewPassword, signIn, signInWith, signUp, useAccount, type SignInService } from "@/lib/sync";
import { useScreen } from "./screen";
import { Sheet } from "./Sheet";

const LEAST = 10, SOLID = "btn btn-solid h-cta w-full justify-center text-center";
const SERVICE: Record<SignInService, string> = { google: "Google", apple: "Apple" };

/** One request at a time; its error stays beside the form. */
function useTask() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setError(null); try { await f(); return true; } catch (e) { setError(authMessage(e)); return false; } finally { setBusy(false); } };
  return { busy, error, setError, run };
}
/** On a desk the first field has the focus. On a touch screen that would open the keyboard over the studio. */
function useFirstField() {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (matchMedia("(hover: hover) and (pointer: fine)").matches) ref.current?.querySelector("input")?.focus({ preventScroll: true }); }, []);
  return ref;
}
function Field({ label, end, ...input }: { label: string; end?: ReactNode } & ComponentProps<"input">) {
  return <label className="relative block text-small text-ink-soft">{label}<input {...input} className={`field text-[16px] text-ink ${end ? "pr-16" : ""}`} />{end}</label>;
}
function Password({ fresh, value, onChange, label = "Password" }: { fresh?: boolean; value: string; onChange(v: string): void; label?: string }) {
  const [seen, setSeen] = useState(false);
  return <Field label={label} name="password" type={seen ? "text" : "password"} required minLength={fresh ? LEAST : undefined} maxLength={200} autoComplete={fresh ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)}
    end={<button type="button" className="btn absolute bottom-0 right-0 text-ink" aria-pressed={seen} aria-label={seen ? "Hide password" : "Show password"} onClick={() => setSeen(!seen)}>{seen ? "Hide" : "Show"}</button>} />;
}
const Wrong = ({ children }: { children: string | null }) => children && <p role="alert" className="pt-2 text-small text-danger">{children}</p>;

interface Common { onGuest(): void }
/** No server here: say so, and go on as a guest. */
function NoAccounts({ onGuest, message }: Common & { message: string | null }) {
  return <Sheet title="No accounts here" sentence={message ?? "This site has no accounts. Everything you make stays in this browser."} action={<button type="button" data-testid="continue-guest" className={SOLID} onClick={onGuest}>Continue as guest</button>} />;
}
function Services() {
  const services = useAccount((a) => a.services), { error, run } = useTask();
  if (!services.length) return null;
  return <><div className="flex gap-3 pt-3">{services.map((x) => <button key={x} type="button" className="btn flex-1 justify-center border border-line-strong text-center" onClick={() => void run(() => signInWith(x))}>Continue with {SERVICE[x]}</button>)}</div><Wrong>{error}</Wrong></>;
}

export function SignInForm({ result, onForgot, onCreate, onVerify, onGuest }: Common & { /** What the link that led here came back with. */ result: LinkResult | null; onForgot(): void; onCreate(): void; onVerify(email: string): void }) {
  const { status, message, question } = useAccount(), form = useFirstField(), task = useTask(), { error, run } = task, busy = task.busy || status === "signed-in";
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  if (status === "unavailable") return <NoAccounts onGuest={onGuest} message={message} />;
  if (question) return <Sheet title="Welcome back."><DataQuestion /></Sheet>;
  if (result?.step === "sign-out") return <Sheet title="This link is for another account." sentence={result.text}><SignOutButton /></Sheet>;
  const submit = (e: FormEvent) => { e.preventDefault(); void run(() => signIn(email, password)); };
  return (
    <Sheet title="Welcome back." sentence={result ? <span role={result.bad ? "alert" : "status"}>{result.text}</span> : "Your wardrobe is waiting."}
      action={<button type="submit" form="welcome-form" data-testid="account-submit" className={SOLID} disabled={busy}>{busy ? "One moment" : "Sign in"}</button>}
      after={<><Services /><button type="button" className="btn" onClick={onCreate}>New to FORME? <span className="underline">Create an account</span></button></>}>
      <form id="welcome-form" ref={form} onSubmit={submit} className="grid gap-3">
        <Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Password value={password} onChange={setPassword} />
      </form>
      <Wrong>{error}</Wrong>
      <div className="flex justify-between">{error?.startsWith("Open the link") ? <button type="button" className="btn" onClick={() => onVerify(email)}>Send it again</button> : <span />}<button type="button" data-testid="forgot" className="btn" onClick={onForgot}>Forgot password?</button></div>
    </Sheet>
  );
}

export function SignUpForm({ onSent, onSignIn, onGuest }: Common & { onSent(email: string): void; onSignIn(): void }) {
  const { status, message } = useAccount(), form = useFirstField(), { busy, error, setError, run } = useTask();
  const [name, setName] = useState(""), [email, setEmail] = useState(""), [password, setPassword] = useState("");
  if (status === "unavailable") return <NoAccounts onGuest={onGuest} message={message} />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password.length < LEAST) return setError(`Use a password of ${LEAST} to 200 characters.`);
    void run(async () => { if ((await signUp(email, password, name.trim() || undefined)).needsConfirmation) onSent(email.trim()); });
  };
  return (
    <Sheet title="Let's get acquainted." sentence="Create a space for your wardrobe."
      action={<button type="submit" form="welcome-form" data-testid="account-submit" className={SOLID} disabled={busy}>{busy ? "One moment" : "Create Account"}</button>}
      after={<><Services /><div className="flex justify-between"><button type="button" className="btn" onClick={onSignIn}>Sign in instead</button><button type="button" data-testid="continue-guest" className="btn" onClick={onGuest}>Continue as guest</button></div></>}>
      <form id="welcome-form" ref={form} onSubmit={submit} className="grid gap-3">
        <Field label="Display name" name="name" autoComplete="nickname" maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Password fresh label={`Password, at least ${LEAST} characters`} value={password} onChange={setPassword} />
      </form>
      <Wrong>{error}</Wrong>
    </Sheet>
  );
}

export function ForgotForm({ onBack }: { onBack(): void }) {
  const form = useFirstField(), { busy, error, run } = useTask(), [email, setEmail] = useState(""), [sent, setSent] = useState(false);
  if (sent) return <Sheet title="Check your mail." sentence={`If ${email} has an account, a link to choose a new password is on its way.`} action={<button type="button" className={SOLID} onClick={onBack}>Back to sign in</button>} />;
  return (
    <Sheet title="Forgot your password?" sentence="Enter your address and we send you a link." action={<button type="submit" form="welcome-form" data-testid="account-submit" className={SOLID} disabled={busy}>{busy ? "One moment" : "Send the link"}</button>}>
      <form id="welcome-form" ref={form} onSubmit={(e) => { e.preventDefault(); void run(async () => { await requestPasswordReset(email); setSent(true); }); }}><Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></form>
      <Wrong>{error}</Wrong>
    </Sheet>
  );
}
/** Only after the link in the mail: the old password is not asked for. */
export function ResetForm({ onDone }: { onDone(): void }) {
  const form = useFirstField(), { busy, error, setError, run } = useTask(), [next, setNext] = useState("");
  return (
    <Sheet title="Choose a new password." sentence="Your other devices will be signed out." action={<button type="submit" form="welcome-form" data-testid="account-submit" className={SOLID} disabled={busy}>{busy ? "One moment" : "Save password"}</button>}>
      <form id="welcome-form" ref={form} onSubmit={(e) => { e.preventDefault(); if (next.length < LEAST) return setError(`Use a password of ${LEAST} to 200 characters.`); void run(() => setNewPassword(next)).then((ok) => { if (ok) onDone(); }); }}>
        <Password fresh label={`New password, at least ${LEAST} characters`} value={next} onChange={setNext} />
      </form>
      <Wrong>{error}</Wrong>
    </Sheet>
  );
}
export function Verify({ email, onOther, onSignIn }: { email: string; onOther(): void; onSignIn(): void }) {
  const { busy, error, run } = useTask(), [again, setAgain] = useState(false), desk = useScreen().kind === "desktop";
  return (
    <Sheet title="Check your mail." sentence={<>Open the link we sent to <span className="break-all text-ink">{email}</span>. Opened in this browser, it brings you straight on.</>}
      action={<button type="button" className={SOLID} onClick={onSignIn}>I opened the link</button>}
      after={<div className={`flex justify-between ${desk ? "" : "pb-2"}`}><button type="button" className="btn" disabled={busy || again} onClick={() => void run(async () => { await resendVerification(email); setAgain(true); })}>{again ? "Sent again" : "Send again"}</button><button type="button" className="btn" onClick={onOther}>Use another address</button></div>}>
      <Wrong>{error}</Wrong>
    </Sheet>
  );
}
