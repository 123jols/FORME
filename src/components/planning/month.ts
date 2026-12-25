/** Days of a month in rows of seven starting on Monday, with null where another month would be. month: YYYY-MM */
export function monthDays(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number), first = (new Date(y, m - 1, 1).getDay() + 6) % 7, count = new Date(y, m, 0).getDate();
  const days = [...Array<null>(first).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  return [...days, ...Array<null>((7 - (days.length % 7)) % 7).fill(null)];
}
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number), n = y * 12 + m - 1 + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
}
