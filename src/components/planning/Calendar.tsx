"use client";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { Icon } from "@/components/brand";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import { LookChooser } from "@/components/studio/LookChooser";
import { Choice } from "@/components/ui/Choice";
import { Dialog } from "@/components/ui/Dialog";
import { Page } from "@/components/ui/Page";
import type { CalendarEntry } from "@/contracts";
import { OCCASIONS } from "@/data/studio";
import { localDay } from "@/lib/id";
import { findLook, useLibrary, useStudio } from "@/state";
import { monthDays, shiftMonth } from "./month";
import { useWeather } from "./use-weather";

const long = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" });

export function Calendar() { return <Page title="Calendar" back="/profile"><Month /></Page>; }

function Month() {
  const today = localDay();
  const { calendar, looks, plan } = useLibrary();
  const { data } = useWeather();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  useLayoutEffect(() => () => { setDay(null); setChoosing(false); }, []);
  const on = (d: string) => calendar.filter((e) => e.date === d);
  const forecast = (d: string) => data?.days.find((x) => x.date === d);
  const weekday = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en", { weekday: "short" });
  const f = day ? forecast(day) : undefined;
  return (
    <>
      <div className="flex items-center gap-2 pb-6">
        <h2 aria-live="polite" className="mr-auto text-lead">{new Date(`${month}-15T12:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" })}</h2>
        {month !== today.slice(0, 7) && <button type="button" className="btn" onClick={() => setMonth(today.slice(0, 7))}>Today</button>}
        <button type="button" aria-label="Previous month" className="grid size-11 place-items-center" onClick={() => setMonth(shiftMonth(month, -1))}><Icon name="back" /></button>
        <button type="button" aria-label="Next month" className="grid size-11 place-items-center" onClick={() => setMonth(shiftMonth(month, 1))}><Icon name="back" className="rotate-180" /></button>
      </div>
      <ol className="grid grid-cols-1 md:grid-cols-7">
        {monthDays(month).map((d, i) => {
          if (!d) return <li key={`gap${i}`} aria-hidden className="hidden rule-t md:block" />;
          const plans = on(d), look = plans[0] && findLook(looks, plans[0].lookId), high = forecast(d)?.high;
          return (
            <li key={d} className={`min-w-0 rule-t ${d < today && !plans.length ? "max-md:hidden" : ""}`}>
              <button type="button" aria-label={`${long(d)}${look ? `, ${look.name}` : ", nothing planned"}`} aria-current={d === today ? "date" : undefined} onClick={() => setDay(d)} className="flex min-h-14 w-full items-center gap-4 py-2 text-left md:min-h-44 md:flex-col md:items-start md:gap-1">
                <span className={`measure flex w-16 justify-between text-small md:w-full md:pr-4 ${d === today ? "text-ink underline underline-offset-4" : "text-muted"}`}><span><span className="md:hidden">{weekday(d)} </span>{Number(d.slice(8))}</span>{high !== undefined && <span className="max-md:hidden">{Math.round(high)}°</span>}</span>
                {look && <><LookPicture look={look} sizes="96px" className="h-16 w-12 md:h-24 md:w-[72px]" /><span className="truncate text-small md:max-w-full">{look.name}{plans.length > 1 ? `, ${plans.length - 1} more` : ""}</span></>}
              </button>
            </li>
          );
        })}
      </ol>
      <Dialog open={!!day && !choosing} onClose={() => setDay(null)} title={day ? long(day) : "Day"}>
        {day && <div className="grid gap-8">
          {f && <p className="text-ink-soft">{f.summary}, up to {Math.round(f.high)}°, {Math.round(f.rain)}% chance of rain</p>}
          {on(day).map((e) => <Entry key={e.id} entry={e} />)}
          <button type="button" className="btn btn-solid justify-self-start" onClick={() => setChoosing(true)}>{on(day).length ? "Plan another look" : "Plan a look"}</button>
        </div>}
      </Dialog>
      <LookChooser open={choosing} title="Plan a look" onClose={() => setChoosing(false)} onPick={(l) => { if (day) plan(day, l.id); }} />
    </>
  );
}

function Entry({ entry: e }: { entry: CalendarEntry }) {
  const router = useRouter();
  const { looks, patchPlan, removePlan, logWear } = useLibrary();
  const look = findLook(looks, e.lookId);
  return (
    <article className="grid gap-3 pb-6 rule-b">
      <div className="flex gap-5">
        {look && <LookPicture look={look} sizes="96px" className="h-32 w-24 shrink-0" />}
        <div className="grid content-start">
          <h3 className="text-lead">{look?.name ?? "A look that was deleted"}</h3>{e.worn && <p className="text-small text-muted">Worn</p>}
          <div className="flex flex-wrap gap-x-5">
            {look && <button type="button" className="btn" onClick={() => { useStudio.getState().load(look); router.push("/studio"); }}>Open</button>}
            {look && !e.worn && e.date <= localDay() && <button type="button" className="btn" onClick={() => logWear({ outfit: look, date: e.date })}>I wore it</button>}
            <button type="button" className="btn" onClick={() => { const undo = removePlan(e.id); toast("Plan removed", { action: { label: "Undo", run: undo } }); }}>Remove</button>
          </div>
        </div>
      </div>
      <Choice label="Occasion" options={OCCASIONS} value={e.occasion ?? null} onChange={(o) => patchPlan(e.id, { occasion: o === e.occasion ? undefined : o })} />
      <label className="text-small text-ink-soft">Note<input className="field" maxLength={200} defaultValue={e.note ?? ""} onBlur={(x) => patchPlan(e.id, { note: x.target.value.trim() || undefined })} /></label>
    </article>
  );
}
