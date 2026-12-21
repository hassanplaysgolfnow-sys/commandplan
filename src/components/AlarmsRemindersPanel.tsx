import { AlarmClock, BellRing, Music, Plus, Trash2 } from "lucide-react";
import React, { useState } from "react";
import {
  AlarmItem,
  BUILT_IN_SOUNDS,
  DAYS_OF_WEEK,
  DayOfWeek,
  ReminderItem,
  SoundSettings,
} from "../types";
import {
  addMinutesToNow,
  formatTime24To12,
  generateId,
  getTodayIso,
  parseLocalDateTimeMs,
} from "../utils/time";

interface AlarmsRemindersPanelProps {
  accentColor: string;
  textAccentColor: string;
  alarms: AlarmItem[];
  reminders: ReminderItem[];
  soundSettings: SoundSettings;
  onOpenSoundSettings: () => void;
  onAddAlarm: (alarm: AlarmItem) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onAddReminder: (reminder: ReminderItem) => void;
  onDeleteReminder: (id: string) => void;
}

export const AlarmsRemindersPanel: React.FC<AlarmsRemindersPanelProps> = ({
  accentColor,
  textAccentColor,
  alarms,
  reminders,
  soundSettings,
  onOpenSoundSettings,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onAddReminder,
  onDeleteReminder,
}) => {
  const [tab, setTab] = useState<"alarms" | "reminders">("alarms");

  const [alarmTime, setAlarmTime] = useState("07:00");
  const [alarmLabel, setAlarmLabel] = useState("");
  const [alarmDays, setAlarmDays] = useState<DayOfWeek[]>([...DAYS_OF_WEEK]);
  const [alarmSoundId, setAlarmSoundId] = useState<string>(soundSettings.alarmSoundId);

  const [remTime, setRemTime] = useState(() => addMinutesToNow(15).targetTime);
  const [remLabel, setRemLabel] = useState("");

  const soundOptions = [
    ...BUILT_IN_SOUNDS.map((s) => ({ id: s.id, label: s.name })),
    ...soundSettings.customTracks.map((t) => ({ id: `custom:${t.id}`, label: `${t.name} (Custom)` })),
  ];

  const getSoundLabel = (id?: string) => {
    const target = id || soundSettings.alarmSoundId;
    return soundOptions.find((o) => o.id === target)?.label || "Urgent Alarm";
  };

  const toggleDay = (day: DayOfWeek) => {
    setAlarmDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleAddAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alarmTime) return;
    onAddAlarm({
      id: generateId(),
      time: alarmTime,
      label: alarmLabel.trim() || "Alarm",
      days: alarmDays.length > 0 ? alarmDays : [...DAYS_OF_WEEK],
      enabled: true,
      soundId: alarmSoundId,
    });
    setAlarmLabel("");
  };

  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTime) return;
    const todayIso = getTodayIso();
    const ts = parseLocalDateTimeMs(todayIso, remTime);
    onAddReminder({
      id: generateId(),
      targetTime: remTime,
      targetDate: todayIso,
      targetTimestamp: Number.isNaN(ts) ? undefined : ts,
      label: remLabel.trim() || "Timed Reminder",
      triggered: false,
    });
    setRemLabel("");
  };

  const handlePresetReminder = (minutes: number) => {
    const { targetTime, targetDate, targetTimestamp } = addMinutesToNow(minutes);
    onAddReminder({
      id: generateId(),
      targetTime,
      targetDate,
      targetTimestamp,
      label: remLabel.trim() || `${minutes === 60 ? "1 hour" : `${minutes}m`} check-in`,
      triggered: false,
    });
    setRemLabel("");
  };

  return (
    <section
      aria-label="Alarms and Timed Reminders"
      className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 animate-panel-enter"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          {tab === "alarms" ? (
            <AlarmClock className="w-5 h-5" style={{ color: textAccentColor }} />
          ) : (
            <BellRing className="w-5 h-5" style={{ color: textAccentColor }} />
          )}
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Alarms &amp; Reminders
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSoundSettings}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 transition-colors whitespace-nowrap"
          >
            <Music className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
            <span>Sounds</span>
          </button>

          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] rounded-lg">
            <button
              type="button"
              onClick={() => setTab("alarms")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === "alarms"
                  ? "text-slate-950 font-semibold"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
              style={tab === "alarms" ? { backgroundColor: accentColor } : undefined}
            >
              Alarms ({alarms.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("reminders")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === "reminders"
                  ? "text-slate-950 font-semibold"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
              style={tab === "reminders" ? { backgroundColor: accentColor } : undefined}
            >
              Reminders ({reminders.filter((r) => !r.triggered).length})
            </button>
          </div>
        </div>
      </div>

      {tab === "alarms" ? (
        <div className="space-y-4">
          <form onSubmit={handleAddAlarm} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="time"
                value={alarmTime}
                onChange={(e) => setAlarmTime(e.target.value)}
                aria-label="Alarm time"
                className="sm:col-span-3 px-3 py-2 text-sm font-mono-tabular rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={alarmLabel}
                onChange={(e) => setAlarmLabel(e.target.value)}
                placeholder="Alarm label (e.g. Morning Review)"
                className="sm:col-span-4 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              <select
                value={alarmSoundId}
                onChange={(e) => setAlarmSoundId(e.target.value)}
                aria-label="Alarm sound"
                className="sm:col-span-3 px-2.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-800 dark:text-slate-200"
              >
                {soundOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg text-slate-950 whitespace-nowrap hover:brightness-105 transition-all"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-4 h-4" />
                <span>Set</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAlarmDays([...DAYS_OF_WEEK])}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  alarmDays.length === 7
                    ? "bg-slate-200 dark:bg-white/[0.08] border-slate-400 dark:border-white/25 text-slate-900 dark:text-white"
                    : "bg-slate-50 dark:bg-[#090d16] border-slate-200 dark:border-white/[0.06] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Every Day
              </button>
              {DAYS_OF_WEEK.map((d) => {
                const active = alarmDays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDay(d)}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                      active
                        ? "bg-slate-200 dark:bg-white/[0.08] border-slate-300 dark:border-white/20 text-slate-900 dark:text-white"
                        : "bg-slate-50 dark:bg-[#090d16] border-slate-200 dark:border-white/[0.06] text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </form>

          {alarms.length === 0 ? (
            <div className="py-6 text-center border-t border-slate-200 dark:border-white/[0.08] space-y-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No alarms set. Add a custom alarm above or add a quick morning alarm.
              </p>
              <button
                type="button"
                onClick={() =>
                  onAddAlarm({
                    id: generateId(),
                    time: "07:00",
                    label: "Morning Study Wakeup",
                    days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
                    enabled: true,
                    soundId: soundSettings.alarmSoundId,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>Add 7:00 AM Weekday Alarm</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/[0.06] border-t border-slate-200 dark:border-white/[0.08]">
              {alarms.map((alarm) => {
                const daysLabel =
                  alarm.days.length === 7 ? "Every Day" : alarm.days.join(", ");
                return (
                  <li key={alarm.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                          {formatTime24To12(alarm.time)}
                        </span>
                        <span className="text-sm text-slate-700 dark:text-slate-300 truncate">
                          {alarm.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {daysLabel} · {getSoundLabel(alarm.soundId)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={alarm.enabled}
                        onClick={() => onToggleAlarm(alarm.id)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                          alarm.enabled
                            ? "text-slate-950 border-transparent"
                            : "bg-slate-100 dark:bg-[#090d16] border-slate-300 dark:border-white/[0.08] text-slate-500 dark:text-slate-400"
                        }`}
                        style={alarm.enabled ? { backgroundColor: accentColor } : undefined}
                      >
                        {alarm.enabled ? "On" : "Off"}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteAlarm(alarm.id)}
                        aria-label={`Delete alarm ${alarm.label}`}
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form onSubmit={handleAddReminder} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                aria-label="Reminder time"
                className="sm:col-span-3 px-3 py-2 text-sm font-mono-tabular rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={remLabel}
                onChange={(e) => setRemLabel(e.target.value)}
                placeholder="Reminder note (e.g. Join study group)"
                className="sm:col-span-6 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg text-slate-950 whitespace-nowrap hover:brightness-105 transition-all"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-4 h-4" />
                <span>Add Reminder</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">Quick presets:</span>
              {[
                { label: "In 15m", mins: 15 },
                { label: "In 30m", mins: 30 },
                { label: "In 1h", mins: 60 },
              ].map((preset) => (
                <button
                  key={preset.mins}
                  type="button"
                  onClick={() => handlePresetReminder(preset.mins)}
                  className="px-3 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </form>

          {reminders.length === 0 ? (
            <div className="py-6 text-center border-t border-slate-200 dark:border-white/[0.08] space-y-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No reminders scheduled. Pick a time above or trigger a 15-minute reminder.
              </p>
              <button
                type="button"
                onClick={() => handlePresetReminder(15)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors"
              >
                <BellRing className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>Set 15m Check-In</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/[0.06] border-t border-slate-200 dark:border-white/[0.08]">
              {reminders.map((rem) => (
                <li key={rem.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono-tabular text-base font-semibold text-slate-900 dark:text-white">
                        {formatTime24To12(rem.targetTime)}
                      </span>
                      <span
                        className={`text-sm truncate ${
                          rem.triggered
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {rem.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                      {rem.targetDate} · {rem.triggered ? "Completed" : "Scheduled"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteReminder(rem.id)}
                    aria-label={`Delete reminder ${rem.label}`}
                    className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
