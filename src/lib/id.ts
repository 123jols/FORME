/** Short, sortable enough and unique. Works outside secure contexts, where crypto.randomUUID is missing. */
export function newId(prefix: string): string {
  const b = crypto.getRandomValues(new Uint8Array(9));
  return `${prefix}-${Date.now().toString(36)}${Array.from(b, (x) => (x % 36).toString(36)).join("")}`;
}
let last = 0;
/** Always later than the previous call, because "newest edit wins" has to tell two edits in one millisecond apart. */
export const nowIso = () => new Date((last = Math.max(Date.now(), last + 1))).toISOString();
/** Local calendar day. toISOString would give yesterday in Manila before 8 am. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n));
}
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86_400_000);
const ymd = (s: string): [number, number, number] => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return [y, m - 1, d]; };
