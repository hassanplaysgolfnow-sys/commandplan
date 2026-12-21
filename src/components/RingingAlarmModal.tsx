import { AlarmClock, BellOff, Clock } from "lucide-react";
import React from "react";
import { AlarmItem } from "../types";
import { formatTime24To12 } from "../utils/time";

interface RingingAlarmModalProps {
  alarm: AlarmItem | null;
  accentColor: string;
  textAccentColor: string;
  onSnooze: (minutes: number) => void;
  onDismiss: () => void;
}

export const RingingAlarmModal: React.FC<RingingAlarmModalProps> = ({
  alarm,
  accentColor,
  textAccentColor,
  onSnooze,
  onDismiss,
}) => {
  if (!alarm) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ringing-alarm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm p-4 no-print"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.12] rounded-xl p-6 text-center shadow-2xl animate-panel-enter">
        <div
          className="w-12 h-12 rounded-xl mx-auto mb-4 flex items-center justify-center bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]"
          style={{ color: textAccentColor }}
        >
          <AlarmClock className="w-6 h-6" />
        </div>

        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Alarm Ringing · Device Notification Sent
        </p>
        <div className="font-mono-tabular text-4xl font-bold text-slate-900 dark:text-white mt-1.5">
          {formatTime24To12(alarm.time)}
        </div>
        <h3
          id="ringing-alarm-title"
          className="text-lg font-semibold text-slate-800 dark:text-slate-100 mt-2"
        >
          {alarm.label}
        </h3>

        <div className="grid grid-cols-3 gap-2.5 mt-6">
          <button
            type="button"
            onClick={() => onSnooze(5)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Snooze 5m</span>
          </button>

          <button
            type="button"
            onClick={() => onSnooze(10)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Snooze 10m</span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap"
            style={{ backgroundColor: accentColor }}
          >
            <BellOff className="w-3.5 h-3.5" />
            <span>Dismiss</span>
          </button>
        </div>
      </div>
    </div>
  );
};
