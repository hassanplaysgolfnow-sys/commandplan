import { DayOfWeek, ModeId } from "../types";
import { getTodayIso } from "./time";

export type MagicIntent = "task" | "exam" | "focus";

export interface ParsedMagicInput {
  raw: string;
  intent: MagicIntent;
  title: string;
  mode?: ModeId;
  priority: "High" | "Normal";
  priorityLabel: "High" | "Medium" | "Low";
  dateIso?: string;
  dayOfWeek?: DayOfWeek;
  dateLabel?: string;
  time24?: string;
  timeLabel?: string;
  durationMinutes?: number;
  hasTokens: boolean;
}

const WEEKDAY_MAP: Array<{ re: RegExp; jsDay: number; short: DayOfWeek; label: string }> = [
  { re: /\b(?:on\s+)?(?:next\s+)?(sunday|sun)\b/i, jsDay: 0, short: "Sun", label: "Sun" },
  { re: /\b(?:on\s+)?(?:next\s+)?(monday|mon)\b/i, jsDay: 1, short: "Mon", label: "Mon" },
  { re: /\b(?:on\s+)?(?:next\s+)?(tuesday|tue|tues)\b/i, jsDay: 2, short: "Tue", label: "Tue" },
  { re: /\b(?:on\s+)?(?:next\s+)?(wednesday|wed)\b/i, jsDay: 3, short: "Wed", label: "Wed" },
  { re: /\b(?:on\s+)?(?:next\s+)?(thursday|thu|thur|thurs)\b/i, jsDay: 4, short: "Thu", label: "Thu" },
  { re: /\b(?:on\s+)?(?:next\s+)?(friday|fri)\b/i, jsDay: 5, short: "Fri", label: "Fri" },
  { re: /\b(?:on\s+)?(?:next\s+)?(saturday|sat)\b/i, jsDay: 6, short: "Sat", label: "Sat" },
];

