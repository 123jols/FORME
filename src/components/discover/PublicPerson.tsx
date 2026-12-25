"use client";
import { useEffect, useState } from "react";
import { toast } from "@/components/shell/toast";
import { Page } from "@/components/ui/Page";
import { api, ApiError, useAccount } from "@/lib/sync";
import { say, usePosts } from "./posts";
import { OpenedSheet, PostColumn, type Opened } from "./PostColumn";
import { Report, useAct } from "./Report";

interface Person { id: string; handle: string; name: string; bio: string; followers: number; following: number; followed: boolean }

/** What everyone may see of a person: name, handle, text and approved posts. */
export function PublicPerson({ handle }: { handle: string }) {
  const { status, user } = useAccount(), act = useAct();
  const [person, setPerson] = useState<Person | null>(null), [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Opened>(null), [panel, setPanel] = useState<"report" | "block" | null>(null), [blocked, setBlocked] = useState(false);
  const list = usePosts("recent", !!person && !blocked, handle);
  useEffect(() => {
    if (status === "unknown") return;
    const abort = new AbortController();
    api<Person>(`/api/people/${encodeURIComponent(handle)}`, { signal: abort.signal }).then((p) => { setPerson(p); setError(null); },
      (e: unknown) => { if (!abort.signal.aborted) setError(e instanceof ApiError && e.status === 404 ? "There is no public profile with this name." : say(e)); });
    return () => abort.abort();
  }, [handle, status]);
  const me = person?.id === user?.id;
  const block = (on: boolean) => act(async () => { if (!person) return; await api(`/api/blocks/${person.id}`, { method: on ? "PUT" : "DELETE" }); setBlocked(on); setPanel(null); setPerson({ ...person, followed: false }); toast(on ? "Blocked. You no longer see each other." : "Unblocked"); });
  if (error) return <Page title="Profile" back="/discover"><p role="alert" className="text-ink-soft">{error}</p></Page>;
  if (!person) return <Page title="Profile" back="/discover"><p role="status" className="text-ink-soft">Opening the profile</p></Page>;
  return (
    <Page title={person.name} back="/discover">
      <div className="grid max-w-lg gap-4">
        <p className="text-muted">@{person.handle}{person.followers > 0 && `, ${person.followers} ${person.followers === 1 ? "follower" : "followers"}`}</p>
        {person.bio && <p className="whitespace-pre-wrap break-words text-lead">{person.bio}</p>}
        {me ? <p className="text-small text-muted">This is how others see you.</p> : blocked ? <button type="button" className="btn justify-self-start" onClick={() => void block(false)}>Unblock</button> : (
          <div className="flex gap-6">
            <button type="button" className="btn" aria-pressed={person.followed} onClick={() => void act(async () => { await api(`/api/people/${person.id}/follow`, { method: person.followed ? "DELETE" : "PUT" }); setPerson({ ...person, followed: !person.followed, followers: person.followers + (person.followed ? -1 : 1) }); })}>{person.followed ? "Following" : "Follow"}</button>
            <button type="button" className="btn" onClick={() => setPanel("report")}>Report</button><button type="button" className="btn" onClick={() => setPanel("block")}>Block</button>
          </div>)}
        {panel === "report" && <Report target="profile" id={person.id} onDone={() => setPanel(null)} />}
        {panel === "block" && <div className="border-y border-line py-5"><p>You will not see each other&apos;s posts and comments, and stop following each other. {person.name} is not told.</p><div className="flex gap-6"><button type="button" className="btn text-danger" onClick={() => void block(true)}>Block {person.name}</button><button type="button" className="btn" onClick={() => setPanel(null)}>Cancel</button></div></div>}
      </div>
      {!blocked && <section aria-label="Posts" className="pt-14"><PostColumn list={list} author={false} empty="No posts yet." onOpen={(post) => setOpen({ post })} /></section>}
      <OpenedSheet open={open} setOpen={setOpen} list={list} />
    </Page>
  );
}
