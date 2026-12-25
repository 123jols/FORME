"use client";
import { useState } from "react";
import { say } from "@/components/discover/posts";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { api, syncNow } from "@/lib/sync";

const DAYS = [{ id: "1", name: "1 day" }, { id: "14", name: "2 weeks" }, { id: "90", name: "3 months" }] as const;

/** A link that anyone can open until it ends. The server shows it once and stores only its hash. */
export function PrivateLink({ kind, id, onDone }: { kind: "look" | "collection"; id: string; onDone(): void }) {
  const [days, setDays] = useState<(typeof DAYS)[number]["id"]>("14");
  const [url, setUrl] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true); setError(null);
    try {
      await syncNow();
      setUrl(`${window.location.origin}/s/${(await api<{ token: string }>("/api/share", { json: { kind, id, days: Number(days) } })).token}`);
    } catch (e) { setError(say(e)); } finally { setBusy(false); }
  };
  if (url) return (
    <div className="grid gap-4"><p>Anyone with this link can see the {kind}. It is shown only now, so copy it.</p>
      <label className="text-small text-ink-soft">Link<input readOnly className="field" value={url} onFocus={(e) => e.target.select()} /></label>
      <div className="flex gap-6"><button type="button" className="btn btn-solid" onClick={() => void navigator.clipboard.writeText(url).then(() => toast("Link copied"), () => toast("Select the link and copy it yourself.", { tone: "error" }))}>Copy link</button><button type="button" className="btn" onClick={onDone}>Done</button></div>
      <p className="text-small text-muted">You can end it earlier in Settings.</p></div>
  );
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void make(); }}>
      <Choice label="Works for" options={DAYS} value={days} onChange={(v) => setDays(v)} />
      <p className="text-small text-muted">Your notes, sizes, body and closet are never included.</p>
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <button type="submit" className="btn btn-solid justify-self-start" disabled={busy}>{busy ? "One moment" : "Make the link"}</button>
    </form>
  );
}
