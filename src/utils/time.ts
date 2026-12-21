import { DayOfWeek, DAYS_OF_WEEK } from "../types";

export function getTodayIso(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCurrentDayOfWeek(date = new Date()): DayOfWeek {
  // JS getDay(): 0=Sun, 1=Mon...
  const jsDay = date.getDay();
  return jsDay === 0 ? "Sun" : DAYS_OF_WEEK[jsDay - 1];
}

export function formatTime24To12(hhmm: string): string {
  if (!hhmm || !hhmm.includes(":")) return hhmm;
  const [hStr, mStr] = hhmm.split(":");
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMins: number): string {
  const wrapped = ((totalMins % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function addMinutesToNow(minutesToAdd: number): {
  targetTime: string;
  targetDate: string;
  targetTimestamp: number;
} {
  const targetTimestamp = Date.now() + minutesToAdd * 60 * 1000;
  const future = new Date(targetTimestamp);
  const targetTime = `${String(future.getHours()).padStart(2, "0")}:${String(future.getMinutes()).padStart(2, "0")}`;
  const targetDate = getTodayIso(future);
  return { targetTime, targetDate, targetTimestamp };
}

export function parseLocalDateTimeMs(isoDate: string, hhmm: string): number {
  const [y, m, d] = (isoDate || "").split("-").map((v) => parseInt(v, 10));
  const [hh, mm] = (hhmm || "").split(":").map((v) => parseInt(v, 10));
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    return Number.NaN;
  }
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

export function daysUntilDate(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = isoDate.split("-").map((v) => parseInt(v, 10));
  if (!y || !m || !d) return 999;
  const target = new Date(y, m - 1, d);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function normalizeDay(input: string): DayOfWeek {
  const lower = (input || "").trim().toLowerCase();
  if (lower.startsWith("mon")) return "Mon";
  if (lower.startsWith("tue")) return "Tue";
  if (lower.startsWith("wed")) return "Wed";
  if (lower.startsWith("thu")) return "Thu";
  if (lower.startsWith("fri")) return "Fri";
  if (lower.startsWith("sat")) return "Sat";
  if (lower.startsWith("sun")) return "Sun";
  return "Mon";
}

export function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
