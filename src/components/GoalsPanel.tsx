import {
  CheckCircle2,
  Circle,
  Clock,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { AIPersona, GoalCategory, GoalItem, GoalMilestone } from "../types";
import {
  computeGoalProgress,
  GOAL_CATEGORY_META,
  GOAL_XP_TIERS,
} from "../utils/goalsStorage";
import { generateId, getTodayIso } from "../utils/time";

interface GoalsPanelProps {
  accentColor: string;
  textAccentColor: string;
  goals: GoalItem[];
  xpMultiplier: number;
  onSaveGoal: (goal: GoalItem) => void;
  onDeleteGoal: (id: string) => void;
  onToggleGoalDone: (id: string) => void;
  onToggleMilestone: (goalId: string, milestoneId: string) => void;
  onUpdateProgress: (goalId: string, progress: number) => void;
  onAskAiForGoal: (persona: AIPersona, prompt: string) => void;
}

const CATEGORY_ORDER: GoalCategory[] = [
  "study",
  "fitness",
  "life",
  "career",
  "finance",
  "creative",
];

const STARTER_GOALS: Array<{
  title: string;
  category: GoalCategory;
  xpReward: number;
  milestones: string[];
}> = [
  {
    title: "Run a 5K without stopping",
    category: "fitness",
    xpReward: 75,
    milestones: ["Run 1 mile nonstop", "Complete 3 runs/week for 2 weeks", "Run full 5K"],
  },
  {
    title: "Score 90%+ on next major exam",
    category: "study",
    xpReward: 120,
    milestones: ["Summarize all lecture notes", "Pass 3 practice quizzes", "Review weak topics"],
  },
  {
    title: "Read 12 books this year",
    category: "life",
    xpReward: 75,
    milestones: ["Finish book 1", "Reach 6 books halfway mark", "Finish all 12 books"],
  },
  {
    title: "Launch a personal side project",
    category: "career",
    xpReward: 120,
    milestones: ["Outline MVP features", "Build working prototype", "Ship & share publicly"],
  },
];

function getDaysUntilLabel(targetDate?: string): { text: string; urgent: boolean } | null {
  if (!targetDate) return null;
  const todayIso = getTodayIso();
  const todayMs = new Date(`${todayIso}T12:00:00`).getTime();
  const targetMs = new Date(`${targetDate}T12:00:00`).getTime();
  const days = Math.round((targetMs - todayMs) / 86_400_000);
  if (days < 0) return { text: `${Math.abs(days)}d past target`, urgent: true };
  if (days === 0) return { text: "Target today", urgent: true };
  if (days === 1) return { text: "Due tomorrow", urgent: true };
  return { text: `In ${days}d`, urgent: days <= 7 };
}

function personaForCategory(cat: GoalCategory): AIPersona {
  if (cat === "fitness") return "fitness";
  if (cat === "study") return "study";
  return "general";
}

export const GoalsPanel: React.FC<GoalsPanelProps> = ({
  accentColor,
  textAccentColor,
  goals,
  xpMultiplier,
  onSaveGoal,
  onDeleteGoal,
  onToggleGoalDone,
  onToggleMilestone,
  onUpdateProgress,
  onAskAiForGoal,
}) => {
  const [filter, setFilter] = useState<"all" | "active" | "completed" | GoalCategory>("all");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<GoalCategory>("life");
  const [targetDate, setTargetDate] = useState("");
  const [xpReward, setXpReward] = useState<number>(75);
  const [notes, setNotes] = useState("");
  const [milestoneDraft, setMilestoneDraft] = useState("");
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);

  const stats = useMemo(() => {
    const active = goals.filter((g) => !g.done).length;
    const completed = goals.filter((g) => g.done).length;
    const avgProgress =
      goals.length > 0
        ? Math.round(goals.reduce((sum, g) => sum + g.progress, 0) / goals.length)
        : 0;
    const totalMilestones = goals.reduce((sum, g) => sum + g.milestones.length, 0);
    const doneMilestones = goals.reduce(
      (sum, g) => sum + g.milestones.filter((m) => m.done).length,
      0
    );
    return { active, completed, avgProgress, totalMilestones, doneMilestones };
  }, [goals]);

  const filteredGoals = useMemo(() => {
    return goals.filter((g) => {
      if (filter === "all") return true;
      if (filter === "active") return !g.done;
      if (filter === "completed") return g.done;
      return g.category === filter;
    });
  }, [goals, filter]);

  const openNewForm = () => {
    setEditingId(null);
    setTitle("");
    setCategory("life");
    setTargetDate("");
    setXpReward(75);
    setNotes("");
    setMilestoneDraft("");
    setMilestones([]);
    setShowForm(true);
  };

  const openEditForm = (g: GoalItem) => {
    setEditingId(g.id);
    setTitle(g.title);
    setCategory(g.category);
    setTargetDate(g.targetDate || "");
    setXpReward(g.xpReward);
    setNotes(g.notes || "");
    setMilestoneDraft("");
    setMilestones([...g.milestones]);
    setShowForm(true);
  };

  const handleAddDraftMilestone = () => {
    const clean = milestoneDraft.trim();
    if (!clean) return;
    setMilestones((prev) => [...prev, { id: generateId(), title: clean, done: false }]);
    setMilestoneDraft("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const existing = editingId ? goals.find((g) => g.id === editingId) : undefined;
    const finalMilestones = milestoneDraft.trim()
      ? [...milestones, { id: generateId(), title: milestoneDraft.trim(), done: false }]
      : milestones;
    const done = existing?.done ?? false;

    onSaveGoal({
      id: editingId || generateId(),
      title: cleanTitle,
      category,
      targetDate: targetDate.trim() || undefined,
      notes: notes.trim() || undefined,
      milestones: finalMilestones,
      progress: computeGoalProgress(finalMilestones, existing?.progress ?? 0, done),
      done,
      xpReward,
      createdAt: existing?.createdAt ?? Date.now(),
    });

    setShowForm(false);
    setEditingId(null);
    setTitle("");
    setTargetDate("");
    setNotes("");
    setMilestoneDraft("");
    setMilestones([]);
  };

  const handleAddStarter = (starter: (typeof STARTER_GOALS)[number]) => {
    onSaveGoal({
      id: generateId(),
      title: starter.title,
      category: starter.category,
      xpReward: starter.xpReward,
      milestones: starter.milestones.map((m) => ({
        id: generateId(),
        title: m,
        done: false,
      })),
      progress: 0,
      done: false,
      createdAt: Date.now(),
    });
  };

  return (
    <div className="space-y-5 animate-panel-enter">
      {/* Top KPI Summary Strip */}
      <section className="cp-glass-card cp-glass-hover rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-3">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Goals</div>
              <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                {stats.active}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Achieved</div>
              <div className="font-mono-tabular text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {stats.completed}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Avg Progress</div>
              <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                {stats.avgProgress}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Milestones</div>
              <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                {stats.doneMilestones}/{stats.totalMilestones}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onAskAiForGoal(
                  "general",
                  "Help me set 3 realistic, high-impact goals for the next 30 days and stage them in my Goals tab with clear milestones."
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16]/75 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
              <span>AI Goal Planner</span>
            </button>
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Goal</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090d16]/80 border border-slate-200 dark:border-white/[0.08] overflow-x-auto">
          {(
            [
              { id: "all", label: "All" },
              { id: "active", label: "Active" },
              { id: "completed", label: "Achieved" },
              ...CATEGORY_ORDER.map((c) => ({ id: c, label: GOAL_CATEGORY_META[c].label })),
            ] as const
          ).map((opt) => {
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

        {/* Goal Composer Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16]/75 border border-slate-200 dark:border-white/[0.1] space-y-3 animate-panel-enter"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Goal title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Bench press 185 lbs, Get an A in Physics"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GoalCategory)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                >
                  {CATEGORY_ORDER.map((c) => (
                    <option key={c} value={c}>
                      {GOAL_CATEGORY_META[c].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Target date (optional)
                </label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Reward
                </label>
                <select
                  value={xpReward}
                  onChange={(e) => setXpReward(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                >
                  {GOAL_XP_TIERS.map((tier) => (
                    <option key={tier.xp} value={tier.xp}>
                      {tier.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Why it matters / notes (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional motivation, rules, or metrics..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Add milestones (each awards +{Math.round(15 * xpMultiplier)} XP)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={milestoneDraft}
                    onChange={(e) => setMilestoneDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddDraftMilestone();
                      }
                    }}
                    placeholder="Add a step and press Enter..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddDraftMilestone}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-400"
                  >
                    Add Step
                  </button>
                </div>
              </div>
            </div>

            {milestones.length > 0 && (
              <ul className="space-y-1">
                {milestones.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.06] text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200 truncate">{m.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setMilestones((prev) => prev.filter((item) => item.id !== m.id))
                      }
                      aria-label={`Remove milestone ${m.title}`}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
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
                {editingId ? "Update Goal" : "Save Goal"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <section className="cp-glass-card rounded-xl p-6 sm:p-8 text-center space-y-5">
          <div className="space-y-1.5 max-w-md mx-auto">
            <Target className="w-8 h-8 mx-auto" style={{ color: textAccentColor }} />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {goals.length === 0
                ? "Define what you want to achieve"
                : "No goals match this filter"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Track big milestones across study, fitness, life, and projects. Every milestone and finished goal awards bonus XP.
            </p>
          </div>

          {goals.length === 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-left">
              {STARTER_GOALS.map((st) => {
                const meta = GOAL_CATEGORY_META[st.category];
                return (
                  <button
                    key={st.title}
                    type="button"
                    onClick={() => handleAddStarter(st)}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16]/70 hover:border-slate-400 dark:hover:border-white/25 transition-all space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.label}
                      </span>
                      <span className="font-mono-tabular font-semibold" style={{ color: textAccentColor }}>
                        +{Math.round(st.xpReward * xpMultiplier)} XP
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {st.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      + Add with {st.milestones.length} steps
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredGoals.map((goal) => {
            const meta = GOAL_CATEGORY_META[goal.category];
            const countdown = getDaysUntilLabel(goal.targetDate);
            const effectiveXp = Math.round(goal.xpReward * xpMultiplier);
            const aiPersona = personaForCategory(goal.category);

            return (
              <article
                key={goal.id}
                className={`cp-glass-card cp-glass-hover rounded-xl p-5 flex flex-col gap-3.5 ${
                  goal.done ? "opacity-85" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span>{meta.label}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular font-semibold" style={{ color: textAccentColor }}>
                        +{effectiveXp} XP
                      </span>
                      {countdown && !goal.done && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono-tabular ${
                              countdown.urgent ? "text-rose-600 dark:text-rose-400 font-semibold" : ""
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>{countdown.text}</span>
                          </span>
                        </>
                      )}
                    </div>
                    <h3
                      className={`text-sm sm:text-base font-semibold leading-snug ${
                        goal.done
                          ? "line-through text-slate-400 dark:text-slate-500"
                          : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {goal.title}
                    </h3>
                    {goal.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">{goal.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(goal)}
                      aria-label={`Edit ${goal.title}`}
                      className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label={`Delete ${goal.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Progress</span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      {goal.progress}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-[#090d16] rounded-full overflow-hidden border border-slate-200/70 dark:border-white/[0.06]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${goal.progress}%`,
                        backgroundColor: goal.done ? "#22c55e" : meta.color,
                      }}
                    />
                  </div>
                  {goal.milestones.length === 0 && !goal.done && (
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={goal.progress}
                      onChange={(e) => onUpdateProgress(goal.id, Number(e.target.value))}
                      aria-label={`Progress slider for ${goal.title}`}
                      className="w-full accent-sky-400 cursor-pointer h-1.5"
                    />
                  )}
                </div>

                {/* Milestones */}
                {goal.milestones.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {goal.milestones.map((ms) => (
                      <li key={ms.id}>
                        <button
                          type="button"
                          onClick={() => onToggleMilestone(goal.id, ms.id)}
                          className="w-full flex items-center gap-2 text-left text-xs py-1 px-2 -mx-2 rounded-md hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
                        >
                          {ms.done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={`flex-1 ${
                              ms.done
                                ? "line-through text-slate-400 dark:text-slate-500"
                                : "text-slate-800 dark:text-slate-200"
                            }`}
                          >
                            {ms.title}
                          </span>
                          <span className="font-mono-tabular text-[10px] text-slate-400 shrink-0">
                            +{Math.round(15 * xpMultiplier)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Card Footer Actions */}
                <div className="pt-2.5 mt-auto border-t border-slate-200/80 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onAskAiForGoal(
                        aiPersona,
                        `Create a concrete step-by-step action plan and 3–5 schedule blocks or milestones to help me achieve my goal: "${goal.title}" (${meta.label}${goal.targetDate ? `, target ${goal.targetDate}` : ""}).`
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                    <span>
                      Ask {aiPersona === "fitness" ? "Fitness AI" : aiPersona === "study" ? "Study AI" : "Everything AI"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleGoalDone(goal.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      goal.done
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                        : "text-slate-950 hover:brightness-105"
                    }`}
                    style={!goal.done ? { backgroundColor: accentColor } : undefined}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>{goal.done ? "Achieved" : `Complete (+${effectiveXp} XP)`}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
