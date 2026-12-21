import { Crown, Flame, RefreshCw, Sun } from "lucide-react";
import React, { useEffect, useState } from "react";
import { ModeConfig, MomentumState } from "../types";
import {
  computeLevelFromXp,
  getCurrentWeekDates,
  MODE_QUOTES,
} from "../utils/momentumStorage";
import { getTodayIso } from "../utils/time";

interface DashboardGreetingStripProps {
  displayName: string;
  mode: ModeConfig;
  momentum: MomentumState;
  justLeveledUp?: boolean;
  allModeTasksComplete?: boolean;
  isSignedInMember?: boolean;
  onOpenPerks: () => void;
  onStartMyDay?: () => void;
  roleVersionLabel?: string;
}

export const DashboardGreetingStrip: React.FC<DashboardGreetingStripProps> = ({
  displayName,
  mode,
  momentum,
  justLeveledUp = false,
  allModeTasksComplete = false,
  isSignedInMember = false,
  onOpenPerks,
  onStartMyDay,
  roleVersionLabel,
}) => {
  const quotes = MODE_QUOTES[mode.id] || MODE_QUOTES.daily;
  const [quoteIdx, setQuoteIdx] = useState<number>(() => new Date().getDate() % quotes.length);

  useEffect(() => {
    setQuoteIdx((prev) => prev % quotes.length);
  }, [mode.id, quotes.length]);

  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour >= 5 && hour < 12
      ? "Good morning"
      : hour >= 12 && hour < 18
        ? "Good afternoon"
        : "Lock in tonight";
  const firstName = (displayName || "Friend").trim().split(/\s+/)[0];
  const dateLabel = now.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const currentQuote = quotes[quoteIdx % quotes.length];
  const { level, xpIntoLevel, xpForNextLevel, pct } = computeLevelFromXp(momentum.xp);
  const weekDays = getCurrentWeekDates();
  const todayIso = getTodayIso();
  const activeDates = new Set(momentum.activeDates);

  return (
    <section
      aria-label="Greeting and Daily Momentum"
      className="cp-glass-card rounded-xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {dateLabel}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{mode.label}</span>
            {roleVersionLabel && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{roleVersionLabel}</span>
              </>
            )}
          </p>
          <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 dark:text-white leading-tight">
            {greeting}, {firstName}
          </h1>
        </div>

        {/* Compact Daily Streak & XP Progress Strip */}
        <div
          className={`flex flex-wrap sm:flex-nowrap items-center gap-5 shrink-0 ${
            justLeveledUp ? "animate-level-pop" : ""
          }`}
        >
          <div className="flex items-center gap-2 shrink-0">
            <Flame
              className={`w-4 h-4 shrink-0 ${
                momentum.streakDays > 0
                  ? "text-amber-500"
                  : "text-slate-400 dark:text-slate-500"
              }`}
            />
            <span className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
              {momentum.streakDays}d
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              streak
            </span>
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-white/[0.08]" aria-hidden="true" />

          <div className="w-40 sm:w-44 space-y-1.5 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Level {level}
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                {xpIntoLevel}/{xpForNextLevel} XP
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.max(4, pct)}%`, backgroundColor: mode.accent }}
              />
            </div>
          </div>

          <div className="hidden xl:flex items-center gap-1 shrink-0" title="Weekly consistency (Mon–Sun)">
            {weekDays.map((day) => {
              const active = activeDates.has(day.iso);
              const isToday = day.iso === todayIso;
              return (
                <span
                  key={day.iso}
                  title={`${day.label} (${day.iso})`}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    active
                      ? "bg-slate-800 dark:bg-slate-100"
                      : isToday
                        ? "bg-slate-400 dark:bg-slate-500"
                        : "bg-slate-200 dark:bg-white/[0.09]"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Quiet hairline footer row with rotating quote + perks shortcut */}
      <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {allModeTasksComplete
              ? `All ${mode.label} tasks completed today — ${momentum.xp} total XP.`
              : `“${currentQuote.quote}”`}
          </p>
          {!allModeTasksComplete && (
            <button
              type="button"
              onClick={() => setQuoteIdx((prev) => (prev + 1) % quotes.length)}
              aria-label="Next quote"
              title="Next quote"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {onStartMyDay && (
            <button
              type="button"
              onClick={onStartMyDay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: mode.accent }}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Start My Day</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPerks}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{isSignedInMember ? "Member perks" : "Unlock perks"}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
