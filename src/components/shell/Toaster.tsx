"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "@/components/brand";
import { useToast } from "./toast";

export function Toaster() {
  const { notice, dismiss } = useToast(), path = usePathname();
  // On a phone it stands clear of the words at the foot and of the face.
  const place = path === "/" ? "bottom-[calc(206px+var(--rack-room,25dvh)+var(--safe-bottom))]" : "bottom-[calc(80px+var(--safe-bottom))]";
  useEffect(() => {
    if (!notice || notice.tone === "error") return;
    const t = setTimeout(dismiss, notice.action ? 8000 : 4500);
    return () => clearTimeout(t);
  }, [notice, dismiss]);
  return (
    <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-0 ${place} z-notice ${path === "/" ? "md:bottom-auto md:top-[76px]" : "md:!bottom-20 md:top-auto"} flex justify-center px-4`}>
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
