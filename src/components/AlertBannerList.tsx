import { BellRing, X } from "lucide-react";
import React from "react";
import { AlertBanner } from "../types";

interface AlertBannerListProps {
  alerts: AlertBanner[];
  onDismiss: (id: string) => void;
  resolvedTheme: "dark" | "light";
}

const LIGHT_ACCENT_MAP: Record<string, string> = {
  "#38bdf8": "#0284c7",
  "#a855f7": "#7e22ce",
  "#22c55e": "#15803d",
  "#f59e0b": "#b45309",
  "#f43f5e": "#be123c",
};

export const AlertBannerList: React.FC<AlertBannerListProps> = ({
  alerts,
  onDismiss,
  resolvedTheme,
}) => {
  if (alerts.length === 0) return null;

  return (
    <div aria-live="polite" className="fixed bottom-16 lg:bottom-4 right-4 z-40 flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0 no-print">
      {alerts.map((alert) => {
        const displayAccent =
          resolvedTheme === "light"
            ? LIGHT_ACCENT_MAP[alert.accent.toLowerCase()] || alert.accent
            : alert.accent;

        return (
          <div
            key={alert.id}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.1] rounded-xl p-4 shadow-xl flex items-start justify-between gap-3 animate-panel-enter"
            style={{ borderColor: displayAccent }}
          >
            <div className="flex items-start gap-3 min-w-0">
              <BellRing className="w-4 h-4 mt-0.5 shrink-0" style={{ color: displayAccent }} />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{alert.title}</p>
                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">{alert.timestamp}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 break-words">{alert.message}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(alert.id)}
              aria-label="Dismiss alert"
              className="text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
