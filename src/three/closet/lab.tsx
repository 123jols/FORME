"use client";
import { useEffect } from "react";
import { StageLab } from "@/components/stage/lab";
import { useClosetSpace } from "@/state/closet-space";
import { useLibrary } from "@/state/library";

declare global { interface Window { closet?: { space: typeof useClosetSpace; library: typeof useLibrary } } }
/** Developer page: /closet-lab?closet&wear=... It shows the real library; test things are only ever added by the screenshot script. */
export function ClosetLab() {
  useEffect(() => { window.closet = { space: useClosetSpace, library: useLibrary }; }, []);
  return <StageLab />;
}
