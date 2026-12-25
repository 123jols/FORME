"use client";
import { create } from "zustand";

export interface Notice { id: number; text: string; tone: "plain" | "error"; action?: { label: string; run(): void } }
interface ToastState { notice: Notice | null; dismiss(): void }
export const useToast = create<ToastState>((set) => ({ notice: null, dismiss: () => set({ notice: null }) }));

let next = 1;
/** One message at a time: a newer result replaces the older one. */
export function toast(text: string, o: { tone?: Notice["tone"]; action?: Notice["action"] } = {}) {
  useToast.setState({ notice: { id: next++, text, tone: o.tone ?? "plain", action: o.action } });
}
