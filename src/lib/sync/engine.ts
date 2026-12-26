import { apply, collect, heal, isEmpty, joinSamples, newShadow, refill, stable, type Changes, type Shadow, type Snapshot } from "./diff";
import { isoTime, type SyncKind, type SyncRequest, type SyncResponse } from "./protocol";
import { stamp } from "@/lib/merge";
import { picturesOf, withPictures, type Pictures } from "./images";

export interface Local {
  read(): Snapshot; /** Resolves once the data is safely stored in the browser. */ write(s: Snapshot): Promise<void>;
  readShadow(): Promise<Shadow | null>; writeShadow(s: Shadow): Promise<void>; readImage(key: string): Promise<Blob | undefined>;
}
export interface Remote {
  sync(r: SyncRequest): Promise<SyncResponse>;
  /** path, "later" when the server asks for a pause, or "refused" when this picture can never be stored. */ upload(key: string, kind: string, image: Blob): Promise<{ path: string } | "later" | "refused">;
}
export interface SyncReport { conflicts: number; rejected: string[]; /** pictures still waiting for their upload */ waiting: number; /** pictures that cannot be stored */ refused: number }

const BATCH = 200, BATCH_CHARS = 1_500_000, ROUNDS = 60;
const MEDIA: Partial<Record<SyncKind, string>> = { looks: "thumb", closet: "closet", collections: "cover" };

/** Brings this browser and the account together. Can stop anywhere and be repeated: local data is only ever added to or replaced by something newer. */
export async function runSync(local: Local, remote: Remote, userId: string, force = true): Promise<SyncReport> {
  let shadow = (await local.readShadow()) ?? newShadow(userId);
  if (shadow.userId !== userId) throw new Error("This browser holds the data of another account.");
  const report: SyncReport = { conflicts: 0, rejected: shadow.rejected, waiting: 0, refused: 0 };
  const paused = new Set<string>(), full = refill(local.read(), shadow);
  if (full.shadow !== shadow) { shadow = full.shadow; await local.write(full.snapshot); await local.writeShadow(shadow); }
  for (let round = 0; round < ROUNDS; round++) {
    const before = local.read(), healed = heal(before, shadow);
    if (healed !== before) await local.write(healed);
    let changes = collect(healed, shadow);
    // Pictures the server asked to send later are not tried again in this run.
    changes = { ...changes, records: changes.records.filter((c) => !paused.has(`${c.kind}/${c.record.id}`)) };
    if (round > 0 && isEmpty(changes)) break;
    if (round === 0 && !force && isEmpty(changes)) break;
    if (changes.reload) shadow = { ...shadow, cursor: 0, stamps: Object.fromEntries(Object.entries(shadow.stamps).filter(([k]) => k[1] === "/" || present(healed, k))) };

    for (const part of parts(changes, shadow.cursor)) {
      const { request, sent, images } = await prepare(part, local, remote, shadow, report);
      const answer = await remote.sync(request);
      const stamps = { ...shadow.stamps };
      for (const { kind, record, complete } of sent) if (complete || answer.rejected.includes(record.id)) stamps[`${kind}/${record.id}`] = isoTime(stamp(record)) ?? stamp(record); else paused.add(`${kind}/${record.id}`);
      for (const [id, at] of Object.entries(request.deleted)) { stamps[`x/${id}`] = at; for (const k of Object.keys(stamps)) if (k.endsWith(`/${id}`) && k[1] !== "/") delete stamps[k]; }
      for (const id of request.restored) delete stamps[`x/${id}`];
      for (const t of request.taste) stamps[`t/${t.lookId}`] = `${t.verdict}@${t.at}`;
      const rejected = [...new Set([...shadow.rejected.filter((id) => !sent.some((x) => x.record.id === id)), ...answer.rejected])];
      shadow = { ...shadow, images, stamps, rejected, settings: request.settings && answer.settingsAccepted ? stable(request.settings) : shadow.settings };
      report.conflicts += answer.conflicts;
      report.rejected = rejected;
      const next = apply(local.read(), shadow, answer);
      if (request.pull) await local.write(next.snapshot);
      // The data first, then the note that we have it.
      shadow = next.shadow;
      await local.writeShadow(shadow);
      for (let more = answer.more; more; ) {
        const page = await remote.sync({ cursor: shadow.cursor, records: {}, deleted: {}, restored: [], taste: [], pull: true }), done = apply(local.read(), shadow, page);
        await local.write(done.snapshot);
        shadow = done.shadow;
        await local.writeShadow(shadow);
        more = page.more;
      }
    }
    const now = local.read(), joined = joinSamples(now);
    if (joined !== now) await local.write(joined);
  }
  return report;
}
const present = (s: Snapshot, key: string) => {
  const cut = key.indexOf("/"), kind = key.slice(0, cut), id = key.slice(cut + 1);
  return (kind === "versions" ? s.versions : s.library[kind as Exclude<SyncKind, "versions">]).some((r) => r.id === id);
};

interface Part extends Omit<Changes, "reload"> { cursor: number; pull: boolean }
/** Small enough for one request each. Deletions, settings and the answer belong to the last one. */
function parts(c: Changes, cursor: number): Part[] {
  const out: Part[] = [];
  let records: Changes["records"] = [], size = 0;
  for (const r of c.records) {
    const n = JSON.stringify(r.record).length;
    if (records.length && (records.length >= BATCH || size + n > BATCH_CHARS)) { out.push({ cursor, records, deleted: {}, restored: [], taste: [], pull: false }); records = []; size = 0; }
    records.push(r); size += n;
  }
  for (let i = 0; i + BATCH < c.taste.length; i += BATCH) out.push({ cursor, records: [], deleted: {}, restored: [], taste: c.taste.slice(i, i + BATCH), pull: false });
  const rest = c.taste.length ? c.taste.slice(Math.floor((c.taste.length - 1) / BATCH) * BATCH) : [];
  return [...out, { cursor, records, deleted: c.deleted, restored: c.restored.slice(0, 1000), taste: rest, settings: c.settings, pull: true }];
}

/** Uploads the pictures first, so that a record never points at one that is not there. */
async function prepare(part: Part, local: Local, remote: Remote, shadow: Shadow, report: SyncReport) {
  const images = { ...shadow.images }, records: SyncRequest["records"] = {}, sent: (Changes["records"][number] & { complete: boolean })[] = [];
  let pause = false;
  for (const { kind, record } of part.records) {
    const mine = picturesOf(kind, record), out: Pictures = {};
    let complete = true;
    for (const [role, ref] of Object.entries(mine)) {
      if (ref.kind === "remote") { out[role] = ref; continue; }
      if (!images[ref.key]) {
        const blob = await local.readImage(ref.key), got = !blob ? "refused" : pause ? "later" : await remote.upload(ref.key, MEDIA[kind] ?? "thumb", blob);
        if (got === "later") { pause = true; complete = false; report.waiting++; }
        else if (got === "refused") report.refused++;
        else { images[ref.key] = got.path; await local.writeShadow({ ...shadow, images }); }
      }
      if (images[ref.key]) out[role] = { kind: "remote", path: images[ref.key] };
    }
    ((records[kind] ??= []) as unknown[]).push(withPictures(kind, record, out));
    sent.push({ kind, record, complete });
  }
  const request: SyncRequest = {
    cursor: part.cursor, records, deleted: part.deleted, restored: part.restored, taste: part.taste, pull: part.pull, ...(part.settings ? { settings: part.settings } : {}),
  };
  return { request, sent, images };
}
