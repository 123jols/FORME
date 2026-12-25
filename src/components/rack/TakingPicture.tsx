"use client";
import { useUrl } from "@/components/scanner/use-url";
import { stopTaking, type Taking } from "./paste";

/** The pasted picture in the place where the piece will hang. First as it came, then without its background. */
export function TakingPicture({ taking, onAgain }: { taking: Taking; onAgain(): void }) {
  const url = useUrl(taking.picture), { error, bytes } = taking;
  return (
    <div data-testid="taking" className="pointer-events-auto flex h-full min-h-0 w-full flex-col items-center justify-center gap-2 px-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
      {url && <img src={url} alt="The picture you added" data-testid="taking-picture" className={`min-h-0 max-w-full flex-1 object-contain ${error ? "opacity-40" : ""}`} />}
      {error ? <div className="grid shrink-0 justify-items-center"><p role="alert" className="max-w-sm text-center text-small text-ink-soft">{error}</p><div className="flex gap-x-5"><button type="button" className="btn btn-solid" onClick={onAgain}>Try another picture</button><button type="button" className="btn" onClick={stopTaking}>Close</button></div></div>
        : <div className="flex shrink-0 items-center gap-x-5"><p role="status" data-testid="taking-status">Preparing your piece{bytes !== null && <span className="text-muted"> · fetching the reader once, {(bytes / 1e6).toFixed(0)} MB</span>}</p><button type="button" data-testid="taking-stop" className="btn text-muted" onClick={stopTaking}>Stop</button></div>}
    </div>
  );
}
