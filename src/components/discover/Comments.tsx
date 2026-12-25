"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "@/components/shell/toast";
import { api, useAccount } from "@/lib/sync";
import { say, type Post } from "./posts";
import { Report, useAct } from "./Report";

interface Comment { id: string; body: string; handle: string | null; name: string | null; status: string; mine: boolean }

export function Comments({ post }: { post: Post }) {
  const signedIn = useAccount((s) => s.status === "signed-in"), act = useAct();
  const [list, setList] = useState<Comment[]>([]), [error, setError] = useState<string | null>(null);
  const [text, setText] = useState(""), [report, setReport] = useState<string | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    api<{ comments: Comment[] }>(`/api/posts/${post.id}/comments`, { signal: abort.signal }).then((r) => setList(r.comments), (e: unknown) => { if (!abort.signal.aborted) setError(say(e)); });
    return () => abort.abort();
  }, [post.id]);
  const send = () => act(async () => {
    const c = await api<Comment>(`/api/posts/${post.id}/comments`, { json: { text } });
    setList((l) => [...l, c]); setText("");
    toast("Sent. Others see it once a moderator has approved it.");
  });
  const remove = (id: string) => act(async () => { await api(`/api/comments/${id}`, { method: "DELETE" }); setList((l) => l.filter((c) => c.id !== id)); });
  return (
    <section className="grid gap-3">
      <h3 className="text-small text-muted">Comments</h3>
      {error && <p role="alert" className="text-small text-ink-soft">{error}</p>}
      {list.length > 0 && <ul>{list.map((c) => (
        <li key={c.id} className="border-t border-line py-3">
          <p className="whitespace-pre-wrap break-words">{c.body}</p>
          <div className="flex items-center gap-5 text-small text-muted">
            <span className="mr-auto min-w-0">{c.handle && !c.mine ? <Link href={`/u/${c.handle}`}>{c.name || c.handle}</Link> : c.mine ? "You" : c.name || "Member"}{c.status !== "approved" && ", waiting for review"}</span>
            {!c.mine && <button type="button" className="btn" onClick={() => setReport(c.id)}>Report</button>}
            {(c.mine || post.mine) && <button type="button" className="btn" onClick={() => void remove(c.id)}>Delete</button>}
          </div>
          {report === c.id && <Report target="comment" id={c.id} onDone={() => setReport(null)} />}
        </li>))}</ul>}
      {signedIn ? <form className="flex items-end gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label className="flex-1 text-small text-ink-soft">Add a comment<input className="field" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label><button type="submit" className="btn" disabled={!text.trim()}>Send</button></form>
        : !list.length && !error && <p className="text-small text-ink-soft">None yet.</p>}
    </section>
  );
}
