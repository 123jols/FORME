"use client";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { NO_INSETS, useStageOverrides, useStageView, type StageOverrides } from "@/components/shell/stage-view";
import { useStageMode } from "@/three/stage/use-mode";
import type { StageInsets } from "@/three/types";

const same = (a: StageInsets, b: StageInsets) => a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;
/** The page lays out two empty boxes; the scene stands the rack in one and the mannequin in the other. */
export function useRooms(rack: RefObject<HTMLElement | null>, figure: RefObject<HTMLElement | null>, o: { /** No rack is drawn. */ folded: boolean; extra?: StageOverrides; insets?: StageInsets }) {
  const [room, setRoom] = useState<StageInsets>(NO_INSETS), { folded, extra, insets } = o;
  useEffect(() => {
    const read = () => {
      const f = figure.current?.getBoundingClientRect(), r = rack.current?.getBoundingClientRect();
      if (f && f.height > 0) { const next = { top: f.top, right: innerWidth - f.right, bottom: innerHeight - f.bottom, left: f.left }; setRoom((was) => (same(was, next) ? was : next)); }
      useStageView.setState({ clothes: folded || !r || r.height < 40 ? null : { x: r.x, y: r.y, width: r.width, height: r.height } });
    };
    read();
    const ro = new ResizeObserver(read);
    for (const x of [rack.current, figure.current]) if (x) ro.observe(x);
    addEventListener("resize", read);
    return () => { ro.disconnect(); removeEventListener("resize", read); };
  }, [rack, figure, folded]);
  useEffect(() => {
    useStageMode.setState({ mode: "rack" });
    return () => { useStageView.setState({ clothes: null }); useStageMode.setState({ mode: "rail" }); };
  }, []);
  useStageOverrides(useMemo(() => ({ insets: insets ?? room, ...extra }), [room, insets, extra]));
}
