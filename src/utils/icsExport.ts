import { DayOfWeek, ExamItem, ScheduleBlock, SchoolClass, StudyPlanItem } from "../types";

const DAY_TO_RRULE: Record<DayOfWeek, string> = {
  Mon: "MO",
  Tue: "TU",
  Wed: "WE",
  Thu: "TH",
  Fri: "FR",
  Sat: "SA",
  Sun: "SU",
};

const DAY_TO_JS_OFFSET: Record<DayOfWeek, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 0,
};

function escapeIcs(text: string): string {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatUtcStamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function formatLocalDateTime(date: Date, hhmm: string): string {
  const [hStr, mStr] = (hhmm || "09:00").split(":");
  const h = Math.max(0, Math.min(23, parseInt(hStr, 10) || 9));
  const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(h)}${pad(m)}00`;
}

function formatIsoDateBasic(isoDate: string): string {
  const cleaned = (isoDate || "").replace(/[^0-9]/g, "");
  if (cleaned.length === 8) return cleaned;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

function nextOccurrenceDate(targetDay: DayOfWeek): Date {
  const now = new Date();
  const target = DAY_TO_JS_OFFSET[targetDay];
  const diff = (target - now.getDay() + 7) % 7;
  const out = new Date(now);
  out.setDate(now.getDate() + diff);
  return out;
}

function buildExamEventLines(exam: ExamItem, dtStamp: string): string[] {
  const uid = `exam-${exam.id}@commandplan.local`;
  const summary = escapeIcs(`Exam: ${exam.subject} — ${exam.examTitle}`);
  const descParts = [
    exam.priorityTopics?.length ? `Priority topics: ${exam.priorityTopics.join(", ")}` : "",
    "Exported from CommandPlan",
  ].filter(Boolean);
  const desc = escapeIcs(descParts.join(" | "));
  const loc = escapeIcs(exam.location || "");

  if (exam.time && /^\d{2}:\d{2}$/.test(exam.time)) {
    const [y, mo, d] = exam.date.split("-").map((v) => parseInt(v, 10));
    const start = new Date(y, (mo || 1) - 1, d || 1);
    const [hStr, mStr] = exam.time.split(":");
    const startMins = (parseInt(hStr, 10) || 9) * 60 + (parseInt(mStr, 10) || 0);
    const endMins = Math.min(23 * 60 + 59, startMins + 90);
    const endHHMM = `${String(Math.floor(endMins / 60)).padStart(2, "0")}:${String(endMins % 60).padStart(2, "0")}`;
    return [
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatLocalDateTime(start, exam.time)}`,
      `DTEND:${formatLocalDateTime(start, endHHMM)}`,
      `SUMMARY:${summary}`,
      desc ? `DESCRIPTION:${desc}` : "",
      loc ? `LOCATION:${loc}` : "",
      "END:VEVENT",
    ].filter(Boolean);
  }

  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${formatIsoDateBasic(exam.date)}`,
    `SUMMARY:${summary}`,
    desc ? `DESCRIPTION:${desc}` : "",
    loc ? `LOCATION:${loc}` : "",
    "END:VEVENT",
  ].filter(Boolean);
}

export function buildCalendarIcs(options: {
  calendarName: string;
  blocks?: ScheduleBlock[];
  classes?: SchoolClass[];
  exams?: ExamItem[];
  studyPlan?: StudyPlanItem[];
}): string {
  const dtStamp = formatUtcStamp();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CommandPlan//Calendar Export//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(options.calendarName)}`,
  ];

  (options.classes || []).forEach((cls) => {
    const startDate = nextOccurrenceDate(cls.day);
    lines.push(
      "BEGIN:VEVENT",
      `UID:class-${cls.id}@commandplan.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatLocalDateTime(startDate, cls.startTime)}`,
      `DTEND:${formatLocalDateTime(startDate, cls.endTime)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${DAY_TO_RRULE[cls.day]}`,
      `SUMMARY:${escapeIcs(cls.subject)}`,
      cls.roomOrNotes ? `LOCATION:${escapeIcs(cls.roomOrNotes)}` : "",
      "END:VEVENT"
    );
  });

  (options.blocks || []).forEach((blk) => {
    const startDate = nextOccurrenceDate(blk.day);
    lines.push(
      "BEGIN:VEVENT",
      `UID:block-${blk.id}@commandplan.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatLocalDateTime(startDate, blk.startTime)}`,
      `DTEND:${formatLocalDateTime(startDate, blk.endTime)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${DAY_TO_RRULE[blk.day]}`,
      `SUMMARY:${escapeIcs(blk.title)}`,
      "DESCRIPTION:CommandPlan scheduled focus block",
      "END:VEVENT"
    );
  });

  (options.exams || []).forEach((exam) => {
    lines.push(...buildExamEventLines(exam, dtStamp));
  });

  (options.studyPlan || []).forEach((item) => {
    if (!item.targetDate) return;
    lines.push(
      "BEGIN:VEVENT",
      `UID:study-${item.id}@commandplan.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${formatIsoDateBasic(item.targetDate)}`,
      `SUMMARY:${escapeIcs(`Study: ${item.subject} — ${item.title}`)}`,
      `DESCRIPTION:${escapeIcs(`Priority: ${item.priority} | ${item.done ? "Completed" : "Planned"}`)}`,
      "END:VEVENT"
    );
  });

  lines.push("END:VCALENDAR");
  return lines.filter(Boolean).join("\r\n");
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
