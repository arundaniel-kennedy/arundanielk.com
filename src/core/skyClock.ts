import { BOSTON } from "../world/sun";

const offsetFormat = new Intl.DateTimeFormat("en-US", { timeZone: BOSTON.timeZone, timeZoneName: "shortOffset" });
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: BOSTON.timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const hourFormat = new Intl.DateTimeFormat("en-US", { timeZone: BOSTON.timeZone, hour: "numeric", minute: "numeric", hourCycle: "h23" });
const clockFormat = new Intl.DateTimeFormat("en-US", { timeZone: BOSTON.timeZone, hour: "numeric", minute: "2-digit" });

/** Boston's UTC offset in minutes at `date` (-300 in winter, -240 in summer). */
function bostonOffsetMinutes(date: Date): number {
  const name = offsetFormat.formatToParts(date).find((p) => p.type === "timeZoneName")?.value ?? "";
  const match = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === "-" ? -minutes : minutes;
}

/** Boston's calendar day at `date`, as "YYYY-MM-DD". */
export function bostonDay(date: Date): string {
  return dayFormat.format(date);
}

/** The moment it is `hour` o'clock (fractional) in Boston, on Boston's calendar day at `base`. */
export function bostonDateAt(hour: number, base = new Date()): Date {
  const [y, m, d] = bostonDay(base).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + (hour * 60 - bostonOffsetMinutes(base)) * 60_000);
}

/** Boston local hour (fractional) at `date`. */
export function bostonHour(date: Date): number {
  const parts = hourFormat.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get("hour") + get("minute") / 60;
}

/** "11:04 PM", Boston time. */
export function formatBostonTime(date: Date): string {
  return clockFormat.format(date);
}

/** Days the style lab can jump to, as "MM-DD" (or "today"). */
export const LAB_DAYS = {
  Today: "today",
  "Longest day (Jun 21)": "06-21",
  "Shortest day (Dec 21)": "12-21",
  "Equinox (Mar 20)": "03-20",
} as const;

/**
 * What time it is in the city. Normally the real time in Boston; the style lab
 * can switch to a chosen day and hour and fast-forward to preview the whole day.
 */
export class SkyClock {
  realTime = true;
  /** Boston hour (fractional). Follows the real clock while `realTime` is on. */
  hour = bostonHour(new Date());
  /** Fast-forward in city minutes per real second, when `realTime` is off. */
  speed = 0;
  /** Day used when `realTime` is off: "today" or "MM-DD". */
  day: string = LAB_DAYS.Today;

  tick(dt: number): void {
    if (this.realTime) this.hour = bostonHour(new Date());
    else if (this.speed !== 0) this.hour = (this.hour + (this.speed * dt) / 60) % 24;
  }

  now(): Date {
    if (this.realTime) return new Date();
    if (this.day === LAB_DAYS.Today) return bostonDateAt(this.hour);
    const [month, day] = this.day.split("-").map(Number);
    // 16:00 UTC is late morning in Boston, so it falls on the same calendar day there
    return bostonDateAt(this.hour, new Date(Date.UTC(new Date().getFullYear(), month - 1, day, 16)));
  }
}
