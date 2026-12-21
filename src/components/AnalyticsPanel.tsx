import { Award, BarChart3, Check, Clock, GraduationCap, Snowflake, TrendingDown, TrendingUp } from "lucide-react";
import React, { useMemo } from "react";
import {
  ExamItem,
  FlashcardDeck,
  FocusAnalyticsState,
  MODES,
  ModeId,
  MomentumState,
  ScheduleBlock,
  StudyPlanItem,
  TaskItem,
} from "../types";
import { computeAchievements, STREAK_FREEZE_COST_XP } from "../utils/achievements";
import { computeDeckMasteryPct } from "../utils/flashcardStorage";
import { daysUntilDate } from "../utils/time";

interface AnalyticsPanelProps {
  accentColor: string;
  textAccentColor: string;
  analytics: FocusAnalyticsState;
  tasks: TaskItem[];
  exams: ExamItem[];
  studyPlan: StudyPlanItem[];
  scheduleBlocks: ScheduleBlock[];
  flashcardDecks: FlashcardDeck[];
  momentum?: MomentumState;
  onBuyStreakFreeze?: () => void;
}

function formatHourLabel(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${period}`;
}

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({
  accentColor,
  textAccentColor,
  analytics,
  tasks,
  exams,
  studyPlan,
  scheduleBlocks,
  flashcardDecks,
  momentum,
  onBuyStreakFreeze,
}) => {
  const focusByMode = useMemo(() => {
    const totals: Record<ModeId, number> = {
      daily: 0,
      school: 0,
      fitness: 0,
      projects: 0,
      focus: 0,
    };
    for (const sess of analytics.focusSessions) {
      if (sess.mode in totals) totals[sess.mode] += sess.minutes;
    }
    const rows = MODES.map((m) => ({
      id: m.id,
      label: m.label,
      accent: m.accent,
      minutes: totals[m.id],
      hours: totals[m.id] / 60,
    }));
    const maxMinutes = Math.max(1, ...rows.map((r) => r.minutes));
    const totalHours = rows.reduce((sum, r) => sum + r.minutes, 0) / 60;
    return { rows, maxMinutes, totalHours };
  }, [analytics.focusSessions]);

  const weeklyStats = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const thisWeekStart = now - 7 * dayMs;
    const lastWeekStart = now - 14 * dayMs;

    let thisWeek = 0;
    let lastWeek = 0;
    for (const rec of analytics.taskCompletions) {
      if (rec.completedAt >= thisWeekStart) thisWeek++;
      else if (rec.completedAt >= lastWeekStart) lastWeek++;
    }

    // Fallback hint from currently completed tasks if history is empty
    const currentDone = tasks.filter((t) => t.done).length;
    if (thisWeek === 0 && lastWeek === 0 && currentDone > 0) {
      thisWeek = currentDone;
    }

    const diff = thisWeek - lastWeek;
    return { thisWeek, lastWeek, diff };
  }, [analytics.taskCompletions, tasks]);

  const peakHour = useMemo(() => {
    if (analytics.taskCompletions.length === 0) return null;
    const buckets = new Array<number>(24).fill(0);
    for (const rec of analytics.taskCompletions) {
      const h = Math.max(0, Math.min(23, Math.floor(rec.hour)));
      buckets[h]++;
    }
    let bestHour = 0;
    let bestCount = 0;
    for (let h = 0; h < 24; h++) {
      if (buckets[h] > bestCount) {
        bestCount = buckets[h];
        bestHour = h;
      }
    }
    return bestCount > 0 ? { hour: bestHour, count: bestCount } : null;
  }, [analytics.taskCompletions]);

  const examReadiness = useMemo(() => {
    const upcoming = [...exams]
      .filter((e) => daysUntilDate(e.date) >= -1)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 6);

    return upcoming.map((exam) => {
      const subjLower = exam.subject.toLowerCase();
      const linkedStudy = studyPlan.filter(
        (s) => s.subject.toLowerCase().includes(subjLower) || subjLower.includes(s.subject.toLowerCase())
      );
      const studyRatio =
        linkedStudy.length > 0
          ? linkedStudy.filter((s) => s.done).length / linkedStudy.length
          : 0;

      const linkedBlocks = scheduleBlocks.filter((b) =>
        b.title.toLowerCase().includes(subjLower)
      ).length;
      const blockScore = Math.min(1, linkedBlocks / 3);

      const matchingDeck = flashcardDecks.find(
        (d) =>
          d.subject.toLowerCase().includes(subjLower) || subjLower.includes(d.subject.toLowerCase())
      );
      const deckScore = computeDeckMasteryPct(matchingDeck) / 100;

      const components: Array<{ weight: number; value: number }> = [];
      if (linkedStudy.length > 0) components.push({ weight: 0.45, value: studyRatio });
      if (matchingDeck && matchingDeck.cards.length > 0) {
        components.push({ weight: 0.35, value: deckScore });
      }
      components.push({ weight: 0.2, value: blockScore });

      const totalWeight = components.reduce((s, c) => s + c.weight, 0);
      const pct = Math.round(
        (components.reduce((s, c) => s + c.weight * c.value, 0) / Math.max(0.01, totalWeight)) * 100
      );

      return {
        exam,
        daysLeft: daysUntilDate(exam.date),
        pct,
        studyDone: linkedStudy.filter((s) => s.done).length,
        studyTotal: linkedStudy.length,
        deckMastery: computeDeckMasteryPct(matchingDeck),
        hasDeck: Boolean(matchingDeck && matchingDeck.cards.length > 0),
        blocksCount: linkedBlocks,
      };
    });
  }, [exams, studyPlan, scheduleBlocks, flashcardDecks]);

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="cp-glass-card rounded-xl p-5 sm:p-6 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Focus Hours</span>
            <Clock className="w-4 h-4" style={{ color: textAccentColor }} />
          </div>
          <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-white">
            {focusByMode.totalHours.toFixed(1)}h
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {analytics.focusSessions.length} completed sprint
            {analytics.focusSessions.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="cp-glass-card rounded-xl p-5 sm:p-6 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tasks Completed (7d)</span>
            {weeklyStats.diff >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-white">
            {weeklyStats.thisWeek}
          </p>
          <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            vs {weeklyStats.lastWeek} last week ({weeklyStats.diff >= 0 ? "+" : ""}
            {weeklyStats.diff})
          </p>
        </div>

        <div className="cp-glass-card rounded-xl p-5 sm:p-6 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Peak Productivity Hour</span>
            <BarChart3 className="w-4 h-4" style={{ color: textAccentColor }} />
          </div>
          <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-white">
            {peakHour ? formatHourLabel(peakHour.hour) : "—"}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {peakHour
              ? `${peakHour.count} completion${peakHour.count === 1 ? "" : "s"} logged in this window`
              : "Check off tasks to unlock your peak hour"}
          </p>
        </div>
      </div>

      {/* Focus Hours by Mode */}
      <section className="cp-glass-card rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Focus Hours by Mode
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Recorded from completed Focus Sprints across each workspace mode
          </p>
        </div>

        <div className="space-y-3.5">
          {focusByMode.rows.map((row) => {
            const widthPct =
              focusByMode.totalHours === 0
                ? 0
                : Math.max(row.minutes > 0 ? 6 : 0, Math.round((row.minutes / focusByMode.maxMinutes) * 100));
            return (
              <div key={row.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {row.label}
                  </span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    {row.hours.toFixed(1)}h ({row.minutes}m)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${widthPct}%`, backgroundColor: row.accent }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Exam Readiness */}
      <section className="cp-glass-card rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4" style={{ color: textAccentColor }} />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Exam Readiness
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combines study plan progress, scheduled review blocks, and flashcard mastery
            </p>
          </div>
        </div>

        {examReadiness.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
            Add upcoming exams in School &amp; Exams to track readiness automatically.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/[0.06]">
            {examReadiness.map((row) => (
              <div key={row.exam.id} className="py-3.5 space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {row.exam.subject} — {row.exam.examTitle}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                      {row.daysLeft < 0
                        ? "Passed"
                        : row.daysLeft === 0
                          ? "Today"
                          : `In ${row.daysLeft} day${row.daysLeft === 1 ? "" : "s"}`}
                      {row.studyTotal > 0 ? ` · Study ${row.studyDone}/${row.studyTotal}` : ""}
                      {row.hasDeck ? ` · Cards ${row.deckMastery}%` : ""}
                      {` · ${row.blocksCount} block${row.blocksCount === 1 ? "" : "s"}`}
                    </p>
                  </div>
                  <span
                    className="text-sm font-semibold font-mono-tabular shrink-0"
                    style={{
                      color:
                        row.pct >= 75 ? "#22c55e" : row.pct >= 40 ? accentColor : "#f59e0b",
                    }}
                  >
                    {row.pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${row.pct}%`,
                      backgroundColor:
                        row.pct >= 75 ? "#22c55e" : row.pct >= 40 ? accentColor : "#f59e0b",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Achievements & XP Rewards Shop */}
      {momentum && (
        <section className="cp-glass-card rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4" style={{ color: textAccentColor }} />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Achievements &amp; Rewards
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Spend earned XP on Streak Freeze tokens and unlock progress badges
                </p>
              </div>
            </div>
            <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
              {momentum.xp} XP · {momentum.streakFreezeTokens ?? 0} freeze token
              {(momentum.streakFreezeTokens ?? 0) === 1 ? "" : "s"}
            </span>
          </div>

          {/* XP Shop: Streak Freeze */}
          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <Snowflake className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Streak Freeze Token
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Auto-prevents streak loss when you miss one day. You own{" "}
                  <strong className="font-mono-tabular text-slate-800 dark:text-slate-100">
                    {momentum.streakFreezeTokens ?? 0}
                  </strong>
                  .
                </p>
              </div>
            </div>
            {onBuyStreakFreeze && (
              <button
                type="button"
                disabled={momentum.xp < STREAK_FREEZE_COST_XP}
                onClick={onBuyStreakFreeze}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90 disabled:opacity-40 whitespace-nowrap shrink-0"
                style={{ backgroundColor: accentColor }}
              >
                Buy for {STREAK_FREEZE_COST_XP} XP
              </button>
            )}
          </div>

          {/* Achievement Badges Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {computeAchievements(
              momentum,
              examReadiness.reduce((best, r) => Math.max(best, r.pct), 0)
            ).map((badge) => (
              <div
                key={badge.id}
                className={`p-3.5 rounded-xl border transition-colors space-y-2 ${
                  badge.unlocked
                    ? "bg-slate-50 dark:bg-white/[0.045] border-slate-300 dark:border-white/20"
                    : "bg-slate-50/40 dark:bg-white/[0.015] border-slate-200/70 dark:border-white/[0.06] opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {badge.label}
                  </span>
                  {badge.unlocked ? (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-semibold"
                      style={{ color: textAccentColor }}
                    >
                      <Check className="w-3 h-3" />
                      Unlocked
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono-tabular text-slate-400">
                      {badge.progressText}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {badge.description}
                </p>
                <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${badge.unlocked ? 100 : badge.progressPct}%`,
                      backgroundColor: badge.unlocked ? accentColor : "rgba(148,163,184,0.45)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
