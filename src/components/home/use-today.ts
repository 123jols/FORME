"use client";
import { useEffect, useMemo, useState } from "react";
import { useWeather } from "@/components/planning/use-weather";
import type { OutfitItem } from "@/contracts";
import { localDay, newId, nowIso } from "@/lib/id";
import { itemsKey } from "@/lib/outfit";
import { isOwned } from "@/lib/owned";
import { api, useAccount } from "@/lib/sync";
import { wearToday } from "@/lib/today";
import { conditionsFor } from "@/lib/weather";
import { findLook, nextLookNumber, useGarments, useLibrary, useStudio } from "@/state";
import { listed } from "./day";

export interface Idea { title: string; pieces: string; items: OutfitItem[]; wear(): void }
const dayName = () => new Date().toLocaleDateString("en", { weekday: "long" });

/** What to wear today: the look planned in the calendar, otherwise outfits from the person's own clean clothes. Empty when there is neither. */
export function useToday(): { ideas: Idea[]; planned: boolean; weather: ReturnType<typeof useWeather> } {
  const { closet, looks, calendar, wears, preferences } = useLibrary(), { byId, status } = useGarments(), weather = useWeather(), current = useStudio((s) => s.outfit.items);
  const locked = useMemo(() => current.filter((i) => i.locked), [current]), key = locked.map((i) => i.closetItemId ?? i.garmentId).join();
  return useMemo(() => {
    if (status !== "ready") return { ideas: [], planned: false, weather };
    const plan = calendar.find((e) => e.date === localDay()), look = plan && findLook(looks, plan.lookId);
    if (look) return { planned: true, weather, ideas: [{ title: look.name, items: look.items, pieces: listed(look.items.flatMap((i) => byId[i.garmentId]?.name ?? [])), wear: () => useStudio.getState().load({ ...look, updatedAt: nowIso() }) }] };
    if (!closet.some(isOwned)) return { ideas: [], planned: false, weather };
    const answer = wearToday(closet, byId, { conditions: weather.data ? conditionsFor(weather.data) : null, preferences, wears, current: locked });
    return { planned: false, weather, ideas: answer.looks.map((l) => ({
      title: l.name, items: l.items, pieces: listed(l.itemIds.flatMap((id) => closet.find((c) => c.id === id)?.name ?? [])),
      // A look of its own, so that saving it never replaces the saved look that was open.
      wear: () => { const s = useStudio.getState(), now = nowIso(); s.load({ ...s.outfit, id: newId("look"), number: nextLookNumber(useLibrary.getState().looks), name: `${l.name} ${dayName()}`, note: undefined, items: l.items, createdAt: now, updatedAt: now }); },
    })) };
    // `key` stands for the locked pieces: other changes of the outfit do not make another suggestion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, byId, calendar, looks, closet, wears, preferences, weather.data, weather.on, weather.error, key]);
}
export const sameItems = (a: OutfitItem[], b: OutfitItem[]) => itemsKey(a) === itemsKey(b);

/** The name the person saved in their account. Without an account nobody has told FORME a name. */
export function useName(): string | null {
  const user = useAccount((a) => a.user?.id), [name, setName] = useState<{ user: string; name: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    const abort = new AbortController();
    api<{ displayName: string | null }>("/api/profile", { signal: abort.signal }).then((p) => { if (p.displayName) setName({ user, name: p.displayName }); }, () => {});
    return () => abort.abort();
  }, [user]);
  return user && name?.user === user ? name.name : null;
}
