import {
  ArrowRight,
  Check,
  Flame,
  Play,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { TaskItem } from "../types";
import { getTodayIso } from "../utils/time";

interface StartMyDayModalProps {
  open: boolean;
  onClose: () => void;
  accentColor: string;
  textAccentColor: string;
  tasks: TaskItem[];
  defaultFocusMinutes: number;
  initialTopThree: string[];
  onMoveTaskToToday: (taskId: string) => void;
  onDropTask: (taskId: string) => void;
  onSaveTopThree: (titles: string[]) => void;
  onLaunchFocusSprint: (minutes: number) => void;
}

const SPRINT_OPTIONS = [15, 25, 45, 60] as const;

export const StartMyDayModal: React.FC<StartMyDayModalProps> = ({
  open,
  onClose,
  accentColor,
  textAccentColor,
  tasks,
  defaultFocusMinutes,
  initialTopThree,
  onMoveTaskToToday,
  onDropTask,
  onSaveTopThree,
  onLaunchFocusSprint,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedSprint, setSelectedSprint] = useState<number>(
    SPRINT_OPTIONS.includes(defaultFocusMinutes as 15 | 25 | 45 | 60) ? defaultFocusMinutes : 25
  );
  const [topThree, setTopThree] = useState<string[]>([
    initialTopThree[0] || "",
    initialTopThree[1] || "",
    initialTopThree[2] || "",
  ]);
  const [handledIds, setHandledIds] = useState<Record<string, "moved" | "dropped">>({});

  const todayIso = getTodayIso();

  const overdueTasks = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTodayMs = startOfToday.getTime();
    return tasks.filter((t) => {
      if (t.done) return false;
      if (t.dueDate && t.dueDate < todayIso) return true;
      return t.createdAt < startOfTodayMs && !t.dueDate;
    });
  }, [tasks, todayIso]);

  const openTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);

  if (!open) return null;

  const setPrioritySlot = (index: number, value: string) => {
    setTopThree((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const quickFillFromTask = (title: string) => {
    setTopThree((prev) => {
      if (prev.some((p) => p.trim() === title.trim())) return prev;
      const emptyIdx = prev.findIndex((p) => !p.trim());
      if (emptyIdx === -1) return prev;
      return prev.map((item, i) => (i === emptyIdx ? title : item));
    });
  };

  const handleLaunch = () => {
    onSaveTopThree(topThree.map((t) => t.trim()));
    onLaunchFocusSprint(selectedSprint);
    setStep(1);
    onClose();
  };

  const handleFinishOnly = () => {
    onSaveTopThree(topThree.map((t) => t.trim()));
    setStep(1);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Start My Day Briefing"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-5 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl cp-glass-card rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0c121e] p-5 sm:p-6 shadow-2xl animate-panel-enter space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Sun className="w-4 h-4 text-amber-400" />
              <span>Start My Day · Step {step} of 3</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {step === 1
                ? "Review overdue tasks"
                : step === 2
                  ? "Pick today's Top 3 priorities"
                  : "Launch your first Focus Sprint"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close briefing"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper bar */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setStep(n as 1 | 2 | 3)}
              className="h-1.5 rounded-full transition-colors bg-slate-200 dark:bg-white/[0.08] overflow-hidden"
              aria-label={`Go to step ${n}`}
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: n <= step ? "100%" : "0%",
                  backgroundColor: accentColor,
                }}
              />
            </button>
          ))}
        </div>

        {/* Step 1: Overdue review */}
        {step === 1 && (
          <div className="space-y-3 min-h-[190px]">
            {overdueTasks.length === 0 ? (
              <div className="py-10 text-center space-y-2 rounded-xl bg-slate-50/70 dark:bg-white/[0.025] border border-slate-200/70 dark:border-white/[0.06]">
                <Check className="w-6 h-6 mx-auto text-emerald-500" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Zero overdue tasks
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clean slate — move straight to setting your Top 3 priorities.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-60 overflow-y-auto pr-1">
                {overdueTasks.map((task) => {
                  const status = handledIds[task.id];
                  return (
                    <li
                      key={task.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className={`text-sm text-slate-900 dark:text-white truncate ${status === "dropped" ? "line-through opacity-50" : ""}`}>
                          {task.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {task.dueDate ? `Due ${task.dueDate}` : "Carryover task"} · {task.tag}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {status === "moved" ? (
                          <span className="text-[11px] font-medium text-emerald-500">Moved</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setHandledIds((p) => ({ ...p, [task.id]: "moved" }));
                                onMoveTaskToToday(task.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-950 whitespace-nowrap"
                              style={{ backgroundColor: accentColor }}
                            >
                              Move to Today
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHandledIds((p) => ({ ...p, [task.id]: "dropped" }));
                                onDropTask(task.id);
                              }}
                              aria-label={`Drop ${task.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-rose-500 hover:border-rose-400/50 whitespace-nowrap"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Drop</span>
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Step 2: Top 3 Priorities */}
        {step === 2 && (
          <div className="space-y-4 min-h-[190px]">
            <div className="space-y-2.5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="flex items-center gap-2.5">
                  <span
                    className="w-6 h-6 rounded-md text-xs font-bold font-mono-tabular flex items-center justify-center shrink-0 text-slate-950"
                    style={{ backgroundColor: accentColor }}
                  >
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={topThree[idx]}
                    onChange={(e) => setPrioritySlot(idx, e.target.value)}
                    placeholder={`Priority #${idx + 1} for today...`}
                    className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 dark:focus:border-white/25"
                  />
                </div>
              ))}
            </div>

            {openTasks.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tap an open task to fill the next slot:
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {openTasks.slice(0, 8).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => quickFillFromTask(t.title)}
                      className="px-2.5 py-1 rounded-md text-[11px] border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/20 truncate max-w-[220px]"
                    >
                      + {t.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Launch first Focus Sprint */}
        {step === 3 && (
          <div className="space-y-4 min-h-[190px]">
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                <span>Today&apos;s locked-in Top 3</span>
              </p>
              {topThree.some((t) => t.trim()) ? (
                <ol className="space-y-1 text-sm text-slate-900 dark:text-white">
                  {topThree
                    .filter((t) => t.trim())
                    .map((item, idx) => (
                      <li key={idx} className="truncate">
                        <span className="font-mono-tabular text-xs mr-2" style={{ color: textAccentColor }}>
                          0{idx + 1}.
                        </span>
                        {item}
                      </li>
                    ))}
                </ol>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No Top 3 entered yet — you can still launch a Focus Sprint right now.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                Choose your opening sprint length:
              </p>
              <div className="grid grid-cols-4 gap-2">
                {SPRINT_OPTIONS.map((mins) => {
                  const active = selectedSprint === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSelectedSprint(mins)}
                      className={`py-2.5 rounded-lg text-sm font-semibold font-mono-tabular border transition-colors ${
                        active
                          ? "border-transparent text-slate-950"
                          : "border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                      }`}
                      style={active ? { backgroundColor: accentColor } : undefined}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Footer navigation */}
        <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Skip for now
            </button>
          )}

          <div className="flex items-center gap-2">
            {step === 3 && (
              <button
                type="button"
                onClick={handleFinishOnly}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200"
              >
                Save Only
              </button>
            )}
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : 3))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950"
                style={{ backgroundColor: accentColor }}
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLaunch}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950"
                style={{ backgroundColor: accentColor }}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Launch {selectedSprint}m Sprint</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
