/** Dates are shown and weeks are counted in India time. */
const TZ = "Asia/Kolkata";
const IST_MS = 5.5 * 3_600_000;
const DAY = 86_400_000;

export const shortDate = (d: Date | string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: TZ }).format(new Date(d));
export const longDate = (d: Date | string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(new Date(d));

export function timeAgo(d: Date | string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(d).getTime()) / 60_000);
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return minutes < 90 ? "1 hour ago" : `${Math.round(minutes / 60)} hours ago`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? "yesterday" : days < 14 ? `${days} days ago` : shortDate(d);
}

/** Monday 00:00 India time of the week that `d` is in. */
export function weekStart(d = new Date()): Date {
  const ist = new Date(d.getTime() + IST_MS);
  const back = (ist.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - back) - IST_MS);
}
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
/** YYYY-MM-DD in India time. */
export const dayKey = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
export const fromDayKey = (key: string) => new Date(Date.parse(`${key}T00:00:00Z`) - IST_MS);
