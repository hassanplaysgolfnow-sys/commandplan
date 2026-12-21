import { Calendar, Download, Printer, X } from "lucide-react";
import React from "react";
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  ExamItem,
  ScheduleBlock,
  SchoolClass,
} from "../types";
import { daysUntilDate, formatTime24To12, getTodayIso, timeToMinutes } from "../utils/time";

interface ScheduleExportModalProps {
  open: boolean;
  onClose: () => void;
  accentColor: string;
  textAccentColor: string;
  userName: string;
  classes: SchoolClass[];
  blocks: ScheduleBlock[];
  exams: ExamItem[];
}

const DAY_TO_ICS_BYDAY: Record<DayOfWeek, string> = {
  Mon: "MO",
  Tue: "TU",
  Wed: "WE",
  Thu: "TH",
  Fri: "FR",
  Sat: "SA",
  Sun: "SU",
};

function getNextDateForDay(day: DayOfWeek): string {
  const targetIdx = DAYS_OF_WEEK.indexOf(day); // 0=Mon .. 6=Sun
  const now = new Date();
  const jsDay = now.getDay();
  const currentIdx = jsDay === 0 ? 6 : jsDay - 1;
  const diff = (targetIdx - currentIdx + 7) % 7;
  const target = new Date(now);
  target.setDate(now.getDate() + diff);
  return getTodayIso(target);
}

function toIcsDateTime(isoDate: string, hhmm: string): string {
  const d = isoDate.replace(/-/g, "");
  const [h = "09", m = "00"] = (hhmm || "09:00").split(":");
  return `${d}T${h.padStart(2, "0")}${m.padStart(2, "0")}00`;
}

