"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "@/components/brand";
import { useToast } from "./toast";

export function Toaster() {
  const { notice, dismiss } = useToast(), path = usePathname();
  // Beside the mannequin a message lies on the top bar of a phone, never over the clothes or the feet.
  const staged = path === "/" || path === "/wardrobe" || path === "/studio", place = staged ? "top-[calc(6px+var(--safe-top))]" : "bottom-[calc(80px+var(--safe-bottom))]";
  useEffect(() => {
    if (!notice || notice.tone === "error") return;
    const t = setTimeout(dismiss, notice.action ? 8000 : 4500);
    return () => clearTimeout(t);
  }, [notice, dismiss]);
  return (
    <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-0 ${place} z-notice ${staged ? "md:top-[76px]" : "md:!bottom-20 md:top-auto"} flex justify-center px-4`}>
      {notice && (
        <div key={notice.id} data-testid="toast" className="pointer-events-auto flex min-h-hit max-w-lg items-center gap-4 rounded-control bg-action pl-4 pr-1 text-small text-on-action">
          <span className="py-2">{notice.text}</span>
          {notice.action && (
            <button type="button" className="min-h-hit shrink-0 px-2 underline underline-offset-4" onClick={() => { notice.action?.run(); dismiss(); }}>{notice.action.label}</button>
          )}
          <button type="button" aria-label="Dismiss" className="grid size-11 shrink-0 place-items-center" onClick={dismiss}><Icon name="close" size={16} /></button>
        </div>
      )}
    </div>
  );
}
