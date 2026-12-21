import {
  Award,
  CheckCircle2,
  Circle,
  Crown,
  Flame,
  RefreshCw,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { ModeConfig, MomentumState } from "../types";
import {
  hasMonthlyStreakFreezeAvailable,
  MEMBER_XP_MULTIPLIER,
} from "../utils/memberPerks";
import {
  computeLevelFromXp,
  getCurrentWeekDates,
  MODE_QUOTES,
} from "../utils/momentumStorage";
import { getTodayIso } from "../utils/time";

interface DailyMotivationCardProps {
  mode: ModeConfig;
  textAccentColor: string;
  momentum: MomentumState;
  justLeveledUp?: boolean;
  allModeTasksComplete?: boolean;
  isSignedInMember?: boolean;
  onOpenPerks?: () => void;
  doneTasksCount?: number;
  totalTasksCount?: number;
  highPriorityDoneCount?: number;
  highPriorityTotalCount?: number;
  studyDoneCount?: number;
}

export const DailyMotivationCard: React.FC<DailyMotivationCardProps> = ({
  mode,
  textAccentColor,
  momentum,
  justLeveledUp = false,
  allModeTasksComplete = false,
  isSignedInMember = false,
  onOpenPerks,
  doneTasksCount = 0,
  totalTasksCount = 0,
  highPriorityDoneCount = 0,
  highPriorityTotalCount = 0,
  studyDoneCount = 0,
}) => {
  const quotes = MODE_QUOTES[mode.id] || MODE_QUOTES.daily;
  const [quoteIdx, setQuoteIdx] = useState<number>(() => {
    const daySeed = new Date().getDate();
    return daySeed % quotes.length;
  });

  useEffect(() => {
    setQuoteIdx((prev) => prev % quotes.length);
  }, [mode.id, quotes.length]);

  const currentQuote = quotes[quoteIdx % quotes.length];
  const { level, xpIntoLevel, xpForNextLevel, pct } = computeLevelFromXp(momentum.xp);
  const weekDays = getCurrentWeekDates();
  const todayIso = getTodayIso();
  const activeDateSet = new Set(momentum.activeDates);
  const freezeReady = hasMonthlyStreakFreezeAvailable(momentum, isSignedInMember);
  const goalKeySet = new Set(momentum.awardedGoalKeys || []);
  const xpMult = isSignedInMember ? MEMBER_XP_MULTIPLIER : 1;
  const calcXp = (base: number) => Math.round(base * xpMult);

  const dailyGoals = [
    {
      label: "3 Tasks Done",
      progress: `${Math.min(doneTasksCount, 3)}/3`,
      done: goalKeySet.has(`goal:daily3:${todayIso}`) || doneTasksCount >= 3,
      xp: calcXp(30),
    },
    {
      label: `${mode.label.split(" ")[0]} 100%`,
      progress: totalTasksCount > 0 ? `${doneTasksCount}/${totalTasksCount}` : "Add task",
      done:
        goalKeySet.has(`goal:mode:${mode.id}:${todayIso}`) ||
        (totalTasksCount > 0 && allModeTasksComplete),
      xp: calcXp(50),
    },
    {
      label: "High-Priority Clear",
      progress:
        highPriorityTotalCount > 0
          ? `${highPriorityDoneCount}/${highPriorityTotalCount}`
          : "None",
      done:
        goalKeySet.has(`goal:high:${mode.id}:${todayIso}`) ||
        (highPriorityTotalCount > 0 && highPriorityDoneCount >= highPriorityTotalCount),
      xp: calcXp(30),
    },
    {
      label: "Study Step",
      progress: `${studyDoneCount} done`,
      done: studyDoneCount > 0 && (momentum.awardedGoalKeys || []).some((k) => k.startsWith("study:")),
      xp: calcXp(20),
    },
  ];

  return (
    <section
      aria-label="Daily Motivation and Momentum"
      className="cp-glass-card cp-glass-hover rounded-xl p-4 sm:p-5 animate-panel-enter"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Left: Mode-tailored quote + cycle button */}
        <div className="lg:col-span-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: textAccentColor }} />
              <span>Daily Motivation · {mode.label}</span>
            </span>

            <button
              type="button"
              onClick={() => setQuoteIdx((prev) => (prev + 1) % quotes.length)}
              title="Next motivational quote"
              aria-label="Cycle motivational quote"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16]/70 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug">
            &ldquo;{currentQuote.quote}&rdquo;
          </p>
        </div>

        {/* Middle: Daily Streak Flame + XP / Level progress */}
        <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col xl:flex-row sm:items-center lg:items-stretch xl:items-center gap-3.5 lg:border-x lg:border-slate-200/80 dark:lg:border-white/[0.08] lg:px-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                momentum.streakDays > 0
                  ? "bg-amber-500/15 border-amber-500/35 text-amber-500"
                  : "bg-slate-100 dark:bg-[#090d16]/70 border-slate-200 dark:border-white/[0.08] text-slate-400"
              }`}
              style={
                momentum.streakDays > 0
                  ? { boxShadow: "0 0 16px -4px rgba(245, 158, 11, 0.55)" }
                  : undefined
              }
            >
              <Flame className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-white leading-tight">
                {momentum.streakDays} {momentum.streakDays === 1 ? "day" : "days"}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Daily Streak</div>
            </div>
          </div>

          <div className={`flex-1 min-w-[140px] space-y-1.5 ${justLeveledUp ? "animate-level-pop" : ""}`}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                <Award className="w-3.5 h-3.5 shrink-0" style={{ color: textAccentColor }} />
                <span>Level {level}</span>
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                {xpIntoLevel}/{xpForNextLevel} XP
              </span>
            </div>
            <div className="h-2 w-full bg-slate-100 dark:bg-[#090d16] rounded-full overflow-hidden border border-slate-200/70 dark:border-white/[0.06]">
              <div
                className="h-full transition-all duration-300 relative overflow-hidden"
                style={{ width: `${Math.max(4, pct)}%`, backgroundColor: mode.accent }}
              >
                {justLeveledUp && (
                  <div
                    className="absolute inset-0 animate-progress-shimmer"
                    style={{
                      background:
                        "linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)",
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Weekly Consistency Mini-Heatmap (Mon–Sun dots) */}
        <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-3">
          <div className="space-y-1.5 w-full lg:w-auto">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Weekly Consistency</span>
              <span className="font-mono-tabular">
                {weekDays.filter((d) => activeDateSet.has(d.iso)).length}/7
              </span>
            </div>
            <div className="flex items-center justify-between lg:justify-start gap-1.5">
              {weekDays.map((day) => {
                const isActive = activeDateSet.has(day.iso);
                const isToday = day.iso === todayIso;
                return (
                  <div key={day.iso} className="flex flex-col items-center gap-1" title={day.iso}>
                    <span
                      className={`w-6 h-6 rounded-md border flex items-center justify-center transition-all ${
                        isActive
                          ? "border-transparent"
                          : isToday
                            ? "border-slate-400 dark:border-white/30 bg-slate-100 dark:bg-[#090d16]"
                            : "border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16]/70"
                      }`}
                      style={
                        isActive
                          ? {
                              backgroundColor: mode.accent,
                              boxShadow: `0 0 12px -4px ${mode.accent}`,
                            }
                          : undefined
                      }
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isActive ? "bg-slate-950" : "bg-slate-400/50 dark:bg-slate-600"
                        }`}
                      />
                    </span>
                    <span
                      className={`text-[10px] font-mono-tabular ${
                        isToday
                          ? "font-semibold text-slate-900 dark:text-white"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {day.label[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Daily Goals & Bonus XP Strip */}
      <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.08] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
            <Target className="w-3.5 h-3.5 shrink-0" style={{ color: textAccentColor }} />
            <span>Goal Bonus XP</span>
          </span>
          <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
            {dailyGoals.filter((g) => g.done).length}/{dailyGoals.length} hit today
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {dailyGoals.map((goal) => (
            <div
              key={goal.label}
              className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-[11px] transition-colors ${
                goal.done
                  ? "bg-emerald-500/10 border-emerald-500/30 text-slate-900 dark:text-white"
                  : "bg-slate-50/80 dark:bg-[#090d16]/60 border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300"
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {goal.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span className="truncate font-medium">{goal.label}</span>
              </span>
              <span
                className={`font-mono-tabular font-semibold shrink-0 ${
                  goal.done ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                +{goal.xp}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {isSignedInMember ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 font-medium" style={{ color: textAccentColor }}>
              <Zap className="w-3 h-3" />
              <span>{MEMBER_XP_MULTIPLIER}× Member XP active</span>
            </span>
            <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Shield className="w-3 h-3 text-emerald-500" />
              <span>{freezeReady ? "Streak Freeze ready (1/1)" : "Streak Freeze used this month"}</span>
            </span>
          </div>
        ) : (
          <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            <Crown className="w-3 h-3" />
            <span>Sign in for 1.25× XP boost, monthly streak freeze &amp; custom themes</span>
          </span>
        )}
        {onOpenPerks && (
          <button
            type="button"
            onClick={onOpenPerks}
            className="font-semibold hover:underline"
            style={{ color: textAccentColor }}
          >
            {isSignedInMember ? "Customize perks" : "View perks"}
          </button>
        )}
      </div>

      {allModeTasksComplete && (
        <div
          className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs animate-panel-enter"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: textAccentColor }}>
            <Trophy className="w-3.5 h-3.5" />
            <span>100% of {mode.label} tasks completed today — outstanding momentum!</span>
          </span>
          <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            Total XP: {momentum.xp}
          </span>
        </div>
      )}
    </section>
  );
};
