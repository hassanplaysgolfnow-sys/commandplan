import { YearCalendarEvent, YearEventCategory } from "../types";

const STORAGE_PREFIX = "cp_year_calendar_v1_";
const IDB_NAME = "commandplan-calendar-db";
const IDB_VERSION = 1;
const IDB_STORE = "year_events";

export const YEAR_EVENT_CATEGORY_META: Record<
  YearEventCategory,
  { label: string; color: string }
> = {
  personal: { label: "Personal", color: "#38bdf8" },
  academic: { label: "Academic", color: "#a855f7" },
  deadline: { label: "Deadline", color: "#f43f5e" },
  fitness: { label: "Fitness & Health", color: "#22c55e" },
  travel: { label: "Travel & Holiday", color: "#f59e0b" },
};

export function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function parseIsoUtcMs(iso: string): number {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

export function utcMsToIso(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  return utcMsToIso(parseIsoUtcMs(iso) + days * 86_400_000);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  return Math.round((parseIsoUtcMs(endIso) - parseIsoUtcMs(startIso)) / 86_400_000);
}

export function resolveYearEventDateForYear(iso: string, targetYear: number): string {
  const m = parseInt(iso.slice(5, 7), 10) || 1;
  let d = parseInt(iso.slice(8, 10), 10) || 1;
  if (m === 2 && d === 29 && !isLeapYear(targetYear)) {
    d = 28;
  }
  return `${targetYear}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function getEffectiveEndDate(ev: Pick<YearCalendarEvent, "date" | "endDate">): string {
  if (ev.endDate && isValidIsoDate(ev.endDate) && ev.endDate >= ev.date) {
    return ev.endDate;
  }
  return ev.date;
}

export interface ProjectedYearEvent {
  event: YearCalendarEvent;
  occurrenceKey: string;
  startIso: string;
  endIso: string;
  clippedStart: string;
  clippedEnd: string;
  isRepeated: boolean;
  isMultiDay: boolean;
}

export function getProjectedOccurrencesForYear(
  events: YearCalendarEvent[],
  viewYear: number
): ProjectedYearEvent[] {
  const yearStart = `${viewYear}-01-01`;
  const yearEnd = `${viewYear}-12-31`;
  const out: ProjectedYearEvent[] = [];

  for (const ev of events) {
    if (!isValidIsoDate(ev.date)) continue;
    const rawEnd = getEffectiveEndDate(ev);
    const spanDays = Math.max(0, Math.min(400, diffDaysIso(ev.date, rawEnd)));
    const isMultiDay = spanDays > 0;

    if (ev.repeatsYearly) {
      // Check previous year (for spans crossing Dec -> Jan) and viewYear itself
      const candidateYears = spanDays > 0 ? [viewYear - 1, viewYear] : [viewYear];
      const baseYear = parseInt(ev.date.slice(0, 4), 10) || viewYear;
      for (const cy of candidateYears) {
        const occStart = resolveYearEventDateForYear(ev.date, cy);
        const occEnd = spanDays > 0 ? addDaysIso(occStart, spanDays) : occStart;
        if (occEnd < yearStart || occStart > yearEnd) continue;
        out.push({
          event: ev,
          occurrenceKey: `${ev.id}::${occStart}`,
          startIso: occStart,
          endIso: occEnd,
          clippedStart: occStart < yearStart ? yearStart : occStart,
          clippedEnd: occEnd > yearEnd ? yearEnd : occEnd,
          isRepeated: cy !== baseYear || Boolean(ev.repeatsYearly),
          isMultiDay,
        });
      }
    } else {
      const occStart = ev.date;
      const occEnd = spanDays > 0 ? addDaysIso(occStart, spanDays) : occStart;
      if (occEnd < yearStart || occStart > yearEnd) continue;
      out.push({
        event: ev,
        occurrenceKey: `${ev.id}::${occStart}`,
        startIso: occStart,
        endIso: occEnd,
        clippedStart: occStart < yearStart ? yearStart : occStart,
        clippedEnd: occEnd > yearEnd ? yearEnd : occEnd,
        isRepeated: false,
        isMultiDay,
      });
    }
  }

  return out.sort(
    (a, b) =>
      a.clippedStart.localeCompare(b.clippedStart) ||
      (a.event.time || "").localeCompare(b.event.time || "") ||
      a.event.title.localeCompare(b.event.title)
  );
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatCompactDayLabel(iso: string): string {
  const m = parseInt(iso.slice(5, 7), 10) - 1;
  const d = parseInt(iso.slice(8, 10), 10);
  if (m < 0 || m > 11 || !d) return iso;
  return `${d} ${SHORT_MONTHS[m]}`;
}

export function formatEventSpanLabel(startIso: string, endIso?: string): string {
  if (!endIso || endIso <= startIso) return formatCompactDayLabel(startIso);
  const sy = startIso.slice(0, 4);
  const sm = parseInt(startIso.slice(5, 7), 10) - 1;
  const sd = parseInt(startIso.slice(8, 10), 10);
  const ey = endIso.slice(0, 4);
  const em = parseInt(endIso.slice(5, 7), 10) - 1;
  const ed = parseInt(endIso.slice(8, 10), 10);
  if (sy === ey && sm === em) {
    return `${SHORT_MONTHS[sm]} ${sd}–${ed}`;
  }
  return `${SHORT_MONTHS[sm]} ${sd} – ${SHORT_MONTHS[em]} ${ed}`;
}

export interface UpcomingCalendarItem {
  id: string;
  targetDate: string;
  endDate?: string;
  title: string;
  kind: "event" | "exam" | "study";
  kindLabel: string;
  color: string;
  time?: string;
  repeatsYearly?: boolean;
  isOngoing?: boolean;
  daysUntil: number;
  countdownLabel: string;
}

function formatCountdown(
  targetIso: string,
  targetTime: string | undefined,
  nowMs: number,
  todayIso: string,
  isOngoing: boolean,
  endIso?: string
): string {
  if (isOngoing && endIso) {
    const endDays = diffDaysIso(todayIso, endIso);
    if (endDays <= 0) return "Ends today";
    if (endDays === 1) return "Ongoing · Ends tomorrow";
    return `Ongoing · ${endDays}d left`;
  }
  const days = diffDaysIso(todayIso, targetIso);
  if (days < 0) return "Passed";
  if (days === 0) {
    if (targetTime && /^\d{2}:\d{2}$/.test(targetTime)) {
      const [y, m, d] = targetIso.split("-").map((n) => parseInt(n, 10));
      const [hh, mm] = targetTime.split(":").map((n) => parseInt(n, 10));
      const targetMs = new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
      const diffMin = Math.round((targetMs - nowMs) / 60_000);
      if (diffMin > 60) {
        const hrs = Math.floor(diffMin / 60);
        const mins = diffMin % 60;
        return mins > 0 ? `In ${hrs}h ${mins}m` : `In ${hrs}h`;
      }
      if (diffMin > 0) return `In ${diffMin}m`;
      if (diffMin >= -59) return "Now";
    }
    return "Today";
  }
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days}d`;
  const weeks = Math.floor(days / 7);
  const rem = days % 7;
  if (days < 60) return rem > 0 ? `In ${weeks}w ${rem}d` : `In ${weeks}w`;
  return `In ${days}d`;
}

export function getUpcomingCountdowns(
  yearEvents: YearCalendarEvent[],
  exams: Array<{ id: string; subject: string; examTitle: string; date: string; time?: string }>,
  studyPlan: Array<{ id: string; subject: string; title: string; targetDate: string; done: boolean }>,
  nowMs: number,
  limit = 4
): UpcomingCalendarItem[] {
  const now = new Date(nowMs);
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const thisYear = now.getFullYear();

  const items: UpcomingCalendarItem[] = [];

  for (const ev of yearEvents) {
    if (!isValidIsoDate(ev.date)) continue;
    const rawEnd = getEffectiveEndDate(ev);
    const spanDays = Math.max(0, Math.min(400, diffDaysIso(ev.date, rawEnd)));

    let occStart = ev.date;
    let occEnd = spanDays > 0 ? addDaysIso(occStart, spanDays) : occStart;

    if (ev.repeatsYearly) {
      const prevStart = resolveYearEventDateForYear(ev.date, thisYear - 1);
      const prevEnd = spanDays > 0 ? addDaysIso(prevStart, spanDays) : prevStart;
      const curStart = resolveYearEventDateForYear(ev.date, thisYear);
      const curEnd = spanDays > 0 ? addDaysIso(curStart, spanDays) : curStart;
      if (prevEnd >= todayIso && prevStart <= todayIso) {
        occStart = prevStart;
        occEnd = prevEnd;
      } else if (curEnd >= todayIso) {
        occStart = curStart;
        occEnd = curEnd;
      } else {
        occStart = resolveYearEventDateForYear(ev.date, thisYear + 1);
        occEnd = spanDays > 0 ? addDaysIso(occStart, spanDays) : occStart;
      }
    } else if (occEnd < todayIso) {
      continue;
    }

    const isOngoing = occStart < todayIso && occEnd >= todayIso;
    const sortDate = isOngoing ? todayIso : occStart;
    const daysUntil = isOngoing ? 0 : diffDaysIso(todayIso, occStart);

    items.push({
      id: `ev-${ev.id}`,
      targetDate: isOngoing ? occStart : occStart,
      endDate: spanDays > 0 ? occEnd : undefined,
      title: ev.title,
      kind: "event",
      kindLabel: YEAR_EVENT_CATEGORY_META[ev.category].label,
      color: ev.color,
      time: ev.time,
      repeatsYearly: ev.repeatsYearly,
      isOngoing,
      daysUntil,
      countdownLabel: formatCountdown(
        sortDate,
        ev.time,
        nowMs,
        todayIso,
        isOngoing,
        spanDays > 0 ? occEnd : undefined
      ),
    });
  }

  for (const ex of exams) {
    if (!isValidIsoDate(ex.date) || ex.date < todayIso) continue;
    items.push({
      id: `ex-${ex.id}`,
      targetDate: ex.date,
      title: `${ex.subject} — ${ex.examTitle}`,
      kind: "exam",
      kindLabel: "Exam",
      color: "#f43f5e",
      time: ex.time || undefined,
      daysUntil: diffDaysIso(todayIso, ex.date),
      countdownLabel: formatCountdown(ex.date, ex.time || undefined, nowMs, todayIso, false),
    });
  }

  for (const sp of studyPlan) {
    if (sp.done || !isValidIsoDate(sp.targetDate) || sp.targetDate < todayIso) continue;
    items.push({
      id: `sp-${sp.id}`,
      targetDate: sp.targetDate,
      title: `${sp.subject}: ${sp.title}`,
      kind: "study",
      kindLabel: "Study step",
      color: "#a855f7",
      daysUntil: diffDaysIso(todayIso, sp.targetDate),
      countdownLabel: formatCountdown(sp.targetDate, undefined, nowMs, todayIso, false),
    });
  }

  return items
    .sort((a, b) => {
      if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
      if (a.isOngoing && !b.isOngoing) return -1;
      if (!a.isOngoing && b.isOngoing) return 1;
      return (a.time || "99:99").localeCompare(b.time || "99:99") || a.title.localeCompare(b.title);
    })
    .slice(0, limit);
}

function sanitizeEvent(raw: unknown): YearCalendarEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  const date = typeof obj.date === "string" ? obj.date.trim() : "";
  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  if (!id || !isValidIsoDate(date) || !title) return null;

  const rawEnd = typeof obj.endDate === "string" ? obj.endDate.trim() : "";
  const endDate = rawEnd && isValidIsoDate(rawEnd) && rawEnd > date ? rawEnd : undefined;

  const rawCat = String(obj.category || "personal");
  const category: YearEventCategory =
    rawCat === "academic" ||
    rawCat === "deadline" ||
    rawCat === "fitness" ||
    rawCat === "travel"
      ? rawCat
      : "personal";

  return {
    id,
    date,
    endDate,
    title,
    category,
    color:
      typeof obj.color === "string" && obj.color.trim()
        ? obj.color.trim()
        : YEAR_EVENT_CATEGORY_META[category].color,
    time: typeof obj.time === "string" && obj.time.trim() ? obj.time.trim() : undefined,
    notes: typeof obj.notes === "string" && obj.notes.trim() ? obj.notes.trim() : undefined,
    repeatsYearly: Boolean(obj.repeatsYearly),
    createdAt: typeof obj.createdAt === "number" ? obj.createdAt : Date.now(),
  };
}

export function loadYearEventsLocal(userId: string): YearCalendarEvent[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeEvent)
      .filter((e): e is YearCalendarEvent => e !== null)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""));
  } catch {
    return [];
  }
}

export function saveYearEventsLocal(userId: string, events: YearCalendarEvent[]): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(events));
  } catch {
    // Ignore storage quota errors
  }
}

function openCalendarDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open calendar DB"));
  });
}

export async function loadYearEventsIDB(userId: string): Promise<YearCalendarEvent[] | null> {
  try {
    const db = await openCalendarDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(userId);
      req.onsuccess = () => {
        if (!Array.isArray(req.result)) {
          resolve(null);
          return;
        }
        const cleaned = req.result
          .map(sanitizeEvent)
          .filter((e): e is YearCalendarEvent => e !== null)
          .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""));
        resolve(cleaned);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveYearEventsIDB(
  userId: string,
  events: YearCalendarEvent[]
): Promise<void> {
  try {
    const db = await openCalendarDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(events, userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback saved in localStorage
  }
}