function escapeIcsText(val: string): string {
  return (val || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export const ScheduleExportModal: React.FC<ScheduleExportModalProps> = ({
  open,
  onClose,
  accentColor,
  textAccentColor,
  userName,
  classes,
  blocks,
  exams,
}) => {
  if (!open) return null;

  const sortedExams = [...exams].sort((a, b) => a.date.localeCompare(b.date));

  const handleDownloadIcs = () => {
    const lines: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//CommandPlan//Student Schedule Export//EN",
      "CALSCALE:GREGORIAN",
    ];

    const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

    classes.forEach((cls) => {
      const firstDate = getNextDateForDay(cls.day);
      lines.push(
        "BEGIN:VEVENT",
        `UID:class-${cls.id}@commandplan.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${toIcsDateTime(firstDate, cls.startTime)}`,
        `DTEND:${toIcsDateTime(firstDate, cls.endTime)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${DAY_TO_ICS_BYDAY[cls.day]}`,
        `SUMMARY:${escapeIcsText(cls.subject)}`,
        `LOCATION:${escapeIcsText(cls.roomOrNotes)}`,
        "END:VEVENT"
      );
    });

    blocks.forEach((blk) => {
      const blockDate = getNextDateForDay(blk.day);
      lines.push(
        "BEGIN:VEVENT",
        `UID:block-${blk.id}@commandplan.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${toIcsDateTime(blockDate, blk.startTime)}`,
        `DTEND:${toIcsDateTime(blockDate, blk.endTime)}`,
        `SUMMARY:${escapeIcsText(blk.title)}`,
        "END:VEVENT"
      );
    });

    sortedExams.forEach((ex) => {
      const startHHMM = ex.time || "09:00";
      const [h, m] = startHHMM.split(":").map((n) => parseInt(n, 10));
      const endHHMM = `${String(Math.min(23, (Number.isNaN(h) ? 9 : h) + 2)).padStart(2, "0")}:${String(
        Number.isNaN(m) ? 0 : m
      ).padStart(2, "0")}`;

      lines.push(
        "BEGIN:VEVENT",
        `UID:exam-${ex.id}@commandplan.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${toIcsDateTime(ex.date, startHHMM)}`,
        `DTEND:${toIcsDateTime(ex.date, endHHMM)}`,
        `SUMMARY:${escapeIcsText(`EXAM: ${ex.subject} - ${ex.examTitle}`)}`,
        `LOCATION:${escapeIcsText(ex.location)}`,
        `DESCRIPTION:${escapeIcsText(ex.priorityTopics.join(", "))}`,
        "END:VEVENT"
      );
    });

    lines.push("END:VCALENDAR");

    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `commandplan-schedule-${getTodayIso()}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-schedule-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-[#05080f]/85 backdrop-blur-sm p-4 print:static print:bg-white print:p-0 print:block"
    >
      <div className="w-full max-w-6xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.1] rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col print:max-h-none print:border-none print:bg-white print:shadow-none">
        {/* Modal Header (hidden in print) */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5" style={{ color: textAccentColor }} />
            <div>
              <h2 id="export-schedule-title" className="text-base font-semibold text-slate-900 dark:text-white">
                Weekly Calendar &amp; Printable PDF View
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Print or save as PDF, or export an .ics file for Google, Apple, or Outlook Calendar
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
              <span>Download .ics Calendar</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-colors whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Export View"
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Content */}
        <div className="p-6 overflow-y-auto bg-white text-slate-900 print-only-sheet space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-300">
            <div>
              <h3 className="text-xl font-bold text-slate-900">
                CommandPlan Weekly Schedule &amp; Exam Tracker
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Prepared for {userName} · Generated {getTodayIso()}
              </p>
            </div>
            <div className="text-xs font-mono-tabular text-slate-600">
              {classes.length} classes · {blocks.length} time blocks · {sortedExams.length} exams
            </div>
          </div>

          {/* 7-Day Weekly Calendar Grid */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-3">Weekly Calendar View (Mon–Sun)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 border border-slate-300 rounded-lg overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-300">
              {DAYS_OF_WEEK.map((day) => {
                const dayEntries = [
                  ...classes
                    .filter((c) => c.day === day)
                    .map((c) => ({
                      id: `c-${c.id}`,
                      startTime: c.startTime,
                      endTime: c.endTime,
                      title: c.subject,
                      sub: c.roomOrNotes || "Class",
                      kind: "Class",
                    })),
                  ...blocks
                    .filter((b) => b.day === day)
                    .map((b) => ({
                      id: `b-${b.id}`,
                      startTime: b.startTime,
                      endTime: b.endTime,
                      title: b.title,
                      sub: b.source === "ai-study" ? "Study Session" : "Scheduled",
                      kind: b.source === "ai-study" ? "Study" : "Block",
                    })),
                ].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

                return (
                  <div key={day} className="p-2.5 bg-white min-h-[160px]">
                    <div className="text-xs font-bold text-slate-900 pb-2 mb-2 border-b border-slate-200">
                      {day}
                    </div>
                    {dayEntries.length === 0 ? (
                      <p className="text-[11px] text-slate-400">Open</p>
                    ) : (
                      <div className="space-y-2">
                        {dayEntries.map((item) => (
                          <div key={item.id} className="p-2 rounded border border-slate-200 bg-slate-50">
                            <div className="font-mono-tabular text-[10px] font-semibold text-slate-600">
                              {formatTime24To12(item.startTime)} – {formatTime24To12(item.endTime)}
                            </div>
                            <div className="text-xs font-semibold text-slate-900 leading-snug mt-0.5">
                              {item.title}
                            </div>
                            <div className="text-[10px] text-slate-600 mt-0.5">
                              {item.kind} · {item.sub}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Upcoming Exam Dates Table */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-3">Exam Dates &amp; Countdowns</h4>
            {sortedExams.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 border border-slate-200 rounded-lg px-4">
                No exam dates added yet.
              </p>
            ) : (
              <table className="w-full text-left border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300">
                    <th className="py-2 px-3 font-semibold text-slate-900">Date &amp; Time</th>
                    <th className="py-2 px-3 font-semibold text-slate-900">Subject &amp; Exam</th>
                    <th className="py-2 px-3 font-semibold text-slate-900">Location</th>
                    <th className="py-2 px-3 font-semibold text-slate-900 text-right">Countdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedExams.map((ex) => {
                    const left = daysUntilDate(ex.date);
                    return (
                      <tr key={ex.id}>
                        <td className="py-2 px-3 font-mono-tabular text-slate-800 whitespace-nowrap">
                          {ex.date} {ex.time ? `· ${formatTime24To12(ex.time)}` : ""}
                        </td>
                        <td className="py-2 px-3 text-slate-900">
                          <span className="font-semibold">{ex.subject}</span> — {ex.examTitle}
                          {ex.priorityTopics.length > 0 && (
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              Topics: {ex.priorityTopics.join(", ")}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-700">{ex.location || "—"}</td>
                        <td className="py-2 px-3 font-mono-tabular text-right font-semibold text-slate-900 whitespace-nowrap">
                          {left < 0 ? "Passed" : left === 0 ? "Today" : `${left}d left`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
