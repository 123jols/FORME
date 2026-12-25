"use client";
import { useEffect, useState } from "react";
import { say } from "@/components/discover/posts";
import { api } from "@/lib/sync";
import { Field, useTask } from "./Account";

interface Me { handle: string | null; displayName: string | null; bio: string | null; isPublic: boolean; reviewStatus: string; followers: number; following: number }
interface Draft { handle: string; displayName: string; bio: string; isPublic: boolean }
const STATUS: Record<string, string> = { pending: "Waiting for a moderator. Only you can see it until then.", approved: "Visible to everyone.", rejected: "A moderator did not accept it. Change it and it is looked at again.", hidden: "Hidden by a moderator." };

/** Private until the person switches it on. */
export function PublicProfile() {
  const [me, setMe] = useState<Me | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { busy, error, setError, run } = useTask();
  useEffect(() => {
    const abort = new AbortController();
    api<Me>("/api/profile", { signal: abort.signal }).then(setMe, (e: unknown) => { if (!abort.signal.aborted) setFailed(say(e)); });
    return () => abort.abort();
  }, []);
  if (failed) return <p role="alert" className="text-ink-soft">{failed}</p>;
  if (!me) return <p role="status" className="text-ink-soft">Loading your profile</p>;
  if (!draft) return (
    <div className="grid max-w-md gap-2">
      <p className="text-lead">{me.displayName || "No name yet"}{me.handle && <span className="text-muted"> @{me.handle}</span>}</p>
      {me.bio && <p className="text-ink-soft">{me.bio}</p>}
      <p className="text-small text-muted">{me.isPublic ? STATUS[me.reviewStatus] ?? "" : "Private. Nobody else can see it."}</p>
      {me.isPublic && <p className="text-small text-muted">{me.followers} {me.followers === 1 ? "follower" : "followers"}, {me.following} following</p>}
      <button type="button" className="btn justify-self-start" onClick={() => setDraft({ handle: me.handle ?? "", displayName: me.displayName ?? "", bio: me.bio ?? "", isPublic: me.isPublic })}>Edit profile</button>
    </div>
  );
  return (
    <form className="grid max-w-md gap-5" onSubmit={(e) => {
      e.preventDefault();
      const handle = draft.handle.trim().toLowerCase();
      if (handle ? !/^[a-z0-9_]{3,24}$/.test(handle) : draft.isPublic) { setError("The handle needs 3 to 24 letters, numbers or underscores."); return; }
      if (draft.isPublic && !draft.displayName.trim()) { setError("A public profile needs a name."); return; }
      void run(async () => { setMe(await api<Me>("/api/profile", { method: "PATCH", json: { ...draft, handle: handle || null } })); setDraft(null); });
    }}>
      <Field label="Name people see" maxLength={60} value={draft.displayName} onChange={(e) => setDraft({ ...draft, displayName: e.target.value })} />
      <Field label="Handle" maxLength={24} autoCapitalize="none" autoComplete="off" value={draft.handle} onChange={(e) => setDraft({ ...draft, handle: e.target.value })} />
      <label className="text-small text-ink-soft">About<textarea className="field" rows={3} maxLength={300} value={draft.bio} onChange={(e) => setDraft({ ...draft, bio: e.target.value })} /></label>
      <label className="flex min-h-hit items-center gap-3"><input type="checkbox" className="size-5 accent-[var(--ink)]" checked={draft.isPublic} onChange={(e) => setDraft({ ...draft, isPublic: e.target.checked })} />Public, so I can share looks</label>
      <p className="text-small text-muted">People see your name, handle, text and the looks you post. Your body, closet, notes and calendar are never part of it.</p>
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <div className="flex items-center gap-6"><button type="submit" className="btn btn-solid" disabled={busy}>Save profile</button><button type="button" className="btn" onClick={() => { setDraft(null); setError(null); }}>Cancel</button></div>
    </form>
  );
}
