import React from "react";
import { MODES, ModeId, TaskItem } from "../types";

interface ModeSwitcherProps {
  activeMode: ModeId;
  onSelectMode: (mode: ModeId) => void;
  tasks: TaskItem[];
  resolvedTheme: "dark" | "light";
}

export const ModeSwitcher: React.FC<ModeSwitcherProps> = ({
  activeMode,
  onSelectMode,
  tasks,
  resolvedTheme,
}) => {
  return (
    <nav
      aria-label="Workspace modes"
      className="cp-glass-card cp-glass-hover rounded-xl p-1.5"
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
        {MODES.map((mode) => {
          const isActive = mode.id === activeMode;
          const modeTasks = tasks.filter((t) => t.mode === mode.id);
          const openCount = modeTasks.filter((t) => !t.done).length;
          const activeLabelColor = resolvedTheme === "dark" ? mode.accent : mode.lightAccent;

          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => onSelectMode(mode.id)}
              className={`group text-left px-3 py-2.5 rounded-lg border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                isActive
                  ? "bg-slate-50 dark:bg-[#090d16]/90 text-slate-900 dark:text-white shadow-xs"
                  : "bg-transparent border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-white"
              }`}
              style={{
                borderColor: isActive ? activeLabelColor : undefined,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs sm:text-sm font-semibold whitespace-nowrap truncate"
                  style={{ color: isActive ? activeLabelColor : undefined }}
                >
                  {mode.label}
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  {openCount} open
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {mode.subtitle}
              </p>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
