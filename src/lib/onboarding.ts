/** Where signup continues, and who does not see it (docs/ONBOARDING_PLAN.md). Pure. */
import type { LibraryData, OnboardingProgress, OnboardingStep } from "@/contracts";

/** The newest copy counts, but "finished" is never lost to one that was not. */
export function joinOnboarding(a: OnboardingProgress | undefined, b: OnboardingProgress | undefined): OnboardingProgress | undefined {
  if (!a || !b) return a ?? b;
  const late = b.updatedAt > a.updatedAt ? b : a, done = [a.doneAt, b.doneAt].filter((x) => x !== undefined).sort()[0];
  return done && late.doneAt !== done ? { ...late, doneAt: done } : late;
}
/** Something the person made or changed. The furniture and the untouched default body do not count. */
const hasData = (d: LibraryData) =>
  d.looks.length + d.closet.length + d.collections.length + d.wishlist.length + d.calendar.length + d.wears.length + d.liked.length + d.dismissed.length > 0 || d.profiles.length > 1 || d.profiles.some((p) => !p.updatedAt.startsWith("1970"));

export type OnboardingPlace = { state: "new" } | { state: "open"; step: OnboardingStep; lookId?: string } | { state: "done" };
/**
 * new: show the runway. open: continue at `step`. done: straight to Home, also for people whose data is older than signup.
 * Ask only after hydration. `signedIn`: the account exists already, so step 1 is behind them.
 */
export function onboardingAt(d: LibraryData, o: { signedIn?: boolean } = {}): OnboardingPlace {
  const p = d.onboarding;
  if (p?.doneAt) return { state: "done" };
  if (p) return { state: "open", step: o.signedIn && p.step === 1 ? 2 : p.step, ...(p.lookId ? { lookId: p.lookId } : {}) };
  return hasData(d) ? { state: "done" } : o.signedIn ? { state: "open", step: 2 } : { state: "new" };
}
