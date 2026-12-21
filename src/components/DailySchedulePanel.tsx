import { Bell, Calendar, CalendarClock, Download, GripVertical, Pencil, Plus, Printer, Trash2, X } from "lucide-react";
import React, { useMemo, useState } from "react";
import { DAYS_OF_WEEK, DayOfWeek, ScheduleBlock, SchoolClass, TaskItem } from "../types";
import { buildCalendarIcs, downloadIcsFile } from "../utils/icsExport";
import { formatTime24To12, generateId, timeToMinutes } from "../utils/time";

interface DailySchedulePanelProps {
  accentColor: string;
  textAccentColor: string;
  selectedDay: DayOfWeek;
  onSelectDay: (day: DayOfWeek) => void;
  blocks: ScheduleBlock[];
  schoolClasses: SchoolClass[];
  tasks?: TaskItem[];
  onSaveBlock: (block: ScheduleBlock) => void;
  onDeleteBlock: (id: string) => void;
  onRescheduleOverdue?: () => number;
  onOpenExport?: () => void;
}

const COLOR_OPTIONS = [
  { label: "Sky", value: "#38bdf8" },
  { label: "Violet", value: "#a855f7" },
  { label: "Emerald", value: "#22c55e" },
  { label: "Amber", value: "#f59e0b" },
  { label: "Rose", value: "#f43f5e" },
];

const TIMELINE_HOURS = Array.from({ length: 18 }, (_, i) => i + 6);

