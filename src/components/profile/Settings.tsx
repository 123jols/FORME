"use client";
import { useState, type ReactNode } from "react";
import { CityPicker } from "@/components/planning/CityPicker";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { Page } from "@/components/ui/Page";
import { nowIso } from "@/lib/id";
import { deleteAccount, EXPORT_URL, signOut, useAccount } from "@/lib/sync";
import { eraseLocalData, pickLibrary, useLibrary, usePrefs } from "@/state";
import { Field, NewPassword, useTask } from "./Account";
import { LinksAndBlocks } from "./Links";

const UNITS = [{ id: "metric", name: "Centimeters" }, { id: "imperial", name: "Feet and inches" }] as const;
const MOTION = [{ id: "system", name: "As on this device" }, { id: "reduced", name: "Reduced" }, { id: "full", name: "Full" }] as const;

const QUALITY = [{ id: "auto", name: "Automatic" }, { id: "performance", name: "Performance" }, { id: "balanced", name: "Balanced" }, { id: "ultra", name: "Ultra" }] as const;

export function Settings() { return <Page title="Settings" back="/profile"><Contents /></Page>; }

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid gap-4 border-t border-line py-8 md:grid-cols-[14rem_1fr]"><h2 className="text-lead">{title}</h2><div className="grid max-w-xl content-start gap-4">{children}</div></section>;
}
function Check({ on, onChange, children }: { on: boolean; onChange(v: boolean): void; children: ReactNode }) {
  return <label className="flex min-h-hit items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-[var(--ink)]" checked={on} onChange={(e) => onChange(e.target.checked)} />{children}</label>;
}

function Contents() {
  const { units, motion, quality, weather, city, photoConsentAt, setPrefs } = usePrefs();
  const signedIn = useAccount((s) => s.status === "signed-in");
  const [picking, setPicking] = useState(false), [password, setPassword] = useState(false);
  return (
    <div>
      <Group title="Display">
        <Choice label="Units" options={UNITS} value={units} onChange={(v) => setPrefs({ units: v })} />
      </Group>
      <Group title="Graphics & Performance">
        <div><Choice label="Graphics quality" options={QUALITY} value={quality} onChange={(v) => setPrefs({ quality: v })} />
          <p className="text-small text-muted">Automatic follows how smoothly this device draws. You do not need to change it.</p></div>
        <Choice label="Motion" options={MOTION} value={motion === "minimal" ? "reduced" : motion} onChange={(v) => setPrefs({ motion: v })} />
      </Group>
      <Group title="Weather">
        <Check on={weather} onChange={(v) => { if (v && !city) setPicking(true); else setPrefs({ weather: v }); }}>Use the forecast to suggest clothes</Check>
        {city && !picking && <p className="text-ink-soft">{city.name} <button type="button" className="btn ml-4" onClick={() => setPicking(true)}>Change</button><button type="button" className="btn ml-4" onClick={() => setPrefs({ city: null, weather: false })}>Forget it</button></p>}
        {picking && <CityPicker onDone={() => setPicking(false)} />}
      </Group>
      <Group title="Photos">
        <Check on={!!photoConsentAt} onChange={(v) => setPrefs({ photoConsentAt: v ? nowIso() : null })}>Send photos I import to the external image service when I ask for it</Check>
        <p className="text-small text-muted">Without this, photos are read on your device only.</p>
      </Group>
      {signedIn && <Group title="Sharing"><LinksAndBlocks /></Group>}
      {signedIn && <Group title="Password">{password ? <NewPassword recovering={false} onDone={() => setPassword(false)} /> : <button type="button" className="btn justify-self-start" onClick={() => setPassword(true)}>Change password</button>}</Group>}
      <YourData signedIn={signedIn} />
    </div>
  );
}

function YourData({ signedIn }: { signedIn: boolean }) {
  const [ask, setAsk] = useState<"erase" | "delete" | null>(null);
  const [secret, setSecret] = useState("");
  const { busy, error, run } = useTask();
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(pickLibrary(useLibrary.getState()), null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "forme-data.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const erase = async () => { if (signedIn) await signOut(); await eraseLocalData(); window.location.replace("/"); };
  return (
    <Group title="Your data">
      <div><button type="button" className="btn" onClick={save}>Download what is in this browser</button><p className="text-small text-muted">Looks, closet, calendar and measurements as a JSON file, without pictures.</p></div>
      {signedIn && <div><a href={EXPORT_URL} download className="btn">Download my account</a><p className="text-small text-muted">A ZIP with everything the server keeps for you.</p></div>}
      {ask !== "erase" ? <button type="button" className="btn justify-self-start" onClick={() => setAsk("erase")}>Erase this browser</button> : <div className="grid gap-2">
        <p>{signedIn ? "This signs you out and removes every look, piece and photo from this browser. What was synced stays in your account." : "This removes every look, piece and photo you saved here. There is no other copy."}</p>
        <div className="flex gap-6"><button type="button" className="btn text-danger" disabled={busy} onClick={() => void run(erase)}>Erase it</button><button type="button" className="btn" onClick={() => setAsk(null)}>Keep it</button></div></div>}
      {signedIn && (ask !== "delete" ? <button type="button" className="btn justify-self-start text-danger" onClick={() => setAsk("delete")}>Delete my account</button> : (
        <form className="grid max-w-sm gap-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => deleteAccount(secret))) { setAsk(null); setSecret(""); toast("Your account is deleted. What was in this browser is still here."); } }}>
          <p>Your account, its pictures, posts and links are removed for good. What is in this browser stays.</p>
          <Field label="Password" type="password" autoComplete="current-password" required value={secret} onChange={(e) => setSecret(e.target.value)} />
          <div className="flex gap-6"><button type="submit" className="btn text-danger" disabled={busy}>Delete it</button><button type="button" className="btn" onClick={() => { setAsk(null); setSecret(""); }}>Keep it</button></div>
        </form>))}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
    </Group>
  );
}
