import {
  BookOpen,
  CalendarClock,
  Check,
  Copy,
  Flame,
  GraduationCap,
  ImagePlus,
  Layers,
  ListChecks,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  Users,
  BarChart3,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import {
  AIPersona,
  DayOfWeek,
  ExamItem,
  FlashcardDeck,
  FocusAnalyticsState,
  NavSection,
  ScheduleBlock,
  StudyPlanItem,
  TaskItem,
} from "../types";
import { extractClipboardImageFiles } from "../utils/photoStorage";
import { WorkerHubState } from "../utils/roleHubStorage";
import {
  getRoleDefinition,
  getRoleVersionPreset,
  RoleProfileState,
} from "../utils/roleProfiles";
import { generateId, getTodayIso } from "../utils/time";

function formatSecondsMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

interface RolePowerWorkspaceProps {
  roleProfile: RoleProfileState;
  accentColor: string;
  textAccentColor: string;
  tasks: TaskItem[];
  exams: ExamItem[];
  studyPlan: StudyPlanItem[];
  flashcardDecks: FlashcardDeck[];
  cardsDue: number;
  scheduleBlocks: ScheduleBlock[];
  analytics: FocusAnalyticsState;
  focusSecondsLeft: number;
  focusDurationMinutes: number;
  focusRunning: boolean;
  todayDay: DayOfWeek;
  workerHub: WorkerHubState;
  onUpdateWorkerHub: (updater: (prev: WorkerHubState) => WorkerHubState) => void;
  onToggleTask: (id: string) => void;
  onAddQuickTask: (title: string, priority: "High" | "Normal", tag: string) => void;
  onToggleFocus: () => void;
  onStartQuickFocus: (minutes: number) => void;
  onNavigate: (section: NavSection) => void;
  onAskAI: (prompt: string, persona: AIPersona) => void;
  onImportTimetableFiles?: (files: File[]) => void;
  onSwitchRoleSetup: () => void;
}

function getLast7DaysIso(): Array<{ iso: string; label: string }> {
  const out: Array<{ iso: string; label: string }> = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const label = d.toLocaleDateString([], { weekday: "narrow" });
    out.push({ iso, label });
  }
  return out;
}

function getDaysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 999;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export const RolePowerWorkspace: React.FC<RolePowerWorkspaceProps> = ({
  roleProfile,
  accentColor,
  textAccentColor,
  tasks,
  exams,
  studyPlan,
  flashcardDecks,
  cardsDue,
  scheduleBlocks,
  analytics,
  focusSecondsLeft,
  focusDurationMinutes,
  focusRunning,
  todayDay,
  workerHub,
  onUpdateWorkerHub,
  onToggleTask,
  onAddQuickTask,
  onToggleFocus,
  onStartQuickFocus,
  onNavigate,
  onAskAI,
  onImportTimetableFiles,
  onSwitchRoleSetup,
}) => {
  const roleDef = getRoleDefinition(roleProfile.role);
  const versionDef = getRoleVersionPreset(roleProfile.role, roleProfile.version);

  // Student timetable upload/paste state
  const timetableInputRef = useRef<HTMLInputElement>(null);
  const [timetableDragOver, setTimetableDragOver] = useState(false);
  const [timetableNotice, setTimetableNotice] = useState<string | null>(null);

  // Worker states
  const [newActionText, setNewActionText] = useState("");
  const [newActionOwner, setNewActionOwner] = useState("");
  const [newSopItemText, setNewSopItemText] = useState("");

  /* ---------------- STUDENT METRICS ---------------- */
  const studentMetrics = useMemo(() => {
    const totalStudy = studyPlan.length;
    const doneStudy = studyPlan.filter((s) => s.done).length;
    const totalCards = flashcardDecks.reduce((acc, d) => acc + d.cards.length, 0);
    const masteredCards = Math.max(0, totalCards - cardsDue);

    const studyPct = totalStudy > 0 ? Math.round((doneStudy / totalStudy) * 100) : 0;
    const cardPct = totalCards > 0 ? Math.round((masteredCards / totalCards) * 100) : 0;

    let readiness = 0;
    if (totalStudy > 0 && totalCards > 0) {
      readiness = Math.round(studyPct * 0.6 + cardPct * 0.4);
    } else if (totalStudy > 0) {
      readiness = studyPct;
    } else if (totalCards > 0) {
      readiness = cardPct;
    } else {
      const schoolTasks = tasks.filter((t) => t.mode === "school");
      const schoolDone = schoolTasks.filter((t) => t.done).length;
      readiness = schoolTasks.length > 0 ? Math.round((schoolDone / schoolTasks.length) * 100) : 0;
    }

    const upcomingExams = [...exams]
      .filter((e) => getDaysUntil(e.date) >= 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const homeworkPriority = tasks
      .filter((t) => !t.done && (t.mode === "school" || t.priority === "High"))
      .slice(0, 5);

    return {
      readiness,
      totalStudy,
      doneStudy,
      totalCards,
      masteredCards,
      nextExam: upcomingExams[0] || null,
      upcomingCount: upcomingExams.length,
      homeworkPriority,
    };
  }, [studyPlan, flashcardDecks, cardsDue, exams, tasks]);

  /* ---------------- WORKER DATA ---------------- */
  const todayBlocks = useMemo(
    () =>
      [...scheduleBlocks]
        .filter((b) => b.day === todayDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [scheduleBlocks, todayDay]
  );

  const activeSop =
    workerHub.sopChecklists.find((s) => s.id === workerHub.activeSopId) ||
    workerHub.sopChecklists[0];

  const weeklyOutput = useMemo(() => {
    const days = getLast7DaysIso();
    const byDateMins = new Map<string, number>();
    const byDateTasks = new Map<string, number>();
    analytics.focusSessions.forEach((s) => {
      byDateMins.set(s.dateIso, (byDateMins.get(s.dateIso) || 0) + s.minutes);
    });
    analytics.taskCompletions.forEach((t) => {
      byDateTasks.set(t.dateIso, (byDateTasks.get(t.dateIso) || 0) + 1);
    });
    const series = days.map((d) => ({
      ...d,
      mins: byDateMins.get(d.iso) || 0,
      tasks: byDateTasks.get(d.iso) || 0,
    }));
    const totalMins = series.reduce((sum, d) => sum + d.mins, 0);
    const totalTasks = series.reduce((sum, d) => sum + d.tasks, 0);
    const maxMins = Math.max(30, ...series.map((d) => d.mins));
    return { series, totalMins, totalTasks, maxMins };
  }, [analytics]);

  /* ---------------- HANDLERS ---------------- */
  const handleTimetableFiles = (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (imgs.length === 0) return;
    if (onImportTimetableFiles) {
      onImportTimetableFiles(imgs);
      setTimetableNotice(`Loaded ${imgs[0].name} — opening Timetable Import.`);
    } else {
      onNavigate("school");
    }
    window.setTimeout(() => setTimetableNotice(null), 3500);
  };

  const handleUpdateTopThree = (idx: number, patch: { text?: string; done?: boolean }) => {
    onUpdateWorkerHub((prev) => ({
      ...prev,
      topThreeDate: getTodayIso(),
      topThree: prev.topThree.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const handleAddMeetingAction = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newActionText.trim();
    if (!clean) return;
    onUpdateWorkerHub((prev) => ({
      ...prev,
      meetingActions: [
        {
          id: generateId(),
          text: clean,
          owner: newActionOwner.trim() || "Me",
          done: false,
          createdAt: Date.now(),
        },
        ...prev.meetingActions,
      ].slice(0, 30),
    }));
    setNewActionText("");
    setNewActionOwner("");
  };

  const handleAddSopItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSopItemText.trim();
    if (!clean || !activeSop) return;
    onUpdateWorkerHub((prev) => ({
      ...prev,
      sopChecklists: prev.sopChecklists.map((s) =>
        s.id === activeSop.id
          ? { ...s, items: [...s.items, { id: generateId(), text: clean, done: false }] }
          : s
      ),
    }));
    setNewSopItemText("");
  };

  const handleResetSop = () => {
    if (!activeSop) return;
    onUpdateWorkerHub((prev) => ({
      ...prev,
      sopChecklists: prev.sopChecklists.map((s) =>
        s.id === activeSop.id
          ? { ...s, items: s.items.map((item) => ({ ...item, done: false })) }
          : s
      ),
    }));
  };

  /* ---------------- SECTION HEADER ---------------- */
  const headerBar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-baseline gap-2.5 min-w-0">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
          {roleDef.workspaceTitle}
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
          {roleDef.label} · {versionDef.label}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs">
        <button
          type="button"
          onClick={() =>
            onAskAI(
              roleProfile.role === "student"
                ? "Help me build my study plan for my next exam and test me with a quick check question."
                : "Run Fix My Day — prioritize my open tasks and propose realistic time blocks in my open slots today.",
              roleDef.aiPersona
            )
          }
          className="inline-flex items-center gap-1.5 font-medium transition-opacity hover:opacity-80"
          style={{ color: textAccentColor }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Open {roleDef.aiLabel}</span>
        </button>
        <span className="text-slate-300 dark:text-white/15" aria-hidden="true">
          |
        </span>
        <button
          type="button"
          onClick={onSwitchRoleSetup}
          className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          Switch role
        </button>
      </div>
    </div>
  );

  /* ================= STUDENT WORKSPACE ================= */
  if (roleProfile.role === "student") {
    return (
      <section aria-label="Student Power Workspace" className="space-y-4">
        {headerBar}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          {/* 1. Exam Readiness % */}
          <div className="cp-glass-card rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Exam Readiness</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-1">
                  {studentMetrics.readiness}%
                </p>
              </div>
              <GraduationCap className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <div className="space-y-2">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, studentMetrics.readiness)}%`,
                    backgroundColor: accentColor,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {studentMetrics.nextExam
                  ? `Next: ${studentMetrics.nextExam.subject} in ${getDaysUntil(studentMetrics.nextExam.date)}d`
                  : `${studentMetrics.doneStudy}/${studentMetrics.totalStudy} study items done`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("school")}
              className="text-left text-xs font-medium hover:underline"
              style={{ color: textAccentColor }}
            >
              Open School &amp; Exams →
            </button>
          </div>

          {/* 2. Flashcards Due */}
          <div className="cp-glass-card rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Flashcards Due</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-1">
                  {cardsDue}
                </p>
              </div>
              <Layers className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {studentMetrics.totalCards > 0
                ? `${studentMetrics.masteredCards}/${studentMetrics.totalCards} reviewed across ${flashcardDecks.length} deck(s)`
                : "Create decks or let AI Tutor / Teacher convert notes into flashcards."}
            </p>

            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigate("school")}
                className="font-medium hover:underline"
                style={{ color: textAccentColor }}
              >
                Study decks →
              </button>
              <button
                type="button"
                onClick={() =>
                  onAskAI(
                    "Turn my upcoming exam topics and notes into 5 flashcards and add them to my deck.",
                    "teacher"
                  )
                }
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                AI generate
              </button>
            </div>
          </div>

          {/* 3. Focus Sprint Quick Control */}
          <div className="cp-glass-card rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Focus Sprint</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-1">
                  {formatSecondsMMSS(focusSecondsLeft)}
                </p>
              </div>
              <Timer className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleFocus}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90"
                style={{ backgroundColor: accentColor }}
              >
                {focusRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{focusRunning ? "Pause" : "Start"}</span>
              </button>
              <button
                type="button"
                onClick={() => onStartQuickFocus(versionDef.defaultFocusMinutes)}
                className="py-2 px-3 rounded-lg text-xs border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] font-mono-tabular"
              >
                {focusDurationMinutes}m
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("focus")}
              className="text-left text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Open full timer →
            </button>
          </div>

          {/* 4. Class Timetable Photo Import (Ctrl+V) */}
          <div
            tabIndex={0}
            onPaste={(e) => {
              const files = extractClipboardImageFiles(e.clipboardData);
              if (files.length > 0) {
                e.preventDefault();
                handleTimetableFiles(files);
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setTimetableDragOver(true);
            }}
            onDragLeave={() => setTimetableDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setTimetableDragOver(false);
              handleTimetableFiles(Array.from(e.dataTransfer?.files || []));
            }}
            className={`cp-glass-card rounded-xl p-5 flex flex-col justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-sky-400 transition-colors ${
              timetableDragOver ? "ring-2 ring-sky-400" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Timetable Import</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  Paste screenshot (Ctrl+V)
                </p>
              </div>
              <ImagePlus className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {timetableNotice ||
                "Click here & press Ctrl+V, or drop a photo of your class timetable to auto-extract periods."}
            </p>

            <input
              ref={timetableInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length > 0) handleTimetableFiles(files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => timetableInputRef.current?.click()}
              className="text-left text-xs font-medium hover:underline"
              style={{ color: textAccentColor }}
            >
              Upload timetable photo →
            </button>
          </div>
        </div>

        {/* Homework Priority + AI Teacher Quick Prompts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 cp-glass-card rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Homework Priority
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("checklist")}
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                All tasks →
              </button>
            </div>
            {studentMetrics.homeworkPriority.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                No urgent homework left. Add assignments in Today&apos;s Priorities above.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {studentMetrics.homeworkPriority.map((task) => (
                  <li key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex items-center gap-2.5 text-left min-w-0 group"
                    >
                      <span className="w-4 h-4 rounded border border-slate-300 dark:border-white/25 flex items-center justify-center shrink-0 group-hover:border-slate-500" />
                      <span className="text-xs text-slate-800 dark:text-slate-100 truncate">
                        {task.title}
                      </span>
                    </button>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                      {task.tag}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="lg:col-span-5 cp-glass-card rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>AI Tutor / Teacher Shortcuts</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                1-on-1 tutor grounded in your classes, exams &amp; due flashcards.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                {
                  label: "Step-by-Step LaTeX Solve",
                  prompt:
                    "Help me solve a homework problem step-by-step with clear LaTeX math formatting and a Check Your Understanding question.",
                },
                {
                  label: "5-Question Quiz",
                  prompt:
                    "Generate a 5-question multiple-choice quiz with explanations based on my next exam or study notes.",
                },
                {
                  label: "Explain Like I'm 12",
                  prompt:
                    "Pick my toughest upcoming exam topic and explain it like I'm 12 using a simple analogy.",
                },
                {
                  label: "Notes → Flashcards",
                  prompt:
                    "Turn my Brain Dump notes and exam topics into structured flashcards saved directly into my deck.",
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onAskAI(item.prompt, "teacher")}
                  className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.025] hover:border-slate-300 dark:hover:border-white/20 text-left text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ================= WORKER WORKSPACE ================= */
  return (
    <section aria-label="Worker Power Workspace" className="space-y-4">
      {headerBar}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* 1. Daily Top-3 Non-Negotiables */}
        <div className="lg:col-span-5 cp-glass-card rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Daily Top-3 Non-Negotiables
              </h3>
            </div>
            <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              {workerHub.topThree.filter((i) => i.done && i.text.trim()).length}/3 done
            </span>
          </div>

          <div className="space-y-2.5">
            {workerHub.topThree.map((item, idx) => (
              <div key={item.id} className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleUpdateTopThree(idx, { done: !item.done })}
                  aria-label={`Toggle priority ${idx + 1}`}
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    item.done
                      ? "border-transparent text-slate-950"
                      : "border-slate-300 dark:border-white/25"
                  }`}
                  style={item.done ? { backgroundColor: accentColor } : undefined}
                >
                  {item.done && <Check className="w-3 h-3" />}
                </button>
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => handleUpdateTopThree(idx, { text: e.target.value })}
                  placeholder={`#${idx + 1} non-negotiable outcome today`}
                  className={`flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white ${
                    item.done ? "line-through opacity-55" : ""
                  }`}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onAskAI(
                "Run an End-of-Day Debrief based on my Top-3 Non-Negotiables, completed tasks, and focus minutes today.",
                "coach"
              )
            }
            className="text-xs font-medium hover:underline"
            style={{ color: textAccentColor }}
          >
            Run AI End-of-Day Debrief →
          </button>
        </div>

        {/* 2. Time-Blocked Deep Work Schedule */}
        <div className="lg:col-span-4 cp-glass-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Deep Work Schedule ({todayDay})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("schedule")}
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                Edit →
              </button>
            </div>

            {todayBlocks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                No time blocks scheduled for {todayDay}. Let AI Coach slot your Top-3 into free hours.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {todayBlocks.slice(0, 4).map((b) => (
                  <li key={b.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-800 dark:text-slate-100 truncate">{b.title}</span>
                    <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {b.startTime}–{b.endTime}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              onAskAI(
                "Fix My Day: time-block my Top-3 Non-Negotiables and open High-priority tasks into my free slots today.",
                "coach"
              )
            }
            className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90"
            style={{ backgroundColor: accentColor }}
          >
            Fix My Day with AI Coach
          </button>
        </div>

        {/* 3. Weekly Output Analytics */}
        <div className="lg:col-span-3 cp-glass-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">7-Day Output</p>
              <p className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
                {weeklyOutput.totalMins}m
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {weeklyOutput.totalTasks} tasks shipped
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-slate-400 shrink-0" />
          </div>

          <div className="flex items-end justify-between gap-1.5 h-20 pt-2">
            {weeklyOutput.series.map((d) => {
              const heightPct = d.mins > 0 ? Math.max(12, Math.round((d.mins / weeklyOutput.maxMins) * 100)) : 6;
              return (
                <div key={d.iso} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div
                    className="w-full rounded-sm transition-all"
                    title={`${d.iso}: ${d.mins}m · ${d.tasks} tasks`}
                    style={{
                      height: `${heightPct}%`,
                      backgroundColor: d.mins > 0 ? accentColor : "rgba(148,163,184,0.22)",
                    }}
                  />
                  <span className="text-[10px] text-slate-400">{d.label}</span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("analytics")}
            className="text-left text-xs font-medium hover:underline"
            style={{ color: textAccentColor }}
          >
            Full analytics →
          </button>
        </div>
      </div>

      {/* Bottom row: Meeting Action Items + Recurring SOP/Shift Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* 4. Meeting Action-Item List */}
        <div className="lg:col-span-6 cp-glass-card rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Meeting Action Items
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                onAskAI(
                  "Draft a crisp status update summarizing my completed tasks, open meeting action items, and next priorities.",
                  "coach"
                )
              }
              className="text-xs font-medium hover:underline"
              style={{ color: textAccentColor }}
            >
              Draft status update
            </button>
          </div>

          <form onSubmit={handleAddMeetingAction} className="flex flex-wrap sm:flex-nowrap gap-2">
            <input
              type="text"
              value={newActionText}
              onChange={(e) => setNewActionText(e.target.value)}
              placeholder="Capture action item..."
              className="flex-1 min-w-[160px] px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newActionOwner}
              onChange={(e) => setNewActionOwner(e.target.value)}
              placeholder="Owner"
              className="w-24 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-950 shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              Add
            </button>
          </form>

          {workerHub.meetingActions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
              Log follow-ups straight from calls so nothing slips through the cracks.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-48 overflow-y-auto">
              {workerHub.meetingActions.map((item) => (
                <li key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateWorkerHub((prev) => ({
                        ...prev,
                        meetingActions: prev.meetingActions.map((a) =>
                          a.id === item.id ? { ...a, done: !a.done } : a
                        ),
                      }))
                    }
                    className="flex items-center gap-2 min-w-0 text-left"
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        item.done
                          ? "border-transparent text-slate-950"
                          : "border-slate-300 dark:border-white/25"
                      }`}
                      style={item.done ? { backgroundColor: accentColor } : undefined}
                    >
                      {item.done && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span
                      className={`truncate text-slate-800 dark:text-slate-100 ${
                        item.done ? "line-through opacity-55" : ""
                      }`}
                    >
                      {item.text}
                    </span>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-slate-400">{item.owner}</span>
                    <button
                      type="button"
                      onClick={() => onAddQuickTask(item.text, "High", "Meeting")}
                      title="Send to main Checklist"
                      className="text-[11px] text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      → List
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateWorkerHub((prev) => ({
                          ...prev,
                          meetingActions: prev.meetingActions.filter((a) => a.id !== item.id),
                        }))
                      }
                      aria-label={`Remove ${item.text}`}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 5. Recurring SOP / Shift Checklists */}
        <div className="lg:col-span-6 cp-glass-card rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
              <select
                aria-label="Select SOP checklist"
                value={activeSop?.id || ""}
                onChange={(e) =>
                  onUpdateWorkerHub((prev) => ({ ...prev, activeSopId: e.target.value }))
                }
                className="text-xs font-semibold bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              >
                {workerHub.sopChecklists.map((s) => (
                  <option key={s.id} value={s.id} className="bg-white dark:bg-[#0d1320]">
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleResetSop}
              className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset shift</span>
            </button>
          </div>

          {activeSop && (
            <>
              <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-40 overflow-y-auto">
                {activeSop.items.map((item) => (
                  <li key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateWorkerHub((prev) => ({
                          ...prev,
                          sopChecklists: prev.sopChecklists.map((s) =>
                            s.id === activeSop.id
                              ? {
                                  ...s,
                                  items: s.items.map((i) =>
                                    i.id === item.id ? { ...i, done: !i.done } : i
                                  ),
                                }
                              : s
                          ),
                        }))
                      }
                      className="flex items-center gap-2 min-w-0 text-left"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          item.done
                            ? "border-transparent text-slate-950"
                            : "border-slate-300 dark:border-white/25"
                        }`}
                        style={item.done ? { backgroundColor: accentColor } : undefined}
                      >
                        {item.done && <Check className="w-2.5 h-2.5" />}
                      </span>
                      <span
                        className={`truncate text-slate-800 dark:text-slate-100 ${
                          item.done ? "line-through opacity-55" : ""
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateWorkerHub((prev) => ({
                          ...prev,
                          sopChecklists: prev.sopChecklists.map((s) =>
                            s.id === activeSop.id
                              ? { ...s, items: s.items.filter((i) => i.id !== item.id) }
                              : s
                          ),
                        }))
                      }
                      aria-label={`Remove SOP step ${item.text}`}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleAddSopItem} className="flex gap-2">
                <input
                  type="text"
                  value={newSopItemText}
                  onChange={(e) => setNewSopItemText(e.target.value)}
                  placeholder="Add recurring SOP step..."
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  Add
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
