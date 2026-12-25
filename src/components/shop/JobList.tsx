"use client";
import type { ImportJob } from "@/contracts";
import { useBlobUrl } from "@/state";
import { isWorking, STATE_WORDS } from "./words";

interface Act { onOpen(id: string): void; onCancel(id: string): void; onRetry(id: string): void; onRemove(id: string): void }
/** Every product on its way in, with the state it is really in. */
export function JobList({ jobs, ...act }: { jobs: ImportJob[] } & Act) {
  const ready = jobs.filter((j) => j.state === "ready").length;
  return (
    <section aria-label="Products on their way in">
      <p role="status" className="pb-3 text-small text-muted">{ready === jobs.length ? `${ready} ready to check` : `${ready} of ${jobs.length} ready to check`}</p>
      <ul>{jobs.map((j, i) => <Row key={j.id} job={j} n={i + 1} {...act} />)}</ul>
    </section>
  );
}
function Row({ job: j, n, onOpen, onCancel, onRetry, onRemove }: { job: ImportJob; n: number } & Act) {
  const url = useBlobUrl(j.draft?.item.image ?? j.files[0]), name = j.draft?.item.name || j.draft?.product.title || (j.files.length ? `Screenshot ${n}` : `Link ${n}`);
  return (
    <li data-testid={`shop-job-${n}`} data-state={j.state} className="grid grid-cols-[64px_1fr] gap-x-5 py-4 rule-b">
      {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
      {url ? <img src={url} alt="" className="h-20 w-16 object-contain" /> : <span className="h-20 w-16 bg-sunk" />}
      <div className="min-w-0">
        <p className="truncate">{name}</p>
        <p className={`text-small ${j.state === "failed" ? "text-danger" : "text-muted"}`}>{j.state === "failed" && j.error ? j.error : STATE_WORDS[j.state]}</p>
        <div className="flex gap-5">
          {j.state === "ready" && <button type="button" data-testid={`shop-review-${n}`} className="btn" onClick={() => onOpen(j.id)}>Check it</button>}
          {isWorking(j.state) && <button type="button" className="btn text-muted" onClick={() => onCancel(j.id)}>Stop</button>}
          {(j.state === "failed" || j.state === "cancelled") && <button type="button" className="btn" onClick={() => onRetry(j.id)}>Try again</button>}
          {!isWorking(j.state) && <button type="button" className="btn text-muted" onClick={() => onRemove(j.id)}>Remove</button>}
        </div>
      </div>
    </li>
  );
}
