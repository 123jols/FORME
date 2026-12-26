"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { stageControls, useStageOverrides } from "@/components/shell/stage-view";
import type { OnboardingStep, Outfit } from "@/contracts";
import { DEFAULT_PROFILE } from "@/data/body";
import { RUNWAY, runwayPieces } from "@/data/runway";
import { withModel } from "@/lib/body";
import { onboardingAt } from "@/lib/onboarding";
import { useAccount, type AccountState } from "@/lib/sync";
import { runwayLayout } from "@/motion/runway";
import { useGarments, useHydrated, useLibrary, useStudio } from "@/state";
import { linkResult } from "@/components/profile/link-result";
import { ForgotForm, ResetForm, SignInForm, SignUpForm, Verify } from "./forms";
import { usePictures, type Pictures } from "./pictures";
import { Runway } from "./Runway";
import { standFor, standOn, useScreen } from "./screen";
import { Head } from "./Sheet";
import { ChooseModel, ChooseShape, Measures, Reveal, Style } from "./Steps";

type View = { at: "runway" | "sign-in" | "forgot" | "reset" | "steps" } | { at: "verify"; email: string };
const BODIES = { female: withModel(DEFAULT_PROFILE, "female"), male: withModel(DEFAULT_PROFILE, "male"), neutral: withModel(DEFAULT_PROFILE, "neutral") };

/** The account's own data has arrived, or cannot now. Before that a browser that was empty says nothing about where signup stands. */
const arrived = (a: AccountState) => a.status !== "signed-in" || !!a.report || !!a.question || !!a.user?.recovering || a.sync === "failed";

/** Opening, sign in and signup. Nobody is sent here by Home yet: see docs/ONBOARDING_PLAN.md. */
export function Welcome() {
  const ready = useHydrated(), status = useAccount((a) => a.status), pictures = usePictures(), here = useAccount(arrived);
  // The account decides whether step 1 is behind the person, so it is asked first; without an answer nobody waits longer than this.
  const [waited, setWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), 1500); return () => clearTimeout(t); }, []);
  // Once open it stays open: signing in must not take the studio away.
  const [open, setOpen] = useState(false);
  if (!open && ready && pictures !== undefined && here && (status !== "unknown" || waited)) setOpen(true);
  if (!open || pictures === undefined) return <main aria-busy="true" className="fixed inset-0 z-chrome bg-paper"><h1 className="sr-only">FORME</h1></main>;
  return <Screens pictures={pictures} />;
}

