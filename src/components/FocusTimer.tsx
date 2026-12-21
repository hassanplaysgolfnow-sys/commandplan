import { Lock, Maximize2, Minimize2, Pause, Play, RotateCcw, Shield, ShieldCheck } from "lucide-react";
import React from "react";
import { AmbientSoundMixer } from "./AmbientSoundMixer";

interface FocusTimerProps {
  accentColor: string;
  textAccentColor: string;
  durationMinutes: number;
  secondsLeft: number;
  running: boolean;
  onSelectDuration: (minutes: number) => void;
  onToggleRun: () => void;
  onReset: () => void;
  distractionFree?: boolean;
  onToggleDistractionFree?: () => void;
  shieldActiveCount?: number;
  shieldActiveNow?: boolean;
  strictLockEnabled?: boolean;
  onOpenFocusShield?: () => void;
}

const PRESET_MINUTES = [25, 45, 60] as const;

export const FocusTimer: React.FC<FocusTimerProps> = ({
  accentColor,
  textAccentColor,
  durationMinutes,
  secondsLeft,
  running,
  onSelectDuration,
  onToggleRun,
  onReset,
  distractionFree = false,
  onToggleDistractionFree,
  shieldActiveCount = 0,
  shieldActiveNow = false,
  strictLockEnabled = false,
  onOpenFocusShield,
}) => {
  const totalSeconds = durationMinutes * 60;
  const elapsedPct =
    totalSeconds > 0 ? Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100) : 0;
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <section
      aria-label="Focus Sprint Timer"
      className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 animate-panel-enter"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Focus Sprint Timer
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Timestamp-locked countdown · Accurate even when tab is backgrounded
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] rounded-lg">
            {PRESET_MINUTES.map((preset) => {
              const active = durationMinutes === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectDuration(preset)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "text-slate-950"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                  style={active ? { backgroundColor: accentColor } : undefined}
                >
                  {preset}m
                </button>
              );
            })}
          </div>

          {onToggleDistractionFree && (
            <button
              type="button"
              onClick={onToggleDistractionFree}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 transition-colors whitespace-nowrap shrink-0"
            >
              {distractionFree ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span>{distractionFree ? "Exit Focus View" : "Distraction-Free"}</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 py-4 border-y border-slate-200 dark:border-white/[0.08]">
        <div className="flex items-baseline gap-4">
          <span
            className="font-mono-tabular text-5xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
            style={running ? { color: textAccentColor } : undefined}
          >
            {mins}:{secs}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {running ? "Running" : secondsLeft === 0 ? "Completed" : "Ready"} · {elapsedPct}%
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg text-slate-950 transition-all duration-150 hover:brightness-105 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            style={{ backgroundColor: accentColor }}
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{running ? "Pause" : secondsLeft === 0 ? "Restart" : "Start"}</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="mt-4 h-2 w-full bg-slate-100 dark:bg-[#090d16] rounded-full overflow-hidden relative">
        <div
          className="h-full transition-all duration-300 relative overflow-hidden"
          style={{ width: `${elapsedPct}%`, backgroundColor: accentColor }}
        >
          {elapsedPct === 100 && (
            <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-progress-shimmer" />
          )}
        </div>
      </div>

      {onOpenFocusShield && (
        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
            {shieldActiveNow ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <Shield className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
            )}
            <span>
              Focus Shield:{" "}
              <strong className="font-semibold text-slate-900 dark:text-white font-mono-tabular">
                {shieldActiveCount}
              </strong>{" "}
              sites guarded
            </span>
            {strictLockEnabled && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                  <Lock className="w-3 h-3" />
                  Strict Lock {running ? "engaged" : "armed"}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenFocusShield}
            className="font-medium hover:underline whitespace-nowrap"
            style={{ color: textAccentColor }}
          >
            Configure Focus Shield
          </button>
        </div>
      )}

      <AmbientSoundMixer accentColor={accentColor} textAccentColor={textAccentColor} />
    </section>
  );
};
