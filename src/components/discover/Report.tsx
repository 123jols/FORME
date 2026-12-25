"use client";
import { useState } from "react";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { api, useAccount } from "@/lib/sync";
import { say } from "./posts";

const REASONS = [{ id: "spam", name: "Spam" }, { id: "harassment", name: "Harassment" }, { id: "nudity", name: "Nudity" }, { id: "hate", name: "Hate" }, { id: "privacy", name: "Privacy" }, { id: "copyright", name: "Copyright" }, { id: "other", name: "Something else" }] as const;
export interface Reportable { target: "post" | "comment" | "profile"; id: string }

/** Runs something that needs an account. A failure becomes a sentence. */
export function useAct() {
  const signedIn = useAccount((s) => s.status === "signed-in");
  return async (f: () => Promise<unknown>) => {
    if (!signedIn) { toast("Sign in on your profile page to do that."); return; }
    try { await f(); } catch (e) { toast(say(e), { tone: "error" }); }
  };
}

export function Report({ target, id, onDone }: Reportable & { onDone(): void }) {
  const act = useAct();
  const [reason, setReason] = useState<(typeof REASONS)[number]["id"] | null>(null), [details, setDetails] = useState("");
  return (
    <form className="grid gap-3 border-y border-line py-5" onSubmit={(e) => { e.preventDefault(); void act(async () => { await api("/api/reports", { json: { target, id, reason, details } }); onDone(); toast("Thank you. A moderator will look at it."); }); }}>
      <Choice label={`What is wrong with this ${target}?`} options={REASONS} value={reason} onChange={(v) => setReason(v)} />
      <label className="text-small text-ink-soft">Anything to add<input className="field" maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} /></label>
      <div className="flex gap-6"><button type="submit" className="btn underline underline-offset-4" disabled={!reason}>Send report</button><button type="button" className="btn" onClick={onDone}>Cancel</button></div>
    </form>
  );
}
