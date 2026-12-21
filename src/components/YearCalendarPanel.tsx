import {
  BellRing,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flame,
  GraduationCap,
  Grid3X3,
  Maximize2,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import {
  DayOfWeek,
  ExamItem,
  ReminderItem,
  ScheduleBlock,
  SchoolClass,
  StudyPlanItem,
  YearCalendarEvent,
  YearEventCategory,
} from "../types";
import {
  addDaysIso,
  diffDaysIso,
  formatCompactDayLabel,
  formatEventSpanLabel,
  getProjectedOccurrencesForYear,
  getUpcomingCountdowns,
  isValidIsoDate,
  ProjectedYearEvent,
  YEAR_EVENT_CATEGORY_META,
} from "../utils/yearCalendarStorage";
import {
  formatTime24To12,
  generateId,
  getCurrentDayOfWeek,
  getTodayIso,
} from "../utils/time";

interface YearCalendarPanelProps {
  accentColor: string;
  textAccentColor: string;
  yearEvents: YearCalendarEvent[];
  exams: ExamItem[];
  studyPlan: StudyPlanItem[];
  reminders: ReminderItem[];
  schoolClasses: SchoolClass[];
  scheduleBlocks: ScheduleBlock[];
  activeDates: string[];
  onSaveEvent: (event: YearCalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onJumpToScheduleDay: (day: DayOfWeek) => void;
  onToggleStudyItem: (id: string) => void;
  onOpenExport?: () => void;
}

type CalendarFilter = "all" | "events" | "exams" | "study" | "reminders" | "active";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const FILTER_OPTIONS: Array<{ id: CalendarFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "events", label: "Events" },
  { id: "exams", label: "Exams" },
  { id: "study", label: "Study" },
  { id: "reminders", label: "Reminders" },
  { id: "active", label: "Active Days" },
];

const CATEGORY_ORDER: YearEventCategory[] = [
  "personal",
  "academic",
  "deadline",
  "fitness",
  "travel",
];

function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function formatReadableDate(iso: string): string {
  const d = parseIsoDateLocal(iso);
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function buildIso(year: number, monthIdx: number, day: number): string {
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(56, 189, 248, ${alpha})`;
}

interface MonthHighlightItem {
  key: string;
  targetDate: string;
  dateLabel: string;
  title: string;
  color: string;
  repeatsYearly?: boolean;
  isSpan?: boolean;
  eventId?: string;
}

export const YearCalendarPanel: React.FC<YearCalendarPanelProps> = ({
  accentColor,
  textAccentColor,
  yearEvents,
  exams,
  studyPlan,
  reminders,
  schoolClasses,
  scheduleBlocks,
  activeDates,
  onSaveEvent,
  onDeleteEvent,
  onJumpToScheduleDay,
  onToggleStudyItem,
  onOpenExport,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const todayIso = useMemo(() => {
    const d = new Date(nowMs);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  }, [nowMs]);

  const currentYear = new Date(nowMs).getFullYear();

  const [viewYear, setViewYear] = useState<number>(currentYear);
  const [zoomMonth, setZoomMonth] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIso());
  const [filter, setFilter] = useState<CalendarFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [yearSwitchNotice, setYearSwitchNotice] = useState<string | null>(null);

  // Event composer state
  const [showForm, setShowForm] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [evtDate, setEvtDate] = useState<string>(() => getTodayIso());
  const [evtEndDate, setEvtEndDate] = useState<string>("");
  const [evtTitle, setEvtTitle] = useState<string>("");
  const [evtCategory, setEvtCategory] = useState<YearEventCategory>("personal");
  const [evtTime, setEvtTime] = useState<string>("");
  const [evtNotes, setEvtNotes] = useState<string>("");
  const [evtRepeatsYearly, setEvtRepeatsYearly] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!yearSwitchNotice) return;
    const t = window.setTimeout(() => setYearSwitchNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [yearSwitchNotice]);

  const activeDateSet = useMemo(() => new Set(activeDates), [activeDates]);

  // Expand all year events (including annual repeats & cross-year multi-day spans) for the active viewYear
  const projectedEventsForYear = useMemo(
    () => getProjectedOccurrencesForYear(yearEvents, viewYear),
    [yearEvents, viewYear]
  );

  // Index projected events (single + multi-day span days) and other dated items for fast O(1) lookup
  const indexed = useMemo(() => {
    const eventsByDate: Record<string, ProjectedYearEvent[]> = {};
    const spanSegmentsByDate: Record<string, ProjectedYearEvent[]> = {};
    const examsByDate: Record<string, ExamItem[]> = {};
    const studyByDate: Record<string, StudyPlanItem[]> = {};
    const remindersByDate: Record<string, ReminderItem[]> = {};

    for (const occ of projectedEventsForYear) {
      const start = occ.clippedStart;
      const end = occ.clippedEnd;
      const totalDays = Math.max(0, Math.min(400, diffDaysIso(start, end)));
      for (let i = 0; i <= totalDays; i++) {
        const dayIso = i === 0 ? start : addDaysIso(start, i);
        if (!eventsByDate[dayIso]) eventsByDate[dayIso] = [];
        eventsByDate[dayIso].push(occ);
        if (occ.isMultiDay) {
          if (!spanSegmentsByDate[dayIso]) spanSegmentsByDate[dayIso] = [];
          spanSegmentsByDate[dayIso].push(occ);
        }
      }
    }

    for (const ex of exams) {
      if (!examsByDate[ex.date]) examsByDate[ex.date] = [];
      examsByDate[ex.date].push(ex);
    }
    for (const sp of studyPlan) {
      if (!studyByDate[sp.targetDate]) studyByDate[sp.targetDate] = [];
      studyByDate[sp.targetDate].push(sp);
    }
    for (const rem of reminders) {
      if (!remindersByDate[rem.targetDate]) remindersByDate[rem.targetDate] = [];
      remindersByDate[rem.targetDate].push(rem);
    }

    return {
      eventsByDate,
      spanSegmentsByDate,
      examsByDate,
      studyByDate,
      remindersByDate,
    };
  }, [projectedEventsForYear, exams, studyPlan, reminders]);

  // Keep selected date's projected occurrences even if selectedDate is outside viewYear
  const selectedDayOccurrences = useMemo(() => {
    const selYear = parseInt(selectedDate.slice(0, 4), 10);
    if (selYear === viewYear) {
      return indexed.eventsByDate[selectedDate] || [];
    }
    return getProjectedOccurrencesForYear(yearEvents, selYear).filter(
      (occ) => occ.clippedStart <= selectedDate && occ.clippedEnd >= selectedDate
    );
  }, [selectedDate, viewYear, indexed.eventsByDate, yearEvents]);

  // Upcoming live countdowns strip (next 4 events/exams/study deadlines)
  const upcomingItems = useMemo(
    () => getUpcomingCountdowns(yearEvents, exams, studyPlan, nowMs, 4),
    [yearEvents, exams, studyPlan, nowMs]
  );

  const yearPrefix = `${viewYear}-`;

  const yearStats = useMemo(() => {
    const eventsCount = projectedEventsForYear.length;
    const recurringCount = projectedEventsForYear.filter((p) => p.event.repeatsYearly).length;
    const examsCount = exams.filter((e) => e.date.startsWith(yearPrefix)).length;
    const studyCount = studyPlan.filter((s) => s.targetDate.startsWith(yearPrefix)).length;
    const remindersCount = reminders.filter((r) => r.targetDate.startsWith(yearPrefix)).length;
    const activeCount = activeDates.filter((d) => d.startsWith(yearPrefix)).length;
    return {
      eventsCount,
      recurringCount,
      examsCount,
      studyCount,
      remindersCount,
      activeCount,
    };
  }, [projectedEventsForYear, exams, studyPlan, reminders, activeDates, yearPrefix]);

  // Build month highlights for the 12-month overview
  const monthHighlights = useMemo(() => {
    const byMonth: MonthHighlightItem[][] = Array.from({ length: 12 }, () => []);

    const showEvents = filter === "all" || filter === "events";
    const showExams = filter === "all" || filter === "exams";
    const showStudy = filter === "all" || filter === "study";
    const showReminders = filter === "all" || filter === "reminders";

    if (showEvents) {
      for (const occ of projectedEventsForYear) {
        const startM = parseInt(occ.clippedStart.slice(5, 7), 10) - 1;
        const endM = parseInt(occ.clippedEnd.slice(5, 7), 10) - 1;
        for (let m = Math.max(0, startM); m <= Math.min(11, endM); m++) {
          const monthStart = buildIso(viewYear, m, 1);
          const targetDate = occ.clippedStart > monthStart ? occ.clippedStart : monthStart;
          byMonth[m].push({
            key: `${occ.occurrenceKey}-m${m}`,
            targetDate,
            dateLabel: occ.isMultiDay
              ? formatEventSpanLabel(occ.startIso, occ.endIso)
              : formatCompactDayLabel(occ.startIso),
            title: occ.event.title,
            color: occ.event.color,
            repeatsYearly: occ.event.repeatsYearly,
            isSpan: occ.isMultiDay,
            eventId: occ.event.id,
          });
        }
      }
    }

    if (showExams) {
      for (const ex of exams) {
        if (!ex.date.startsWith(yearPrefix)) continue;
        const m = parseInt(ex.date.slice(5, 7), 10) - 1;
        if (m < 0 || m > 11) continue;
        byMonth[m].push({
          key: `ex-${ex.id}`,
          targetDate: ex.date,
          dateLabel: formatCompactDayLabel(ex.date),
          title: `${ex.subject} · ${ex.examTitle}`,
          color: "#f43f5e",
        });
      }
    }

    if (showStudy) {
      for (const sp of studyPlan) {
        if (!sp.targetDate.startsWith(yearPrefix)) continue;
        const m = parseInt(sp.targetDate.slice(5, 7), 10) - 1;
        if (m < 0 || m > 11) continue;
        byMonth[m].push({
          key: `sp-${sp.id}`,
          targetDate: sp.targetDate,
          dateLabel: formatCompactDayLabel(sp.targetDate),
          title: `${sp.subject}: ${sp.title}`,
          color: "#a855f7",
        });
      }
    }

    if (showReminders) {
      for (const rm of reminders) {
        if (!rm.targetDate.startsWith(yearPrefix)) continue;
        const m = parseInt(rm.targetDate.slice(5, 7), 10) - 1;
        if (m < 0 || m > 11) continue;
        byMonth[m].push({
          key: `rm-${rm.id}`,
          targetDate: rm.targetDate,
          dateLabel: formatCompactDayLabel(rm.targetDate),
          title: rm.label,
          color: "#38bdf8",
        });
      }
    }

    return byMonth.map((list) =>
      list.sort(
        (a, b) => a.targetDate.localeCompare(b.targetDate) || a.title.localeCompare(b.title)
      )
    );
  }, [projectedEventsForYear, exams, studyPlan, reminders, viewYear, yearPrefix, filter]);

  // Live search matches across all years so users always find what they typed and auto-jump
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      id: string;
      date: string;
      endDate?: string;
      label: string;
      kind: string;
      color: string;
      repeatsYearly?: boolean;
    }> = [];

    for (const ev of yearEvents) {
      if (
        ev.title.toLowerCase().includes(q) ||
        (ev.notes || "").toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        ev.date.includes(q) ||
        (ev.endDate || "").includes(q)
      ) {
        results.push({
          id: `ev-${ev.id}`,
          date: ev.date,
          endDate: ev.endDate,
          label: ev.title,
          kind: YEAR_EVENT_CATEGORY_META[ev.category].label,
          color: ev.color,
          repeatsYearly: ev.repeatsYearly,
        });
      }
    }
    for (const ex of exams) {
      if (
        ex.subject.toLowerCase().includes(q) ||
        ex.examTitle.toLowerCase().includes(q) ||
        ex.date.includes(q)
      ) {
        results.push({
          id: `ex-${ex.id}`,
          date: ex.date,
          label: `${ex.subject} — ${ex.examTitle}`,
          kind: "Exam",
          color: "#f43f5e",
        });
      }
    }
    for (const sp of studyPlan) {
      if (sp.title.toLowerCase().includes(q) || sp.subject.toLowerCase().includes(q)) {
        results.push({
          id: `sp-${sp.id}`,
          date: sp.targetDate,
          label: `${sp.subject}: ${sp.title}`,
          kind: "Study step",
          color: "#a855f7",
        });
      }
    }
    for (const rem of reminders) {
      if (rem.label.toLowerCase().includes(q) || rem.targetDate.includes(q)) {
        results.push({
          id: `rem-${rem.id}`,
          date: rem.targetDate,
          label: rem.label,
          kind: "Reminder",
          color: "#38bdf8",
        });
      }
    }

    return results.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
  }, [searchQuery, yearEvents, exams, studyPlan, reminders]);

  const nextUpcomingExam = useMemo(() => {
    return [...exams]
      .filter((e) => e.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
  }, [exams, todayIso]);

  const selectedDayOfWeek = useMemo(
    () => getCurrentDayOfWeek(parseIsoDateLocal(selectedDate)),
    [selectedDate]
  );

  const selectedExams = indexed.examsByDate[selectedDate] || [];
  const selectedStudy = indexed.studyByDate[selectedDate] || [];
  const selectedReminders = indexed.remindersByDate[selectedDate] || [];
  const selectedIsActiveDay = activeDateSet.has(selectedDate);

  const selectedWeekdayClasses = useMemo(
    () =>
      schoolClasses
        .filter((c) => c.day === selectedDayOfWeek)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [schoolClasses, selectedDayOfWeek]
  );

  const selectedWeekdayBlocks = useMemo(
    () =>
      scheduleBlocks
        .filter((b) => b.day === selectedDayOfWeek)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [scheduleBlocks, selectedDayOfWeek]
  );

  const openNewEventForm = (targetDate = selectedDate) => {
    setEditingId(null);
    setEvtDate(targetDate);
    setEvtEndDate("");
    setEvtTitle("");
    setEvtCategory("personal");
    setEvtTime("");
    setEvtNotes("");
    setEvtRepeatsYearly(false);
    setFormError(null);
    setShowForm(true);
  };

  const openEditEventForm = (ev: YearCalendarEvent) => {
    setEditingId(ev.id);
    setEvtDate(ev.date);
    setEvtEndDate(ev.endDate || "");
    setEvtTitle(ev.title);
    setEvtCategory(ev.category);
    setEvtTime(ev.time || "");
    setEvtNotes(ev.notes || "");
    setEvtRepeatsYearly(Boolean(ev.repeatsYearly));
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmitEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = evtTitle.trim();
    if (!title) {
      setFormError("Please enter an event title.");
      return;
    }
    if (!isValidIsoDate(evtDate)) {
      setFormError("Please enter a valid start date.");
      return;
    }
    const cleanEnd = evtEndDate.trim();
    if (cleanEnd) {
      if (!isValidIsoDate(cleanEnd)) {
        setFormError("Please enter a valid end date.");
        return;
      }
      if (cleanEnd < evtDate) {
        setFormError("End date must be on or after the start date.");
        return;
      }
    }

    const meta = YEAR_EVENT_CATEGORY_META[evtCategory];
    const existing = editingId ? yearEvents.find((ev) => ev.id === editingId) : undefined;
    onSaveEvent({
      id: editingId || generateId(),
      date: evtDate,
      endDate: cleanEnd && cleanEnd > evtDate ? cleanEnd : undefined,
      title,
      category: evtCategory,
      color: meta.color,
      time: evtTime.trim() || undefined,
      notes: evtNotes.trim() || undefined,
      repeatsYearly: evtRepeatsYearly || undefined,
      createdAt: existing?.createdAt || Date.now(),
    });

    const parsedYear = parseInt(evtDate.slice(0, 4), 10);
    const parsedMonth = parseInt(evtDate.slice(5, 7), 10) - 1;
    if (Number.isFinite(parsedYear)) {
      if (parsedYear !== viewYear) {
        setViewYear(parsedYear);
        setYearSwitchNotice(`Switched view to ${parsedYear} to show "${title}".`);
      }
      if (zoomMonth !== null && parsedMonth >= 0 && parsedMonth <= 11) {
        setZoomMonth(parsedMonth);
      }
    }
    setSelectedDate(evtDate);
    setShowForm(false);
    setEditingId(null);
    setEvtTitle("");
    setEvtEndDate("");
    setEvtTime("");
    setEvtNotes("");
    setEvtRepeatsYearly(false);
    setFormError(null);
  };

  const handleJumpToDate = (iso: string, keepZoomOrEnter = false) => {
    const yr = parseInt(iso.slice(0, 4), 10);
    const mo = parseInt(iso.slice(5, 7), 10) - 1;
    if (Number.isFinite(yr)) setViewYear(yr);
    if ((zoomMonth !== null || keepZoomOrEnter) && mo >= 0 && mo <= 11) {
      setZoomMonth(mo);
    }
    setSelectedDate(iso);
  };

  const stepZoomMonth = (delta: number) => {
    if (zoomMonth === null) return;
    let nextM = zoomMonth + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewYear(nextY);
    setZoomMonth(nextM);
  };

  const hasSelectedDatedItems =
    selectedDayOccurrences.length > 0 ||
    selectedExams.length > 0 ||
    selectedStudy.length > 0 ||
    selectedReminders.length > 0;

  return (
    <div className="space-y-5 animate-panel-enter">
      {/* Live Upcoming Countdowns Strip */}
      <section
        aria-label="Coming Up Next"
        className="cp-glass-card cp-glass-hover rounded-xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Coming Up Next
            </h2>
          </div>
          <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
            Live countdown · {todayIso}
          </span>
        </div>

        {upcomingItems.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 py-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No upcoming events, exams, or deadlines yet. Add a date or ask the AI Coach to populate your year.
            </p>
            <button
              type="button"
              onClick={() => openNewEventForm(todayIso)}
              className="text-xs font-semibold hover:underline"
              style={{ color: textAccentColor }}
            >
              + Add first event
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {upcomingItems.map((item) => {
              const isUrgent = item.daysUntil <= 1 || item.isOngoing;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleJumpToDate(item.targetDate)}
                  className="group text-left p-3 rounded-lg bg-slate-50/80 dark:bg-[#090d16]/75 border border-slate-200 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/25 transition-all flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-500 dark:text-slate-400">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.kindLabel}</span>
                      {item.repeatsYearly && (
                        <Repeat
                          className="w-3 h-3 shrink-0 text-slate-400 dark:text-slate-500"
                          aria-label="Repeats yearly"
                        />
                      )}
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] font-semibold shrink-0 ${
                        isUrgent
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {item.countdownLabel}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:underline">
                      {item.title}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {item.endDate
                        ? formatEventSpanLabel(item.targetDate, item.endDate)
                        : formatCompactDayLabel(item.targetDate)}
                      {item.time ? ` · ${formatTime24To12(item.time)}` : ""}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Auto-Switch Year Notice */}
      {yearSwitchNotice && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] flex items-center justify-between gap-3 text-xs text-slate-800 dark:text-slate-200 animate-panel-enter"
        >
          <span>{yearSwitchNotice}</span>
          <button
            type="button"
            onClick={() => setYearSwitchNotice(null)}
            aria-label="Dismiss notice"
            className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Year Control Bar */}
      <section
        aria-label="Year Calendar Controls"
        className="cp-glass-card cp-glass-hover rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {zoomMonth === null ? (
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090d16]/80 border border-slate-200 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y - 1)}
                  aria-label="Previous year"
                  className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white select-none">
                  {viewYear}
                </span>
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y + 1)}
                  aria-label="Next year"
                  className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoomMonth(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16]/75 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
                >
                  <Grid3X3 className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                  <span>All 12 Months</span>
                </button>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090d16]/80 border border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => stepZoomMonth(-1)}
                    aria-label="Previous month"
                    className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 text-sm sm:text-base font-bold text-slate-900 dark:text-white select-none whitespace-nowrap">
                    {MONTH_NAMES[zoomMonth]}{" "}
                    <span className="font-mono-tabular">{viewYear}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => stepZoomMonth(1)}
                    aria-label="Next month"
                    className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleJumpToDate(todayIso)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16]/75 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap shrink-0"
            >
              Today
            </button>

            <div className="hidden md:flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
              <span>{yearStats.eventsCount} events</span>
              {yearStats.recurringCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{yearStats.recurringCount} yearly</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{yearStats.examsCount} exams</span>
              <span aria-hidden="true">·</span>
              <span>{yearStats.studyCount} study</span>
              <span aria-hidden="true">·</span>
              <span>{yearStats.activeCount} active days</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenExport && (
              <button
                type="button"
                onClick={onOpenExport}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16]/75 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>Export .ics</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openNewEventForm(selectedDate)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Event</span>
            </button>
          </div>
        </div>

        {/* Search + Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events, holidays, exams, or YYYY-MM-DD..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16]/75 border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090d16]/80 border border-slate-200 dark:border-white/[0.08]">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Inline Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
            <span>Exam</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-400" aria-hidden="true" />
            <span>Personal / Reminder</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-violet-500" aria-hidden="true" />
            <span>Academic / Study</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            <span>Travel &amp; Holiday</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Fitness / Streak Day</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-1.5 rounded-full bg-amber-500/60" aria-hidden="true" />
            <span>Multi-day span</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Repeat className="w-3 h-3" aria-hidden="true" />
            <span>Yearly repeat</span>
          </span>
        </div>

        {/* Search Results Strip */}
        {searchQuery.trim() && (
          <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {searchResults.length > 0
                ? `Matching dates (${searchResults.length})`
                : `No dates match "${searchQuery.trim()}".`}
            </p>
            {searchResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => handleJumpToDate(res.date)}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-xs bg-slate-50 dark:bg-[#090d16]/75 border border-slate-200 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/25 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: res.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-slate-900 dark:text-slate-100 font-medium">
                        {res.label}
                      </span>
                      {res.repeatsYearly && (
                        <Repeat
                          className="w-3 h-3 text-slate-400 shrink-0"
                          aria-label="Repeats yearly"
                        />
                      )}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {res.endDate ? `${res.date} → ${res.endDate.slice(5)}` : res.date}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Selected Day Agenda & Quick Add / Edit Form */}
      <section
        aria-label="Selected Day Details"
        className="cp-glass-card cp-glass-hover rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Selected Day</span>
              {selectedDate === todayIso && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold" style={{ color: textAccentColor }}>
                    Today
                  </span>
                </>
              )}
              {selectedIsActiveDay && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <Flame className="w-3 h-3" />
                    <span>Streak day</span>
                  </span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
              {formatReadableDate(selectedDate)}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onJumpToScheduleDay(selectedDayOfWeek)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16]/75 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
            >
              <CalendarDays className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
              <span>Open {selectedDayOfWeek} Schedule</span>
            </button>
            <button
              type="button"
              onClick={() => openNewEventForm(selectedDate)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Add on this day</span>
            </button>
          </div>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmitEvent}
            className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16]/75 border border-slate-200 dark:border-white/[0.1] space-y-3 animate-panel-enter"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Event title
                </label>
                <input
                  type="text"
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  placeholder="e.g. Winter Break, Mom's Birthday, Science Fair"
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/30"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Start date
                </label>
                <input
                  type="date"
                  value={evtDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setEvtDate(nextStart);
                    if (evtEndDate && evtEndDate < nextStart) {
                      setEvtEndDate(nextStart);
                    }
                  }}
                  aria-label="Event start date"
                  required
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  End date (optional)
                </label>
                <input
                  type="date"
                  value={evtEndDate}
                  min={evtDate || undefined}
                  onChange={(e) => setEvtEndDate(e.target.value)}
                  aria-label="Optional event end date"
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Category
                </label>
                <select
                  value={evtCategory}
                  onChange={(e) => setEvtCategory(e.target.value as YearEventCategory)}
                  aria-label="Event category"
                  className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                >
                  {CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {YEAR_EVENT_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Start time (optional)
                </label>
                <input
                  type="time"
                  value={evtTime}
                  onChange={(e) => setEvtTime(e.target.value)}
                  aria-label="Optional event time"
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Notes or location (optional)
                </label>
                <input
                  type="text"
                  value={evtNotes}
                  onChange={(e) => setEvtNotes(e.target.value)}
                  placeholder="Optional note or location..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="sm:col-span-4 flex items-center justify-between gap-2 pb-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={evtRepeatsYearly}
                    onChange={(e) => setEvtRepeatsYearly(e.target.checked)}
                    className="rounded border-slate-300 dark:border-white/20"
                  />
                  <Repeat className="w-3.5 h-3.5 text-slate-400" />
                  <span>Repeat every year</span>
                </label>
              </div>
            </div>

            {formError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{formError}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                  setFormError(null);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105"
                style={{ backgroundColor: accentColor }}
              >
                {editingId ? "Update Event" : "Save Event"}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
          {/* Dated Items (Events, Exams, Study Steps, Reminders) */}
          <div className="lg:col-span-7 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Dated Events &amp; Deadlines
            </h3>
            {!hasSelectedDatedItems ? (
              <div className="py-5 px-4 rounded-lg bg-slate-50/70 dark:bg-[#090d16]/50 border border-dashed border-slate-300 dark:border-white/[0.1] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nothing scheduled directly on this date yet.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openNewEventForm(selectedDate)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25 transition-colors"
                  >
                    + Add Event
                  </button>
                  {nextUpcomingExam && nextUpcomingExam.date !== selectedDate && (
                    <button
                      type="button"
                      onClick={() => handleJumpToDate(nextUpcomingExam.date)}
                      className="text-xs font-medium hover:underline"
                      style={{ color: textAccentColor }}
                    >
                      Jump to next exam ({nextUpcomingExam.date})
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                {selectedDayOccurrences.map((occ) => {
                  const ev = occ.event;
                  return (
                    <li
                      key={occ.occurrenceKey}
                      onMouseEnter={() => setHoveredEventId(ev.id)}
                      onMouseLeave={() => setHoveredEventId(null)}
                      className="py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex items-start gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm mt-1 shrink-0"
                          style={{ backgroundColor: ev.color }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-medium text-slate-900 dark:text-white break-words">
                              {ev.title}
                            </p>
                            {ev.repeatsYearly && (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400"
                                title="Repeats every year"
                              >
                                <Repeat className="w-3 h-3" />
                                <span>Yearly</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                            <span className="font-sans">
                              {YEAR_EVENT_CATEGORY_META[ev.category].label}
                            </span>
                            {occ.isMultiDay && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{formatEventSpanLabel(occ.startIso, occ.endIso)}</span>
                              </>
                            )}
                            {ev.time && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{formatTime24To12(ev.time)}</span>
                              </>
                            )}
                            {ev.notes && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-sans">{ev.notes}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEventForm(ev)}
                          aria-label={`Edit ${ev.title}`}
                          className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(ev.id)}
                          aria-label={`Delete ${ev.title}`}
                          className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}

                {selectedExams.map((ex) => (
                  <li key={ex.id} className="py-2.5 flex items-start gap-2.5">
                    <GraduationCap className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {ex.subject} — {ex.examTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                        <span className="font-sans text-rose-600 dark:text-rose-400 font-medium">
                          Exam
                        </span>
                        {ex.time && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{formatTime24To12(ex.time)}</span>
                          </>
                        )}
                        {ex.location && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-sans">{ex.location}</span>
                          </>
                        )}
                      </p>
                    </div>
                  </li>
                ))}

                {selectedStudy.map((sp) => (
                  <li key={sp.id} className="py-2.5 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleStudyItem(sp.id)}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                    >
                      <BookOpen className="w-4 h-4 text-violet-500 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            sp.done
                              ? "line-through text-slate-400 dark:text-slate-500"
                              : "text-slate-900 dark:text-white"
                          }`}
                        >
                          {sp.subject}: {sp.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Study step · {sp.priority} priority · {sp.done ? "Done" : "Open"}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}

                {selectedReminders.map((rem) => (
                  <li key={rem.id} className="py-2.5 flex items-start gap-2.5">
                    <BellRing className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          rem.triggered
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {rem.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                        <span>Reminder</span>
                        <span aria-hidden="true"> · </span>
                        <span>{formatTime24To12(rem.targetTime)}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Recurring Weekly Routine for Selected Weekday */}
          <div className="lg:col-span-5 space-y-2.5 lg:border-l lg:border-slate-200 dark:lg:border-white/[0.08] lg:pl-5">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Every {selectedDayOfWeek} (Weekly Classes &amp; Blocks)
            </h3>
            {selectedWeekdayClasses.length === 0 && selectedWeekdayBlocks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                No recurring classes or time blocks set for {selectedDayOfWeek}s.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {selectedWeekdayClasses.map((cls) => (
                  <li
                    key={cls.id}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-50/70 dark:bg-[#090d16]/60"
                  >
                    <span className="truncate text-slate-800 dark:text-slate-200 font-medium">
                      {cls.subject}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {formatTime24To12(cls.startTime)}
                    </span>
                  </li>
                ))}
                {selectedWeekdayBlocks.map((blk) => (
                  <li
                    key={blk.id}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-50/70 dark:bg-[#090d16]/60"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: blk.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-slate-800 dark:text-slate-200 font-medium">
                        {blk.title}
                      </span>
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {formatTime24To12(blk.startTime)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Main Calendar Area: 12-Month Overview OR Quick Month-Zoom View */}
      {zoomMonth === null ? (
        <div
          aria-label={`Full year calendar for ${viewYear}`}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {MONTH_NAMES.map((monthName, monthIdx) => {
            const firstDay = new Date(viewYear, monthIdx, 1);
            const daysInMonth = new Date(viewYear, monthIdx + 1, 0).getDate();
            const startOffset = (firstDay.getDay() + 6) % 7;

            const cells: Array<number | null> = Array.from({ length: startOffset }, () => null);
            for (let d = 1; d <= daysInMonth; d++) cells.push(d);

            const highlights = monthHighlights[monthIdx];
            const isCurrentMonth =
              viewYear === new Date(nowMs).getFullYear() &&
              monthIdx === new Date(nowMs).getMonth();

            return (
              <section
                key={monthName}
                aria-label={`${monthName} ${viewYear}`}
                className={`cp-glass-card cp-glass-hover rounded-xl p-4 flex flex-col ${
                  isCurrentMonth ? "ring-1 ring-slate-300 dark:ring-white/20" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setZoomMonth(monthIdx)}
                    title={`Zoom into ${monthName} ${viewYear}`}
                    className="group inline-flex items-center gap-1.5 text-left min-w-0"
                  >
                    <h3
                      className="text-sm font-semibold text-slate-900 dark:text-white group-hover:underline"
                      style={isCurrentMonth ? { color: textAccentColor } : undefined}
                    >
                      {monthName}
                    </h3>
                    <Maximize2 className="w-3 h-3 text-slate-400 opacity-60 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0" />
                  </button>
                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                    {highlights.length > 0 ? `${highlights.length} marked` : "Clear"}
                  </span>
                </div>

                <div className="grid grid-cols-7 text-center mb-1">
                  {WEEKDAY_LETTERS.map((letter, idx) => (
                    <span
                      key={`${monthName}-wd-${idx}`}
                      className={`text-[10px] font-medium ${
                        idx >= 5
                          ? "text-slate-400 dark:text-slate-500"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {letter}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-y-0.5 text-center">
                  {cells.map((dayNum, idx) => {
                    if (dayNum === null) {
                      return <span key={`${monthName}-empty-${idx}`} className="h-8" />;
                    }

                    const iso = buildIso(viewYear, monthIdx, dayNum);
                    const isToday = iso === todayIso;
                    const isSelected = iso === selectedDate;
                    const isWeekend = idx % 7 >= 5;

                    const dayOccs =
                      filter === "all" || filter === "events"
                        ? indexed.eventsByDate[iso] || []
                        : [];
                    const daySpans =
                      filter === "all" || filter === "events"
                        ? indexed.spanSegmentsByDate[iso] || []
                        : [];
                    const primarySpan = daySpans[0];

                    const dayExams =
                      filter === "all" || filter === "exams"
                        ? indexed.examsByDate[iso] || []
                        : [];
                    const dayStudy =
                      filter === "all" || filter === "study"
                        ? indexed.studyByDate[iso] || []
                        : [];
                    const dayRems =
                      filter === "all" || filter === "reminders"
                        ? indexed.remindersByDate[iso] || []
                        : [];
                    const dayActive =
                      (filter === "all" || filter === "active") && activeDateSet.has(iso);

                    const dotColors: string[] = [];
                    if (dayExams.length > 0) dotColors.push("#f43f5e");
                    if (dayOccs.length > 0) {
                      for (const occ of dayOccs) {
                        if (!dotColors.includes(occ.event.color) && dotColors.length < 3) {
                          dotColors.push(occ.event.color);
                        }
                      }
                    }
                    if (dayStudy.length > 0 && dotColors.length < 3) dotColors.push("#a855f7");
                    if (dayRems.length > 0 && dotColors.length < 3) dotColors.push("#38bdf8");
                    if (dayActive && dotColors.length < 3) dotColors.push("#22c55e");

                    const isSpanStart =
                      primarySpan &&
                      (iso === primarySpan.clippedStart || idx % 7 === 0 || dayNum === 1);
                    const isSpanEnd =
                      primarySpan &&
                      (iso === primarySpan.clippedEnd ||
                        idx % 7 === 6 ||
                        dayNum === daysInMonth);
                    const isSpanHovered = Boolean(
                      primarySpan && hoveredEventId === primarySpan.event.id
                    );
                    const hasRepeat = dayOccs.some((o) => o.event.repeatsYearly);

                    const tooltipParts: string[] = [iso];
                    dayExams.forEach((ex) => tooltipParts.push(`Exam: ${ex.subject}`));
                    dayOccs.forEach((occ) =>
                      tooltipParts.push(
                        `${occ.event.title}${occ.isMultiDay ? ` (${formatEventSpanLabel(occ.startIso, occ.endIso)})` : ""}${occ.event.repeatsYearly ? " [Yearly]" : ""}`
                      )
                    );
                    dayStudy.forEach((sp) => tooltipParts.push(`Study: ${sp.title}`));
                    dayRems.forEach((rm) => tooltipParts.push(`Reminder: ${rm.label}`));
                    if (dayActive) tooltipParts.push("Active streak day");

                    const spanBgAlpha = isSpanHovered ? 0.38 : 0.2;

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setSelectedDate(iso)}
                        onDoubleClick={() => {
                          setSelectedDate(iso);
                          openNewEventForm(iso);
                        }}
                        onMouseEnter={() => {
                          if (primarySpan) setHoveredEventId(primarySpan.event.id);
                        }}
                        onMouseLeave={() => {
                          if (primarySpan) setHoveredEventId(null);
                        }}
                        title={tooltipParts.join(" · ")}
                        aria-label={tooltipParts.join(", ")}
                        aria-pressed={isSelected}
                        className={`h-8 flex flex-col items-center justify-center transition-all duration-150 relative focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                          primarySpan
                            ? `${isSpanStart ? "rounded-l-md" : "rounded-l-none"} ${
                                isSpanEnd ? "rounded-r-md" : "rounded-r-none"
                              }`
                            : "rounded-md"
                        } ${
                          isSelected
                            ? "text-slate-950 font-bold"
                            : isToday
                              ? "font-bold text-slate-900 dark:text-white bg-slate-200/80 dark:bg-white/[0.12]"
                              : dayActive && filter === "active"
                                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold"
                                : isWeekend
                                  ? "text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white"
                                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                        }`}
                        style={{
                          backgroundColor: isSelected
                            ? accentColor
                            : primarySpan
                              ? hexToRgba(primarySpan.event.color, spanBgAlpha)
                              : undefined,
                          boxShadow:
                            !isSelected && isToday
                              ? `inset 0 0 0 1.5px ${accentColor}`
                              : undefined,
                        }}
                      >
                        <span className="font-mono-tabular text-[11px] leading-none flex items-center gap-0.5">
                          {dayNum}
                        </span>
                        {dotColors.length > 0 && (
                          <span className="flex items-center gap-0.5 mt-0.5 h-1">
                            {dotColors.map((col, i) => (
                              <span
                                key={`${iso}-dot-${i}`}
                                className="w-1 h-1 rounded-full"
                                style={{
                                  backgroundColor: isSelected ? "#090d16" : col,
                                }}
                                aria-hidden="true"
                              />
                            ))}
                          </span>
                        )}
                        {hasRepeat && !isSelected && (
                          <span
                            className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-amber-400/90"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Event Highlights Strip inside every month card */}
                <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.06] min-h-[58px] flex flex-col justify-between gap-1">
                  {highlights.length === 0 ? (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      No events scheduled
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {highlights.slice(0, 3).map((hl) => (
                        <li key={hl.key}>
                          <button
                            type="button"
                            onClick={() => handleJumpToDate(hl.targetDate)}
                            onMouseEnter={() => {
                              if (hl.eventId) setHoveredEventId(hl.eventId);
                            }}
                            onMouseLeave={() => {
                              if (hl.eventId) setHoveredEventId(null);
                            }}
                            className={`w-full flex items-center gap-1.5 text-left text-[11px] rounded px-1 py-0.5 -mx-1 transition-colors ${
                              hl.eventId && hoveredEventId === hl.eventId
                                ? "bg-slate-200/70 dark:bg-white/[0.08]"
                                : "hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                            }`}
                          >
                            <span
                              className={`shrink-0 ${
                                hl.isSpan ? "w-2.5 h-1.5 rounded-xs" : "w-1.5 h-1.5 rounded-full"
                              }`}
                              style={{ backgroundColor: hl.color }}
                              aria-hidden="true"
                            />
                            <span className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                              {hl.dateLabel}
                            </span>
                            <span className="truncate text-slate-800 dark:text-slate-200 font-medium">
                              {hl.title}
                            </span>
                            {hl.repeatsYearly && (
                              <Repeat className="w-2.5 h-2.5 text-slate-400 shrink-0 ml-auto" />
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {highlights.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setZoomMonth(monthIdx)}
                      className="text-[11px] font-medium text-left hover:underline pt-0.5"
                      style={{ color: textAccentColor }}
                    >
                      +{highlights.length - 3} more — Zoom {monthName}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Quick Month-Zoom View */
        (() => {
          const monthIdx = zoomMonth;
          const monthName = MONTH_NAMES[monthIdx];
          const firstDay = new Date(viewYear, monthIdx, 1);
          const daysInMonth = new Date(viewYear, monthIdx + 1, 0).getDate();
          const startOffset = (firstDay.getDay() + 6) % 7;
          const cells: Array<number | null> = Array.from({ length: startOffset }, () => null);
          for (let d = 1; d <= daysInMonth; d++) cells.push(d);
          while (cells.length % 7 !== 0) cells.push(null);

          return (
            <section
              aria-label={`Zoomed calendar for ${monthName} ${viewYear}`}
              className="cp-glass-card rounded-xl p-4 sm:p-5 space-y-3 animate-panel-enter"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {monthName} <span className="font-mono-tabular">{viewYear}</span>
                  </h2>
                  <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    · {monthHighlights[monthIdx].length} marked
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Click any day to inspect, or double-click / click + to add an event
                </p>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[680px]">
                  <div className="grid grid-cols-7 gap-1 mb-1">
                    {WEEKDAY_SHORT.map((wd, i) => (
                      <div
                        key={wd}
                        className={`text-center text-[11px] font-semibold py-1 ${
                          i >= 5
                            ? "text-slate-400 dark:text-slate-500"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {wd}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {cells.map((dayNum, idx) => {
                      if (dayNum === null) {
                        return (
                          <div
                            key={`zoom-empty-${idx}`}
                            className="min-h-[104px] rounded-lg bg-slate-100/40 dark:bg-white/[0.015]"
                          />
                        );
                      }

                      const iso = buildIso(viewYear, monthIdx, dayNum);
                      const isToday = iso === todayIso;
                      const isSelected = iso === selectedDate;
                      const colIdx = idx % 7;

                      const dayOccs =
                        filter === "all" || filter === "events"
                          ? indexed.eventsByDate[iso] || []
                          : [];
                      const dayExams =
                        filter === "all" || filter === "exams"
                          ? indexed.examsByDate[iso] || []
                          : [];
                      const dayStudy =
                        filter === "all" || filter === "study"
                          ? indexed.studyByDate[iso] || []
                          : [];
                      const dayRems =
                        filter === "all" || filter === "reminders"
                          ? indexed.remindersByDate[iso] || []
                          : [];
                      const dayActive =
                        (filter === "all" || filter === "active") && activeDateSet.has(iso);

                      const combinedItems: Array<{
                        key: string;
                        label: string;
                        color: string;
                        isSpan?: boolean;
                        spanStart?: boolean;
                        spanEnd?: boolean;
                        repeatsYearly?: boolean;
                        eventId?: string;
                      }> = [];

                      for (const occ of dayOccs) {
                        const spanStart =
                          iso === occ.clippedStart || colIdx === 0 || dayNum === 1;
                        const spanEnd =
                          iso === occ.clippedEnd || colIdx === 6 || dayNum === daysInMonth;
                        combinedItems.push({
                          key: occ.occurrenceKey,
                          label: occ.event.title,
                          color: occ.event.color,
                          isSpan: occ.isMultiDay,
                          spanStart,
                          spanEnd,
                          repeatsYearly: occ.event.repeatsYearly,
                          eventId: occ.event.id,
                        });
                      }
                      for (const ex of dayExams) {
                        combinedItems.push({
                          key: `ex-${ex.id}`,
                          label: `${ex.subject} Exam`,
                          color: "#f43f5e",
                        });
                      }
                      for (const sp of dayStudy) {
                        combinedItems.push({
                          key: `sp-${sp.id}`,
                          label: sp.title,
                          color: "#a855f7",
                        });
                      }
                      for (const rm of dayRems) {
                        combinedItems.push({
                          key: `rm-${rm.id}`,
                          label: rm.label,
                          color: "#38bdf8",
                        });
                      }

                      return (
                        <div
                          key={iso}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedDate(iso)}
                          onDoubleClick={() => {
                            setSelectedDate(iso);
                            openNewEventForm(iso);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedDate(iso);
                            }
                          }}
                          className={`group min-h-[104px] rounded-lg p-1.5 flex flex-col gap-1 border transition-colors cursor-pointer ${
                            isSelected
                              ? "border-slate-500 dark:border-white/40 bg-slate-100/90 dark:bg-white/[0.08]"
                              : isToday
                                ? "border-slate-300 dark:border-white/25 bg-slate-50/90 dark:bg-white/[0.05]"
                                : "border-slate-200/80 dark:border-white/[0.06] bg-white/60 dark:bg-[#090d16]/55 hover:border-slate-300 dark:hover:border-white/15"
                          }`}
                          style={
                            isToday && !isSelected
                              ? { boxShadow: `inset 0 0 0 1px ${accentColor}` }
                              : undefined
                          }
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                                isSelected
                                  ? "text-slate-950"
                                  : isToday
                                    ? "text-slate-900 dark:text-white"
                                    : colIdx >= 5
                                      ? "text-slate-400 dark:text-slate-500"
                                      : "text-slate-700 dark:text-slate-300"
                              }`}
                              style={
                                isSelected ? { backgroundColor: accentColor } : undefined
                              }
                            >
                              {dayNum}
                            </span>
                            <div className="flex items-center gap-1">
                              {dayActive && (
                                <Flame
                                  className="w-3 h-3 text-emerald-500"
                                  aria-label="Active streak day"
                                />
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedDate(iso);
                                  openNewEventForm(iso);
                                }}
                                aria-label={`Add event on ${iso}`}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white transition-opacity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-0.5 flex-1">
                            {combinedItems.slice(0, 3).map((item) => {
                              const hovered = Boolean(
                                item.eventId && hoveredEventId === item.eventId
                              );
                              return (
                                <div
                                  key={item.key}
                                  onMouseEnter={() => {
                                    if (item.eventId) setHoveredEventId(item.eventId);
                                  }}
                                  onMouseLeave={() => {
                                    if (item.eventId) setHoveredEventId(null);
                                  }}
                                  title={item.label}
                                  className={`px-1.5 py-0.5 text-[10px] font-medium truncate flex items-center gap-1 transition-all ${
                                    item.isSpan
                                      ? `${item.spanStart ? "rounded-l" : "-ml-1.5 pl-2 rounded-l-none"} ${
                                          item.spanEnd ? "rounded-r" : "-mr-1.5 pr-2 rounded-r-none"
                                        }`
                                      : "rounded"
                                  } text-slate-900 dark:text-slate-100`}
                                  style={{
                                    backgroundColor: hexToRgba(
                                      item.color,
                                      hovered ? 0.42 : item.isSpan ? 0.28 : 0.18
                                    ),
                                  }}
                                >
                                  {!item.isSpan && (
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: item.color }}
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="truncate">
                                    {item.isSpan && !item.spanStart ? "\u00A0" : item.label}
                                  </span>
                                  {item.repeatsYearly && (!item.isSpan || item.spanStart) && (
                                    <Repeat className="w-2.5 h-2.5 shrink-0 opacity-75 ml-auto" />
                                  )}
                                </div>
                              );
                            })}
                            {combinedItems.length > 3 && (
                              <span className="block text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 px-1">
                                +{combinedItems.length - 3} more
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          );
        })()
      )}
    </div>
  );
};
