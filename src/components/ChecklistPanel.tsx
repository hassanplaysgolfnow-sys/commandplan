import { Check, Grid2x2, ImagePlus, Kanban, List, Plus, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import { ModeConfig, PhotoAttachment, TaskItem, TaskStatus } from "../types";
import { parseMagicInput } from "../utils/magicParser";
import { extractClipboardImageFiles, fileToPhotoAttachment } from "../utils/photoStorage";
import { getTodayIso } from "../utils/time";
import { PhotoPreviewStrip } from "./PhotoAttachmentUI";

interface ChecklistPanelProps {
  userId: string;
  mode: ModeConfig;
  tasks: TaskItem[];
  photosByTask: Record<string, PhotoAttachment[]>;
  headingOverride?: string;
  quickAddTags?: string[];
  onAddTask: (
    title: string,
    priority: "High" | "Normal",
    tag: string,
    initialPhotos?: PhotoAttachment[],
    dueDate?: string
  ) => void;
  onToggleTask: (id: string) => void;
  onUpdateTaskStatus?: (id: string, status: TaskStatus) => void;
  onUpdateTaskPriority?: (id: string, priority: "High" | "Normal") => void;
  onDeleteTask: (id: string) => void;
  onUncheckAll: () => void;
  onAttachPhotosToTask: (taskId: string, files: File[]) => Promise<void>;
  onRemovePhoto: (photoId: string) => void;
}

type FilterState = "All" | "Active" | "Done";
type ViewMode = "list" | "board" | "matrix";

const VIEW_STORAGE_KEY = "cp_checklist_view_v1";

function loadSavedView(): ViewMode {
  try {
    const raw = localStorage.getItem(VIEW_STORAGE_KEY);
    if (raw === "board" || raw === "matrix" || raw === "list") return raw;
    return "list";
  } catch {
    return "list";
  }
}

function getEffectiveStatus(task: TaskItem): TaskStatus {
  if (task.done) return "done";
  return task.status === "doing" ? "doing" : "todo";
}

function isUrgentTask(task: TaskItem, todayIso: string): boolean {
  if (task.dueDate && task.dueDate <= todayIso) return true;
  if (/\b(today|overdue|asap|urgent|tonight|now)\b/i.test(`${task.tag} ${task.title}`)) return true;
  return false;
}

export const ChecklistPanel: React.FC<ChecklistPanelProps> = ({
  userId,
  mode,
  tasks,
  photosByTask,
  headingOverride,
  quickAddTags,
  onAddTask,
  onToggleTask,
  onUpdateTaskStatus,
  onUpdateTaskPriority,
  onDeleteTask,
  onUncheckAll,
  onAttachPhotosToTask,
  onRemovePhoto,
}) => {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"High" | "Normal">("Normal");
  const [tag, setTag] = useState("");
  const [showAddOptions, setShowAddOptions] = useState(false);
  const [filter, setFilter] = useState<FilterState>("All");
  const [viewMode, setViewMode] = useState<ViewMode>(() => loadSavedView());
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [justCheckedId, setJustCheckedId] = useState<string | null>(null);
  const [draftPhotos, setDraftPhotos] = useState<PhotoAttachment[]>([]);
  const [draftDragOver, setDraftDragOver] = useState(false);
  const [dragTargetTaskId, setDragTargetTaskId] = useState<string | null>(null);
  const [activeAttachTaskId, setActiveAttachTaskId] = useState<string | null>(null);

  const changeViewMode = (next: ViewMode) => {
    setViewMode(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const todayIso = getTodayIso();

  const moveTaskToStatus = (task: TaskItem, target: TaskStatus) => {
    if (onUpdateTaskStatus) {
      onUpdateTaskStatus(task.id, target);
      return;
    }
    if ((target === "done") !== task.done) {
      onToggleTask(task.id);
    }
  };

  const inputRef = useRef<HTMLInputElement>(null);
  const draftFileInputRef = useRef<HTMLInputElement>(null);
  const taskFileInputRef = useRef<HTMLInputElement>(null);

  const modeTasks = tasks.filter((t) => t.mode === mode.id);
  const doneCount = modeTasks.filter((t) => t.done).length;
  const totalCount = modeTasks.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const allComplete = totalCount > 0 && progressPct === 100;

  const filteredTasks = modeTasks.filter((t) => {
    if (filter === "Active") return !t.done;
    if (filter === "Done") return t.done;
    return true;
  });

  const addDraftFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (imgs.length === 0) return;
    const created = await Promise.all(
      imgs.map((f) => fileToPhotoAttachment(f, userId, "task", "draft"))
    );
    setDraftPhotos((prev) => [...prev, ...created]);
  };

  const handleDraftPaste = (e: React.ClipboardEvent) => {
    const files = extractClipboardImageFiles(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    void addDraftFiles(files);
  };

  const handleDraftDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDraftDragOver(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) {
      void addDraftFiles(files);
    }
  };

  const parsedDraft = useMemo(
    () => (title.trim() ? parseMagicInput(title.trim()) : null),
    [title]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const useMagic = parsedDraft?.hasTokens;
    const finalTitle = useMagic ? parsedDraft.title : trimmed;
    const finalPriority =
      showAddOptions && priority === "High"
        ? "High"
        : useMagic
          ? parsedDraft.priority
          : priority;
    const magicTag = useMagic
      ? [parsedDraft.dateLabel, parsedDraft.timeLabel].filter(Boolean).join(" ")
      : "";
    onAddTask(
      finalTitle,
      finalPriority,
      tag.trim() || magicTag || mode.defaultTag,
      draftPhotos.length > 0 ? draftPhotos : undefined
    );
    setTitle("");
    setTag("");
    setPriority("Normal");
    setDraftPhotos([]);
    setShowAddOptions(false);
  };

  const handleToggle = (task: TaskItem) => {
    if (!task.done) {
      setJustCheckedId(task.id);
      window.setTimeout(() => {
        setJustCheckedId((prev) => (prev === task.id ? null : prev));
      }, 320);
    }
    onToggleTask(task.id);
  };

  const handleAddSamplePriority = () => {
    const sampleByMode: Record<string, string> = {
      daily: "Review top 3 priorities and drink 500ml water",
      school: "Finish priority homework set & review lecture notes",
      fitness: "Complete 30m workout and hit protein target",
      projects: "Ship one focused milestone or fix core issue",
      focus: "Complete one uninterrupted 25m deep work sprint",
    };
    onAddTask(sampleByMode[mode.id] || "Complete top priority task", "High", mode.defaultTag);
  };

  return (
    <section
      aria-label="Priority Checklist"
      className="cp-glass-card rounded-xl p-5 sm:p-6 transition-colors h-full flex flex-col"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {headingOverride || `${mode.label} Checklist`}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap">
            {doneCount}/{totalCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* View toggle: [List] | [Board] | [Matrix] */}
          <div
            role="tablist"
            aria-label="Checklist view mode"
            className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.06] rounded-lg"
          >
            {(
              [
                { id: "list", label: "List", icon: List },
                { id: "board", label: "Board", icon: Kanban },
                { id: "matrix", label: "Matrix", icon: Grid2x2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => changeViewMode(opt.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white dark:bg-white/[0.1] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {viewMode === "list" && (
            <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.06] rounded-lg">
              {(["All", "Active", "Done"] as FilterState[]).map((item) => {
                const isSelected = filter === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setFilter(item)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-white dark:bg-white/[0.1] text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          )}

          {doneCount > 0 && (
            <button
              type="button"
              onClick={onUncheckAll}
              title="Uncheck all completed tasks"
              aria-label="Uncheck all"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Minimal accent progress bar */}
      <div className="relative h-1.5 w-full bg-slate-100 dark:bg-white/[0.06] rounded-full overflow-hidden mb-5">
        <div
          className="h-full rounded-full transition-all duration-300 relative overflow-hidden"
          style={{ width: `${progressPct}%`, backgroundColor: mode.accent }}
        >
          {allComplete && (
            <div
              className="absolute inset-0 w-1/2 animate-progress-shimmer"
              style={{
                background:
                  "linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)",
              }}
            />
          )}
        </div>
      </div>

      <input
        ref={draftFileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) void addDraftFiles(files);
          e.target.value = "";
        }}
      />

      <input
        ref={taskFileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0 && activeAttachTaskId) {
            void onAttachPhotosToTask(activeAttachTaskId, files);
          }
          setActiveAttachTaskId(null);
          e.target.value = "";
        }}
      />

      {/* Calm single-line add task composer; secondary controls expand on demand */}
      <form
        onSubmit={handleSubmit}
        onPaste={handleDraftPaste}
        onDragOver={(e) => {
          e.preventDefault();
          setDraftDragOver(true);
        }}
        onDragLeave={() => setDraftDragOver(false)}
        onDrop={handleDraftDrop}
        className={`space-y-3 mb-5 rounded-lg transition-colors ${
          draftDragOver ? "ring-1 ring-slate-400 dark:ring-white/30 p-2 -m-2" : ""
        }`}
      >
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a priority task..."
            className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition-colors"
          />

          <button
            type="button"
            onClick={() => setShowAddOptions((v) => !v)}
            title="Task options (priority, tag, photo)"
            aria-label="Toggle task options"
            aria-expanded={showAddOptions}
            className={`p-2 rounded-lg border transition-colors shrink-0 ${
              showAddOptions || priority === "High" || tag.trim()
                ? "border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-white/[0.08] text-slate-900 dark:text-white"
                : "border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="submit"
            disabled={!title.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg text-slate-950 transition-opacity hover:opacity-90 disabled:opacity-40 whitespace-nowrap shrink-0"
            style={{ backgroundColor: mode.accent }}
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>

        {quickAddTags && quickAddTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-0.5">
            {quickAddTags.slice(0, 5).map((qt) => {
              const selected = tag === qt;
              return (
                <button
                  key={qt}
                  type="button"
                  onClick={() => setTag((prev) => (prev === qt ? "" : qt))}
                  className={`px-2 py-0.5 text-[11px] rounded-md border transition-colors ${
                    selected
                      ? "border-transparent text-slate-950 font-medium"
                      : "border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                  style={selected ? { backgroundColor: mode.accent } : undefined}
                >
                  {qt}
                </button>
              );
            })}
          </div>
        )}

        {parsedDraft && parsedDraft.hasTokens && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
            <span className="font-sans font-medium text-slate-900 dark:text-slate-100">
              {parsedDraft.title}
            </span>
            {parsedDraft.dateLabel && (
              <>
                <span>·</span>
                <span>{parsedDraft.dateLabel}</span>
              </>
            )}
            {parsedDraft.timeLabel && (
              <>
                <span>·</span>
                <span>{parsedDraft.timeLabel}</span>
              </>
            )}
            {parsedDraft.priority === "High" && (
              <>
                <span>·</span>
                <span className="font-sans font-medium text-rose-400">High priority</span>
              </>
            )}
          </div>
        )}

        {(showAddOptions || draftPhotos.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 pt-1 animate-panel-enter">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "High" | "Normal")}
              aria-label="Task priority"
              className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="Normal">Normal priority</option>
              <option value="High">High priority</option>
            </select>

            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder={`Tag (${mode.defaultTag})`}
              className="w-36 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />

            <button
              type="button"
              onClick={() => draftFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Attach photo</span>
            </button>
          </div>
        )}

        {draftPhotos.length > 0 && (
          <div className="pt-1">
            <PhotoPreviewStrip
              photos={draftPhotos}
              accentColor={mode.accent}
              compact
              onRemove={(photoId) =>
                setDraftPhotos((prev) => prev.filter((p) => p.id !== photoId))
              }
            />
          </div>
        )}
      </form>

      {viewMode === "board" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-slate-200/70 dark:border-white/[0.06] pt-4">
          {(
            [
              { id: "todo", label: "To Do" },
              { id: "doing", label: "Doing" },
              { id: "done", label: "Done" },
            ] as const
          ).map((col) => {
            const colTasks = modeTasks.filter((t) => getEffectiveStatus(t) === col.id);
            const isOver = dragOverCol === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.id);
                }}
                onDragLeave={() => setDragOverCol((p) => (p === col.id ? null : p))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = e.dataTransfer.getData("text/plain") || draggedTaskId;
                  const target = modeTasks.find((t) => t.id === id);
                  if (target) moveTaskToStatus(target, col.id);
                  setDraggedTaskId(null);
                }}
                className={`rounded-xl p-3 border min-h-[160px] space-y-2 transition-colors ${
                  isOver
                    ? "bg-slate-100 dark:bg-white/[0.08] border-slate-400 dark:border-white/30"
                    : "bg-slate-50/70 dark:bg-white/[0.02] border-slate-200/70 dark:border-white/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {col.label}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-slate-400">
                    {colTasks.length}
                  </span>
                </div>
                {colTasks.length === 0 ? (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 py-6 text-center">
                    Drop tasks here
                  </p>
                ) : (
                  <div className="space-y-2">
                    {colTasks.map((task) => (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedTaskId(task.id);
                          e.dataTransfer.setData("text/plain", task.id);
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverCol(null);
                        }}
                        className="p-2.5 rounded-lg bg-white dark:bg-[#0d1320] border border-slate-200/80 dark:border-white/[0.08] cursor-grab active:cursor-grabbing space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-xs leading-snug break-words ${
                              task.done
                                ? "line-through text-slate-400"
                                : "text-slate-900 dark:text-slate-100"
                            }`}
                          >
                            {task.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            aria-label={`Delete ${task.title}`}
                            className="text-slate-400 hover:text-rose-400 shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
                          <span>
                            {task.priority === "High" ? "High · " : ""}
                            {task.tag}
                          </span>
                          <div className="flex items-center gap-1">
                            {col.id !== "todo" && (
                              <button
                                type="button"
                                onClick={() => moveTaskToStatus(task, "todo")}
                                className="hover:text-slate-900 dark:hover:text-white"
                              >
                                To Do
                              </button>
                            )}
                            {col.id !== "doing" && (
                              <button
                                type="button"
                                onClick={() => moveTaskToStatus(task, "doing")}
                                className="hover:text-slate-900 dark:hover:text-white"
                              >
                                Doing
                              </button>
                            )}
                            {col.id !== "done" && (
                              <button
                                type="button"
                                onClick={() => moveTaskToStatus(task, "done")}
                                className="font-medium hover:underline"
                                style={{ color: mode.accent }}
                              >
                                Done
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : viewMode === "matrix" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200/70 dark:border-white/[0.06] pt-4">
          {(() => {
            const openModeTasks = modeTasks.filter((t) => !t.done);
            const quadrants = [
              {
                id: "q1",
                title: "Urgent & Important",
                sub: "Do first today",
                accent: "#fb7185",
                items: openModeTasks.filter((t) => t.priority === "High" && isUrgentTask(t, todayIso)),
              },
              {
                id: "q2",
                title: "Schedule",
                sub: "Important, plan ahead",
                accent: mode.accent,
                items: openModeTasks.filter((t) => t.priority === "High" && !isUrgentTask(t, todayIso)),
              },
              {
                id: "q3",
                title: "Quick Wins",
                sub: "Urgent, lower priority",
                accent: "#fbbf24",
                items: openModeTasks.filter((t) => t.priority !== "High" && isUrgentTask(t, todayIso)),
              },
              {
                id: "q4",
                title: "Backlog",
                sub: "Defer or prune",
                accent: "#94a3b8",
                items: openModeTasks.filter((t) => t.priority !== "High" && !isUrgentTask(t, todayIso)),
              },
            ];
            return quadrants.map((q) => (
              <div
                key={q.id}
                className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-white/[0.025] border border-slate-200/70 dark:border-white/[0.06] space-y-2 min-h-[120px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: q.accent }}
                      />
                      <span>{q.title}</span>
                    </p>
                    <p className="text-[10px] text-slate-400">{q.sub}</p>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-400">
                    {q.items.length}
                  </span>
                </div>
                {q.items.length === 0 ? (
                  <p className="text-[11px] text-slate-400 py-3">Empty quadrant</p>
                ) : (
                  <ul className="space-y-1.5">
                    {q.items.map((task) => (
                      <li key={task.id} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => handleToggle(task)}
                          className="flex items-center gap-2 text-left min-w-0 flex-1"
                        >
                          <span className="w-3.5 h-3.5 rounded border border-slate-300 dark:border-white/25 shrink-0" />
                          <span className="truncate text-slate-800 dark:text-slate-100">
                            {task.title}
                          </span>
                        </button>
                        {onUpdateTaskPriority && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTaskPriority(task.id, task.priority === "High" ? "Normal" : "High")
                            }
                            className="text-[10px] text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                          >
                            {task.priority === "High" ? "↓ Norm" : "↑ High"}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ));
          })()}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="py-10 px-4 text-center border-t border-slate-200/70 dark:border-white/[0.06] space-y-3 my-auto">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {totalCount === 0
              ? `No tasks in ${mode.label} yet.`
              : `No ${filter.toLowerCase()} tasks right now.`}
          </p>
          {totalCount === 0 ? (
            <button
              type="button"
              onClick={handleAddSamplePriority}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add starter priority</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFilter("All")}
              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
            >
              Show all tasks
            </button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.05] border-t border-slate-200/70 dark:border-white/[0.06]">
          {filteredTasks.map((task) => {
            const popping = justCheckedId === task.id;
            const taskPhotos = photosByTask[task.id] || [];
            const isDraggingOver = dragTargetTaskId === task.id;
            return (
              <li
                key={task.id}
                tabIndex={-1}
                onPaste={(e) => {
                  const files = extractClipboardImageFiles(e.clipboardData);
                  if (files.length === 0) return;
                  e.preventDefault();
                  void onAttachPhotosToTask(task.id, files);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragTargetTaskId(task.id);
                }}
                onDragLeave={() => setDragTargetTaskId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragTargetTaskId(null);
                  const files = Array.from(e.dataTransfer?.files || []);
                  if (files.length > 0) {
                    void onAttachPhotosToTask(task.id, files);
                  }
                }}
                className={`py-3 group space-y-2 rounded-md transition-colors ${
                  isDraggingOver ? "bg-slate-100 dark:bg-white/[0.05] px-2 -mx-2" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggle(task)}
                    className="flex items-center gap-3 text-left min-w-0 flex-1 focus-visible:outline-none"
                  >
                    <span
                      className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-all ${
                        task.done
                          ? "border-transparent text-slate-950"
                          : "border-slate-300 dark:border-white/20 bg-transparent group-hover:border-slate-400 dark:group-hover:border-white/40"
                      } ${popping ? "animate-check-pop" : ""}`}
                      style={task.done ? { backgroundColor: mode.accent } : undefined}
                    >
                      {task.done && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>

                    <span
                      className={`text-sm leading-snug break-words transition-colors min-w-0 ${
                        task.done
                          ? "line-through text-slate-400 dark:text-slate-500"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {task.title}
                    </span>
                  </button>

                  {/* Secondary metadata + row actions reveal cleanly on hover */}
                  <div className="flex items-center gap-2 shrink-0">
                    {task.priority === "High" && !task.done && (
                      <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        High
                      </span>
                    )}

                    <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity whitespace-nowrap">
                      {task.tag}
                    </span>

                    <div className="flex items-center gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAttachTaskId(task.id);
                          taskFileInputRef.current?.click();
                        }}
                        title="Attach photo (or focus row & Ctrl+V)"
                        aria-label={`Attach photo to ${task.title}`}
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors rounded-md"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete task ${task.title}`}
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {taskPhotos.length > 0 && (
                  <div className="pl-7">
                    <PhotoPreviewStrip
                      photos={taskPhotos}
                      accentColor={mode.accent}
                      onRemove={onRemovePhoto}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