function Screens({ pictures }: { pictures: Pictures | null }) {
  const screen = useScreen(), router = useRouter(), link = useSearchParams().get("link"), account = useAccount(), { status, user, question } = account, signedIn = status === "signed-in";
  const library = useLibrary(), { beginOnboarding, passStep, openStep, finishOnboarding } = library, load = useStudio((s) => s.load), setView = useStudio((s) => s.setView);
  const [view, show] = useState<View>(() => {
    if (user?.recovering) return { at: "reset" };
    if (linkResult(link, signedIn) && (!signedIn || link === "other-account")) return { at: "sign-in" };
    const place = onboardingAt(useLibrary.getState(), { signedIn });
    return { at: place.state === "open" ? "steps" : place.state === "done" ? "sign-in" : "runway" };
  });
  const [front, setFront] = useState(() => Math.max(0, RUNWAY.findIndex((l) => l.id === library.onboarding?.lookId))), [leaving, setLeaving] = useState<"steps" | "sign-in" | "guest" | null>(null);
  const place = onboardingAt(library, { signedIn }), step = place.state === "open" ? place.step : 1;

  // A reset link can sign in a moment later than the page opens. A question about the data comes before everything else.
  if (user?.recovering && view.at !== "reset") show({ at: "reset" });
  else if (question && !user?.recovering && view.at !== "sign-in") show({ at: "sign-in" });
  const result = view.at === "sign-in" ? linkResult(link, signedIn) : null, stranger = signedIn && link === "other-account";
  // Signed in, also through the link in the mail: an unfinished signup goes on, everybody else goes home.
  const settled = signedIn && arrived(account) && !question && !user?.recovering && !stranger;
  useEffect(() => {
    if (!settled || (view.at !== "sign-in" && view.at !== "verify" && view.at !== "runway")) return;
    const now = onboardingAt(useLibrary.getState(), { signedIn: true });
    // Without an answer from the server nobody is asked for their body a second time.
    if (now.state === "done" || useAccount.getState().sync === "failed") router.replace("/");
    else {
      if (now.state === "open" && now.step === 2) openStep(2);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the account, an outside system, answered
      show({ at: "steps" });
    }
  }, [settled, view.at, router, openStep]);

  const guest = () => { beginOnboarding(RUNWAY[front].id); passStep(1, true); show({ at: "steps" }); };
  const next = (n: OnboardingStep) => (skipped?: boolean) => passStep(n, skipped);
  const enter = (look: Outfit | null) => { if (look) load(look); finishOnboarding(); setView("front"); stageControls()?.setView("front", true); router.push("/"); };
  const back = view.at === "steps"
    ? step === 1 ? () => show({ at: "runway" }) : step === 2 ? (signedIn ? undefined : () => { openStep(1); }) : step === 6 ? undefined : () => openStep((step - 1) as OnboardingStep)
    : view.at === "sign-in" ? () => show({ at: "runway" }) : view.at === "runway" || view.at === "reset" ? undefined : () => show({ at: "sign-in" });
  const forms = view.at !== "steps" || step === 1;

  return (
    <main data-appearance="porcelain" data-view={view.at === "steps" ? `step-${step}` : view.at} className="text-ink">
      {forms && <LookBehind front={front} close={view.at !== "runway" || leaving !== null} />}
      {view.at === "runway" ? (
        <Runway pictures={pictures} start={front} onFront={setFront} screen={screen} firstVisit={!library.onboarding} leaving={leaving !== null}
          onGone={() => { const to = leaving; setLeaving(null); if (to === "sign-in") show({ at: "sign-in" }); else if (to === "guest") guest(); else { beginOnboarding(RUNWAY[front].id); openStep(1); show({ at: "steps" }); } }}
          onStart={() => setLeaving("steps")} onSignIn={() => setLeaving("sign-in")} onGuest={() => setLeaving("guest")} />
      ) : <>
        {!(view.at === "steps" && step === 6) && <Head onBack={back} step={view.at === "steps" ? step : undefined} />}
        {view.at === "sign-in" && <SignInForm result={result} onForgot={() => show({ at: "forgot" })} onCreate={() => { beginOnboarding(RUNWAY[front].id); openStep(1); show({ at: "steps" }); }} onVerify={(email) => show({ at: "verify", email })} onGuest={guest} />}
        {view.at === "forgot" && <ForgotForm onBack={() => show({ at: "sign-in" })} />}
        {view.at === "reset" && <ResetForm onDone={() => show({ at: "sign-in" })} />}
        {view.at === "verify" && <Verify email={view.email} onOther={() => show({ at: "steps" })} onSignIn={() => show({ at: "sign-in" })} />}
        {view.at === "steps" && step === 1 && <SignUpForm onSent={(email) => show({ at: "verify", email })} onSignIn={() => show({ at: "sign-in" })} onGuest={guest} />}
        {view.at === "steps" && step === 2 && <ChooseModel onNext={next(2)} />}
        {view.at === "steps" && step === 3 && <ChooseShape onNext={next(3)} />}
        {view.at === "steps" && step === 4 && <Measures onNext={next(4)} />}
        {view.at === "steps" && step === 5 && <Style onNext={next(5)} />}
        {view.at === "steps" && step === 6 && <Reveal onEnter={enter} onEdit={() => openStep(3)} />}
      </>}
    </main>
  );
}

/** The real mannequin in the look that was in front: behind the runway's picture at first, then closer beside the form. */
function LookBehind({ front, close }: { front: number; close: boolean }) {
  const s = useScreen(), { byId } = useGarments();
  useStageOverrides(useMemo(() => {
    const look = RUNWAY[front], body = BODIES[look.model], v = runwayLayout(s).view;
    return {
      figures: [{ id: "main", items: runwayPieces(look, byId).ready, measurements: body.measurements, model: body.model, finish: body.finish, pose: look.outfit.pose }], appearance: "porcelain" as const, scene: null,
      ...standOn(s, close ? standFor("sign-in", s) : { crown: v.crown, feet: v.feet, x: v.frontX }, body.measurements.height),
    };
  }, [s, front, close, byId]));
  return null;
}
