import { ArrowRight, CalendarClock, Clock, FileText, Sparkles, Timer } from "lucide-react";
import React, { useEffect, useState } from "react";
import { ExamItem, ScheduleBlock, SchoolClass } from "../types";
import {
  formatTime24To12,
  getCurrentDayOfWeek,
  parseLocalDateTimeMs,
  timeToMinutes,
} from "../utils/time";

interface DashboardNextUpCardProps {
  exams: ExamItem[];
  scheduleBlocks: ScheduleBlock[];
  schoolClasses: SchoolClass[];
  onOpenSchedule: () => void;
  onOpenSchool: () => void;
  onOpenNotes: () => void;
  onStartFocus: () => void;
  onOpenAi: () => void;
}

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return "Starting now";
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export const DashboardNextUpCard: React.FC<DashboardNextUpCardProps> = ({
  exams,
  scheduleBlocks,
  schoolClasses,
  onOpenSchedule,
  onOpenSchool,
  onOpenNotes,
  onStartFocus,
  onOpenAi,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const now = new Date(nowMs);
  const todayDay = getCurrentDayOfWeek(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const todayUpcoming = [
    ...scheduleBlocks
      .filter((b) => b.day === todayDay)
      .map((b) => ({
        id: b.id,
        title: b.title,
        startTime: b.startTime,
        endTime: b.endTime,
        meta: "Block",
      })),
    ...schoolClasses
      .filter((c) => c.day === todayDay)
      .map((c) => ({
        id: c.id,
        title: c.subject,
        startTime: c.startTime,
        endTime: c.endTime,
        meta: c.roomOrNotes || "Class",
      })),
  ]
    .filter((ev) => timeToMinutes(ev.startTime) >= nowMinutes)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const upcomingExams = exams
    .map((exam) => ({
      exam,
      targetMs: parseLocalDateTimeMs(exam.date, exam.time || "09:00"),
    }))
    .filter((item) => Number.isFinite(item.targetMs) && item.targetMs >= nowMs)
    .sort((a, b) => a.targetMs - b.targetMs);

  const nextExam = upcomingExams[0];
  const nextEvent = todayUpcoming[0];

  let nextEventTargetMs: number | null = null;
  if (nextEvent) {
    const [hh, mm] = nextEvent.startTime.split(":").map(Number);
    const d = new Date(now);
    d.setHours(hh, mm, 0, 0);
    nextEventTargetMs = d.getTime();
  }

  const primaryType = nextEvent ? "event" : nextExam ? "exam" : "empty";
  const remainingToday = nextEvent ? todayUpcoming.slice(1, 4) : [];

  return (
    <section
      aria-label="Next Up"
      className="cp-glass-card rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-6 h-full"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Next Up</h2>
          <button
            type="button"
            onClick={primaryType === "exam" ? onOpenSchool : onOpenSchedule}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors inline-flex items-center gap-1"
          >
            <span>{primaryType === "exam" ? "Exams" : "Schedule"}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {primaryType === "event" && nextEvent ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {formatTime24To12(nextEvent.startTime)} – {formatTime24To12(nextEvent.endTime)}
              </span>
              {nextEventTargetMs !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatCountdown(nextEventTargetMs - nowMs)}</span>
                </>
              )}
            </div>
            <p className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
              {nextEvent.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{nextEvent.meta}</p>
          </div>
        ) : primaryType === "exam" && nextExam ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
              <span>{nextExam.exam.date}</span>
              <span aria-hidden="true">·</span>
              <span>{formatCountdown(nextExam.targetMs - nowMs)}</span>
            </div>
            <p className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
              {nextExam.exam.subject}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {nextExam.exam.examTitle}
              {nextExam.exam.location ? ` · ${nextExam.exam.location}` : ""}
            </p>
          </div>
        ) : (
          <div className="space-y-2 py-2">
            <p className="text-base font-medium text-slate-900 dark:text-white">
              Your schedule is clear
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Add a time block for today or log an upcoming exam to see your live countdown here.
            </p>
          </div>
        )}

        {/* Secondary upcoming exam line when a today block is primary */}
        {primaryType === "event" && nextExam && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 dark:text-slate-300 truncate">
              Exam · {nextExam.exam.subject}
            </span>
            <button
              type="button"
              onClick={onOpenSchool}
              className="font-mono-tabular text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              {formatCountdown(nextExam.targetMs - nowMs)}
            </button>
          </div>
        )}

        {/* Quiet list of next items today */}
        {remainingToday.length > 0 && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Later today
            </p>
            <ul className="space-y-2">
              {remainingToday.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <span className="text-slate-700 dark:text-slate-300 truncate">
                    {item.title}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    {formatTime24To12(item.startTime)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Quiet quick-access drawer & view links */}
      <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
        <button
          type="button"
          onClick={onStartFocus}
          className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <Timer className="w-3.5 h-3.5" />
          <span>Focus Sprint</span>
        </button>
        <button
          type="button"
          onClick={onOpenNotes}
          className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Brain Dump</span>
        </button>
        <button
          type="button"
          onClick={onOpenAi}
          className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Assistant</span>
        </button>
      </div>
    </section>
  );
};