export const DailySchedulePanel: React.FC<DailySchedulePanelProps> = ({
  accentColor,
  textAccentColor,
  selectedDay,
  onSelectDay,
  blocks,
  schoolClasses,
  tasks = [],
  onSaveBlock,
  onDeleteBlock,
  onRescheduleOverdue,
  onOpenExport,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("09:00");
  const [title, setTitle] = useState("");
  const [color, setColor] = useState(accentColor);
  const [notifyOnStart, setNotifyOnStart] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [dragOverHour, setDragOverHour] = useState<number | null>(null);
  const [rolloverMsg, setRolloverMsg] = useState<string | null>(null);

  const dayClasses = schoolClasses
    .filter((c) => c.day === selectedDay)
    .map((c) => ({
      id: `class-${c.id}`,
      day: c.day,
      startTime: c.startTime,
      endTime: c.endTime,
      title: `${c.subject}${c.roomOrNotes ? ` (${c.roomOrNotes})` : ""}`,
      color: "#a855f7",
      notifyOnStart: c.alertBeforeMinutes !== null,
      kind: "class" as const,
    }));

  const dayBlocks = blocks
    .filter((b) => b.day === selectedDay)
    .map((b) => ({
      ...b,
      kind: b.source === "ai-study" ? ("ai-study" as const) : ("manual" as const),
    }));

  const combinedItems = [...dayClasses, ...dayBlocks].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );

  const unscheduledTasks = useMemo(() => {
    const scheduledTitles = new Set(dayBlocks.map((b) => b.title.trim().toLowerCase()));
    return tasks
      .filter((t) => !t.done && !scheduledTitles.has(t.title.trim().toLowerCase()))
      .slice(0, 12);
  }, [tasks, dayBlocks]);

  const scheduleTaskAtHour = (taskTitle: string, hour: number, taskPriority?: string) => {
    const clamped = Math.max(6, Math.min(22, hour));
    const start = `${String(clamped).padStart(2, "0")}:00`;
    const end = `${String(Math.min(23, clamped + 1)).padStart(2, "0")}:00`;
    onSaveBlock({
      id: generateId(),
      day: selectedDay,
      startTime: start,
      endTime: end,
      title: taskTitle,
      color: taskPriority === "High" ? "#f43f5e" : accentColor,
      notifyOnStart: true,
      source: "manual",
    });
  };

  const quickScheduleNextOpen = (task: TaskItem) => {
    const usedHours = new Set<number>();
    combinedItems.forEach((item) => {
      const sh = Math.floor(timeToMinutes(item.startTime) / 60);
      const eh = Math.ceil(timeToMinutes(item.endTime) / 60);
      for (let h = sh; h < eh; h++) usedHours.add(h);
    });
    const nowHour = new Date().getHours();
    const firstHour = TIMELINE_HOURS.find((h) => h >= Math.max(6, nowHour) && !usedHours.has(h))
      ?? TIMELINE_HOURS.find((h) => !usedHours.has(h))
      ?? 16;
    scheduleTaskAtHour(task.title, firstHour, task.priority);
  };

  const resetForm = () => {
    setEditingId(null);
    setStartTime("08:00");
    setEndTime("09:00");
    setTitle("");
    setColor(accentColor);
    setNotifyOnStart(true);
    setShowForm(false);
  };

  const handleEditClick = (block: ScheduleBlock) => {
    setEditingId(block.id);
    setStartTime(block.startTime);
    setEndTime(block.endTime);
    setTitle(block.title);
    setColor(block.color);
    setNotifyOnStart(block.notifyOnStart);
    setShowForm(true);
  };

  const handleQuickHourClick = (hour: number) => {
    const start = `${String(hour).padStart(2, "0")}:00`;
    const endHour = Math.min(23, hour + 1);
    const end = `${String(endHour).padStart(2, "0")}:00`;
    setEditingId(null);
    setStartTime(start);
    setEndTime(end);
    setTitle("");
    setColor(accentColor);
    setNotifyOnStart(true);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSaveBlock({
      id: editingId || generateId(),
      day: selectedDay,
      startTime,
      endTime,
      title: title.trim(),
      color,
      notifyOnStart,
      source: "manual",
    });
    resetForm();
  };

  return (
    <section
      aria-label="Daily Schedule and Time-Blocker"
      className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 transition-colors"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Daily Schedule &amp; Time-Blocker
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            6:00 AM – 11:00 PM · Synced with school classes &amp; AI study sessions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRescheduleOverdue && (
            <button
              type="button"
              onClick={() => {
                const moved = onRescheduleOverdue();
                setRolloverMsg(
                  moved > 0
                    ? `Moved ${moved} overdue item${moved === 1 ? "" : "s"} into the next open slot.`
                    : "Nothing overdue to reschedule right now."
                );
                window.setTimeout(() => setRolloverMsg(null), 3500);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarClock className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
              <span>Reschedule Overdue</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const ics = buildCalendarIcs({
                calendarName: "CommandPlan Schedule",
                blocks,
                classes: schoolClasses,
              });
              downloadIcsFile("CommandPlan-Schedule.ics", ics);
            }}
            className="no-print inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
            <span>Export .ics</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
            <span>Print / PDF</span>
          </button>
          {onOpenExport && (
            <button
              type="button"
              onClick={onOpenExport}
              className="no-print inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Calendar className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
              <span>More</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-colors whitespace-nowrap shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showForm ? "Close" : "Time Block"}</span>
          </button>
        </div>
      </div>

      {rolloverMsg && (
        <div className="mb-4 px-3.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-200">
          {rolloverMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] rounded-lg mb-4">
        {DAYS_OF_WEEK.map((day) => {
          const isSelected = day === selectedDay;
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelectDay(day)}
              className={`flex-1 min-w-[44px] px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                isSelected
                  ? "text-slate-950 font-semibold"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
              style={isSelected ? { backgroundColor: accentColor } : undefined}
            >
              {day}
            </button>
          );
        })}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mb-5 p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] space-y-3 animate-panel-enter"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Block title (e.g. Calculus Practice Problems)"
              className="sm:col-span-6 px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              aria-label="Start time"
              className="sm:col-span-3 px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              aria-label="End time"
              className="sm:col-span-3 px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-600 dark:text-slate-400">Color:</span>
              <div className="flex items-center gap-1.5">
                {COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-label={opt.label}
                    onClick={() => setColor(opt.value)}
                    className={`w-5 h-5 rounded-md border transition-transform ${
                      color === opt.value
                        ? "scale-110 border-slate-900 dark:border-white"
                        : "border-slate-300 dark:border-white/10 opacity-75 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: opt.value }}
                  />
                ))}
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer ml-2">
                <input
                  type="checkbox"
                  checked={notifyOnStart}
                  onChange={(e) => setNotifyOnStart(e.target.checked)}
                  className="rounded border-slate-300 dark:border-white/20 bg-white dark:bg-[#111827]"
                />
                <span>Alert on start</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold rounded-lg text-slate-950"
                style={{ backgroundColor: accentColor }}
              >
                {editingId ? "Update Block" : "Save Block"}
              </button>
            </div>
          </div>
        </form>
      )}

      {combinedItems.length === 0 && !showForm && (
        <div className="mb-3 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            No classes or blocks scheduled for {selectedDay} yet.
          </span>
          <button
            type="button"
            onClick={() => handleQuickHourClick(9)}
            className="font-medium hover:underline"
            style={{ color: textAccentColor }}
          >
            + Add 9:00 AM block
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={unscheduledTasks.length > 0 ? "lg:col-span-8" : "lg:col-span-12"}>
          <div className="max-h-[460px] overflow-y-auto pr-1 divide-y divide-slate-200 dark:divide-white/[0.06] border-t border-slate-200 dark:border-white/[0.08]">
            {TIMELINE_HOURS.map((hour) => {
              const hourLabel = formatTime24To12(`${String(hour).padStart(2, "0")}:00`);
              const matchingItems = combinedItems.filter((item) => {
                const startHour = Math.floor(timeToMinutes(item.startTime) / 60);
                return startHour === hour;
              });
              const isDropTarget = dragOverHour === hour;

              return (
                <div
                  key={hour}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverHour !== hour) setDragOverHour(hour);
                  }}
                  onDragLeave={() => {
                    if (dragOverHour === hour) setDragOverHour(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverHour(null);
                    try {
                      const raw = e.dataTransfer.getData("application/x-cp-task");
                      if (!raw) return;
                      const parsed = JSON.parse(raw) as { title?: string; priority?: string };
                      if (parsed.title) {
                        scheduleTaskAtHour(parsed.title, hour, parsed.priority);
                      }
                    } catch {
                      // ignore malformed drops
                    }
                  }}
                  className={`grid grid-cols-12 gap-3 py-2.5 px-1.5 min-h-[46px] items-start group rounded-lg transition-colors ${
                    isDropTarget
                      ? "bg-sky-500/10 ring-1 ring-inset ring-sky-400/50"
                      : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleQuickHourClick(hour)}
                    title={`Add block at ${hourLabel}`}
                    className="col-span-3 sm:col-span-2 text-left font-mono-tabular text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors pt-0.5 whitespace-nowrap"
                  >
                    {hourLabel}
                  </button>

                  <div className="col-span-9 sm:col-span-10 space-y-1.5">
                    {matchingItems.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => handleQuickHourClick(hour)}
                        className={`w-full text-left text-xs transition-opacity py-0.5 ${
                          isDropTarget
                            ? "opacity-100 text-sky-400 font-medium"
                            : "text-slate-400 dark:text-slate-600 opacity-0 group-hover:opacity-100 focus:opacity-100"
                        }`}
                      >
                        {isDropTarget ? `Drop to schedule at ${hourLabel}` : `+ Add block at ${hourLabel}`}
                      </button>
                    ) : (
                      matchingItems.map((item) => {
                        const isClass = item.kind === "class";
                        const sourceLabel =
                          item.kind === "class" ? "Class" : item.kind === "ai-study" ? "AI Study" : "Scheduled";

                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]"
                            style={{ borderColor: `${item.color}66` }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2 h-2 rounded-sm shrink-0"
                                  style={{ backgroundColor: item.color }}
                                  aria-hidden="true"
                                />
                                <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {item.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                                <span>
                                  {formatTime24To12(item.startTime)} – {formatTime24To12(item.endTime)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-sans">{sourceLabel}</span>
                                {item.notifyOnStart && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 font-sans text-slate-700 dark:text-slate-300">
                                      <Bell className="w-3 h-3" />
                                      Alert
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {!isClass && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleEditClick(item as ScheduleBlock)}
                                  aria-label={`Edit ${item.title}`}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteBlock(item.id)}
                                  aria-label={`Delete ${item.title}`}
                                  className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {unscheduledTasks.length > 0 && (
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50/60 dark:bg-[#090d16]/55 p-3.5 space-y-2.5">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Unscheduled Tasks
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Drag onto an hour slot or tap + to place
              </p>
            </div>
            <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-0.5">
              {unscheduledTasks.map((task) => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-cp-task",
                      JSON.stringify({ id: task.id, title: task.title, priority: task.priority })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/[0.16] cursor-grab active:cursor-grabbing text-xs"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate text-slate-800 dark:text-slate-100">{task.title}</span>
                  </div>
                  <button
                    type="button"
                    title="Schedule into next open slot"
                    onClick={() => quickScheduleNextOpen(task)}
                    className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
};