const JS_DAY_TO_SHORT: DayOfWeek[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function format12Hour(hh: number, mm: number): string {
  const period = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm === 0 ? `${h12}:00 ${period}` : `${h12}:${String(mm).padStart(2, "0")} ${period}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

export function parseMagicInput(rawInput: string, now = new Date()): ParsedMagicInput {
  const raw = rawInput.trim();
  let working = raw;
  let hasTokens = false;

  // 1. Intent detection (exam / focus / task)
  let intent: MagicIntent = "task";
  if (/\b(focus\s+sprint|deep\s+work|pomodoro|sprint\s+\d+)\b/i.test(raw)) {
    intent = "focus";
    hasTokens = true;
  } else if (/\b(exam|midterm|final|quiz\s+on|test\s+on)\b/i.test(raw)) {
    intent = "exam";
    hasTokens = true;
  }

  // 2. Duration parsing (e.g. "45m", "45 min", "1h", "1.5hr", "90 minutes")
  let durationMinutes: number | undefined;
  const durMinMatch = working.match(/\b(\d{1,3})\s*(?:m|min|mins|minute|minutes)\b/i);
  const durHrMatch = working.match(/\b(\d(?:\.\d)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  if (durHrMatch) {
    const val = Math.round(parseFloat(durHrMatch[1]) * 60);
    if (val >= 5 && val <= 480) {
      durationMinutes = val;
      hasTokens = true;
      working = working.replace(durHrMatch[0], " ");
    }
  } else if (durMinMatch) {
    const val = parseInt(durMinMatch[1], 10);
    if (val >= 1 && val <= 480) {
      durationMinutes = val;
      hasTokens = true;
      working = working.replace(durMinMatch[0], " ");
    }
  }

  // 3. Priority parsing (high / urgent / medium / low)
  let priority: "High" | "Normal" = "Normal";
  let priorityLabel: "High" | "Medium" | "Low" = "Medium";
  const highMatch = working.match(/(?:!|\bpriority[:\s]*)?\b(high|urgent|critical|asap|p1)\b/i);
  const lowMatch = working.match(/(?:!|\bpriority[:\s]*)?\b(low|minor|p3)\b/i);
  const medMatch = working.match(/(?:!|\bpriority[:\s]*)?\b(medium|med|normal|p2)\b/i);
  if (highMatch) {
    priority = "High";
    priorityLabel = "High";
    hasTokens = true;
    working = working.replace(highMatch[0], " ");
  } else if (lowMatch) {
    priority = "Normal";
    priorityLabel = "Low";
    hasTokens = true;
    working = working.replace(lowMatch[0], " ");
  } else if (medMatch) {
    priority = "Normal";
    priorityLabel = "Medium";
    hasTokens = true;
    working = working.replace(medMatch[0], " ");
  }

  // 4. Mode parsing
  let mode: ModeId | undefined;
  if (/\b(school|study|homework|assignment|exam|midterm|lecture|class|algebra|calculus|physics|biology|chemistry|history|essay)\b/i.test(raw)) {
    mode = "school";
  } else if (/\b(fitness|workout|gym|run|running|cardio|lift|health|walk|mobility|yoga)\b/i.test(raw)) {
    mode = "fitness";
  } else if (/\b(projects?|build|code|coding|ship|deploy|feature|bug|repo|app)\b/i.test(raw)) {
    mode = "projects";
  } else if (/\b(daily\s+reset|daily|habit|chores?|clean|groceries|errand)\b/i.test(raw)) {
    mode = "daily";
  } else if (intent === "focus") {
    mode = "focus";
  }
  const explicitModeMatch = working.match(/(?:#|@)?\b(daily\s+reset|school|fitness|projects?)\b/i);
  if (explicitModeMatch && /^(#|@)/.test(explicitModeMatch[0])) {
    hasTokens = true;
    working = working.replace(explicitModeMatch[0], " ");
  }

  // 5. Date parsing (today, tomorrow, weekdays)
  let dateIso: string | undefined;
  let dayOfWeek: DayOfWeek | undefined;
  let dateLabel: string | undefined;

  const tmrwMatch = working.match(/\b(tomorrow|tmrw|tmr)\b/i);
  const todayMatch = working.match(/\b(today|tonight)\b/i);
  if (tmrwMatch) {
    const d = addDays(now, 1);
    dateIso = getTodayIso(d);
    dayOfWeek = JS_DAY_TO_SHORT[d.getDay()];
    dateLabel = "Tomorrow";
    hasTokens = true;
    working = working.replace(tmrwMatch[0], " ");
  } else if (todayMatch) {
    dateIso = getTodayIso(now);
    dayOfWeek = JS_DAY_TO_SHORT[now.getDay()];
    dateLabel = todayMatch[1].toLowerCase() === "tonight" ? "Tonight" : "Today";
    hasTokens = true;
    working = working.replace(todayMatch[0], " ");
  } else {
    for (const wd of WEEKDAY_MAP) {
      const m = working.match(wd.re);
      if (m) {
        const isNext = /\bnext\b/i.test(m[0]);
        let diff = (wd.jsDay - now.getDay() + 7) % 7;
        if (diff === 0 || isNext) diff += diff === 0 ? 7 : 0;
        const d = addDays(now, diff);
        dateIso = getTodayIso(d);
        dayOfWeek = wd.short;
        dateLabel = wd.label;
        hasTokens = true;
        working = working.replace(m[0], " ");
        break;
      }
    }
  }

  // 6. Time parsing (e.g. "6pm", "9:30 am", "14:00", "at 7pm")
  let time24: string | undefined;
  let timeLabel: string | undefined;
  const time12Match = working.match(/\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
  const time24Match = working.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (time12Match) {
    let hh = parseInt(time12Match[1], 10);
    const mm = time12Match[2] ? parseInt(time12Match[2], 10) : 0;
    const isPm = time12Match[3].toLowerCase() === "pm";
    if (isPm && hh < 12) hh += 12;
    if (!isPm && hh === 12) hh = 0;
    time24 = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    timeLabel = format12Hour(hh, mm);
    hasTokens = true;
    working = working.replace(time12Match[0], " ");
  } else if (time24Match) {
    const hh = parseInt(time24Match[1], 10);
    const mm = parseInt(time24Match[2], 10);
    time24 = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    timeLabel = format12Hour(hh, mm);
    hasTokens = true;
    working = working.replace(time24Match[0], " ");
  }

  const cleanedTitle = working
    .replace(/\b(at|on|by|for)\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, "")
    .trim();

  return {
    raw,
    intent,
    title: cleanedTitle || raw,
    mode,
    priority,
    priorityLabel,
    dateIso,
    dayOfWeek,
    dateLabel,
    time24,
    timeLabel,
    durationMinutes,
    hasTokens,
  };
}
