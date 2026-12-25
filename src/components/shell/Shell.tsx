import { Suspense, type ReactNode } from "react";
import { DesktopNav, MobileNav } from "./Nav";
import { AppState } from "./AppState";
import { ServiceWorker } from "./ServiceWorker";
import { PasteCatcher } from "@/components/rack/PasteCatcher";
import { StageHost } from "./StageHost";
import { Toaster } from "./Toaster";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#content" className="btn-solid sr-only z-notice focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:grid focus:min-h-hit focus:place-items-center">Skip to content</a>
      <Suspense fallback={null}><StageHost /></Suspense>
      <Suspense fallback={null}><DesktopNav /></Suspense>
      <div id="content" tabIndex={-1} className="outline-none">{children}</div>
      <Suspense fallback={null}><MobileNav /></Suspense>
      <PasteCatcher />
      <Toaster />
      <AppState />
      <ServiceWorker />
    </>
  );
}
