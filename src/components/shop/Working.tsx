"use client";
import type { ImportJob } from "@/contracts";
import { useBlobUrl } from "@/state";
import { STATE_WORDS } from "./words";

/** One product being read. The words are the real state; there is no bar, because nobody knows how long it takes. */
export function Working({ job, onCancel, onRetry, onManual }: { job: ImportJob; onCancel(): void; onRetry(): void; onManual(): void }) {
  const url = useBlobUrl(job.files[0]), stopped = job.state === "failed" || job.state === "cancelled";
  return (
    <div data-testid="shop-working" data-state={job.state} className="grid justify-items-start gap-6">
      {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
      {url && <img src={url} alt="Your screenshot" className={`max-h-[46dvh] max-w-full transition-opacity duration-500 ${stopped ? "opacity-100" : "opacity-45"}`} />}
      <p role={job.state === "failed" ? "alert" : "status"} className="text-lead">{job.state === "failed" ? job.error ?? "This screenshot could not be read." : STATE_WORDS[job.state]}</p>
      {!stopped ? <button type="button" data-testid="shop-cancel" className="btn" onClick={onCancel}>Stop</button>
        : <div className="flex gap-7"><button type="button" data-testid="shop-retry" className="btn btn-solid" onClick={onRetry}>Try again</button><button type="button" className="btn" onClick={onManual}>Type it in instead</button></div>}
    </div>
  );
}
