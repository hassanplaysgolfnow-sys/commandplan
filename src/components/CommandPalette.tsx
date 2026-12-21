import {
  AlarmClock,
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  ClipboardList,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Monitor,
  Music,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { MODES, ModeId, NavSection } from "../types";
import { parseMagicInput } from "../utils/magicParser";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  keywords: string;
  onExecute: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  accentColor: string;
  textAccentColor: string;
  activeMode: ModeId;
  muted: boolean;
  onSelectMode: (mode: ModeId) => void;
  onSelectSection: (section: NavSection) => void;
  onQuickAddTask: (title: string) => void;
  onQuickAddMagicTask?: (payload: {
    title: string;
    priority: "High" | "Normal";
    mode?: ModeId;
    tag?: string;
  }) => void;
  onQuickAddExam?: (payload: {
    subject: string;
    examTitle: string;
    date: string;
    time: string;
  }) => void;
  onQuickReminder: (minutes: number, label?: string) => void;
  onStartFocusSprint: (minutes: number) => void;
  onToggleMute: () => void;
  onOpenSoundSettings: () => void;
  onOpenExportSchedule: () => void;
  onOpenShieldExtension?: () => void;
  onOpenWindowsDownload?: () => void;
  onOpenTestStudio?: () => void;
  onOpenRoleSetup?: () => void;
  onTestAlert: () => void;
  onAskAiCoach: (promptText?: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  accentColor,
  textAccentColor,
  activeMode,
  muted,
  onSelectMode,
  onSelectSection,
  onQuickAddTask,
  onQuickAddMagicTask,
  onQuickAddExam,
  onQuickReminder,
  onStartFocusSprint,
  onToggleMute,
  onOpenSoundSettings,
  onOpenExportSchedule,
  onOpenShieldExtension,
  onOpenWindowsDownload,
  onOpenTestStudio,
  onOpenRoleSetup,
  onTestAlert,
  onAskAiCoach,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [open]);

  const trimmed = query.trim();
  const parsed = useMemo(() => (trimmed ? parseMagicInput(trimmed) : null), [trimmed]);

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    if (trimmed && parsed) {
      const targetModeLabel =
        MODES.find((m) => m.id === (parsed.mode || activeMode))?.label || "Current Mode";

      if (parsed.intent === "focus") {
        const mins = parsed.durationMinutes || 25;
        items.push({
          id: "dynamic-magic-focus",
          group: "Magic Input",
          label: `Start ${mins}-min Focus Sprint`,
          hint: "Focus Timer",
          icon: <Timer className="w-4 h-4" style={{ color: textAccentColor }} />,
          keywords: `focus sprint ${trimmed}`,
          onExecute: () => {
            onStartFocusSprint(mins);
            onClose();
          },
        });
      } else if (parsed.intent === "exam" && onQuickAddExam) {
        const dateVal = parsed.dateIso || new Date().toISOString().slice(0, 10);
        items.push({
          id: "dynamic-magic-exam",
          group: "Magic Input",
          label: `Add exam: "${parsed.title}"`,
          hint: `${parsed.dateLabel || dateVal}${parsed.timeLabel ? ` · ${parsed.timeLabel}` : ""}`,
          icon: <GraduationCap className="w-4 h-4" style={{ color: textAccentColor }} />,
          keywords: `exam add ${trimmed}`,
          onExecute: () => {
            onQuickAddExam({
              subject: parsed.title,
              examTitle: "Exam",
              date: dateVal,
              time: parsed.time24 || "09:00",
            });
            onClose();
          },
        });
      } else {
        items.push({
          id: "dynamic-add-task",
          group: "Magic Input",
          label: `Add task: "${parsed.title}"`,
          hint: `${targetModeLabel}${parsed.priority === "High" ? " · High" : ""}${parsed.dateLabel ? ` · ${parsed.dateLabel}` : ""}`,
          icon: <Plus className="w-4 h-4" style={{ color: textAccentColor }} />,
          keywords: `add task create todo ${trimmed}`,
          onExecute: () => {
            if (onQuickAddMagicTask) {
              onQuickAddMagicTask({
                title: parsed.title,
                priority: parsed.priority,
                mode: parsed.mode,
                tag: parsed.dateLabel
                  ? `${parsed.dateLabel}${parsed.timeLabel ? ` ${parsed.timeLabel}` : ""}`
                  : parsed.timeLabel,
              });
            } else {
              onQuickAddTask(trimmed);
            }
            onClose();
          },
        });
      }

      items.push({
        id: "dynamic-ask-ai",
        group: "Create & Ask",
        label: `Ask AI: "${trimmed}"`,
        hint: "AI Coach",
        icon: <Sparkles className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: `ask gemini ai coach ${trimmed}`,
        onExecute: () => {
          onAskAiCoach(trimmed);
          onClose();
        },
      });

      items.push({
        id: "dynamic-rem-15",
        group: "Create & Ask",
        label: `Remind me in 15m: "${trimmed}"`,
        hint: "Timed Reminder",
        icon: <AlarmClock className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: `remind 15m reminder ${trimmed}`,
        onExecute: () => {
          onQuickReminder(15, trimmed);
          onClose();
        },
      });
    }

    const staticItems: CommandItem[] = [
      // Quick Actions
      {
        id: "act-rem-15",
        group: "Quick Actions",
        label: "Set 15-minute reminder",
        hint: "Timer Alert",
        icon: <AlarmClock className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: "reminder 15m 15 minutes timer",
        onExecute: () => {
          onQuickReminder(15);
          onClose();
        },
      },
      {
        id: "act-rem-30",
        group: "Quick Actions",
        label: "Set 30-minute reminder",
        hint: "Timer Alert",
        icon: <AlarmClock className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: "reminder 30m 30 minutes timer",
        onExecute: () => {
          onQuickReminder(30);
          onClose();
        },
      },
      {
        id: "act-focus-25",
        group: "Quick Actions",
        label: "Start 25m Focus Sprint",
        hint: "Deep Work",
        icon: <Timer className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: "focus sprint 25m pomodoro start timer",
        onExecute: () => {
          onStartFocusSprint(25);
          onClose();
        },
      },
      {
        id: "act-mute",
        group: "Quick Actions",
        label: muted ? "Unmute alert sounds" : "Mute alert sounds",
        hint: muted ? "Currently Muted" : "Currently On",
        icon: muted ? (
          <Volume2 className="w-4 h-4 text-emerald-500" />
        ) : (
          <VolumeX className="w-4 h-4 text-rose-500" />
        ),
        keywords: "mute unmute sound volume audio silent",
        onExecute: () => {
          onToggleMute();
          onClose();
        },
      },
      {
        id: "act-ai",
        group: "Quick Actions",
        label: "Open Gemini AI Study Coach",
        hint: "AI Assistant",
        icon: <Sparkles className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: "gemini ai coach study guide auto schedule",
        onExecute: () => {
          onAskAiCoach();
          onClose();
        },
      },
      {
        id: "act-test-notif",
        group: "Quick Actions",
        label: "Test Laptop Notification & Chime",
        hint: "OS Alert",
        icon: <BellRing className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: "test notification alert chime sound laptop",
        onExecute: () => {
          onTestAlert();
          onClose();
        },
      },
      {
        id: "act-settings",
        group: "Quick Actions",
        label: "Open Sound Settings & JSON Backup",
        hint: "Settings",
        icon: <Music className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: "sound settings backup restore export json audio",
        onExecute: () => {
          onOpenSoundSettings();
          onClose();
        },
      },
      {
        id: "act-export",
        group: "Quick Actions",
        label: "Export Weekly Schedule / Printable PDF",
        hint: ".ics & PDF",
        icon: <Download className="w-4 h-4" style={{ color: textAccentColor }} />,
        keywords: "export pdf print calendar ics schedule",
        onExecute: () => {
          onOpenExportSchedule();
          onClose();
        },
      },
      // Switch Modes
      ...MODES.map((m) => ({
        id: `mode-${m.id}`,
        group: "Switch Mode",
        label: `Switch to ${m.label}`,
        hint: m.id === activeMode ? "Active" : "Mode",
        icon: (
          <span
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: m.accent }}
            aria-hidden="true"
          />
        ),
        keywords: `mode switch ${m.label} ${m.subtitle}`,
        onExecute: () => {
          onSelectMode(m.id);
          onClose();
        },
      })),
      // Navigate Sections
      {
        id: "nav-dashboard",
        group: "Navigate",
        label: "Go to Dashboard",
        hint: "Overview",
        icon: <LayoutDashboard className="w-4 h-4" />,
        keywords: "dashboard home overview",
        onExecute: () => {
          onSelectSection("dashboard");
          onClose();
        },
      },
      {
        id: "nav-checklist",
        group: "Navigate",
        label: "Go to Daily Checklist",
        hint: "Tasks",
        icon: <CheckSquare className="w-4 h-4" />,
        keywords: "checklist tasks todo",
        onExecute: () => {
          onSelectSection("checklist");
          onClose();
        },
      },
      {
        id: "nav-notes",
        group: "Navigate",
        label: "Go to Brain Dump / Notes",
        hint: "Scratchpad & Flashcards",
        icon: <FileText className="w-4 h-4" />,
        keywords: "notes brain dump scratchpad flashcards photos",
        onExecute: () => {
          onSelectSection("notes");
          onClose();
        },
      },
      {
        id: "nav-schedule",
        group: "Navigate",
        label: "Go to Daily Schedule",
        hint: "Time-Blocker",
        icon: <CalendarRange className="w-4 h-4" />,
        keywords: "schedule timeline time block",
        onExecute: () => {
          onSelectSection("schedule");
          onClose();
        },
      },
      {
        id: "nav-calendar",
        group: "Navigate",
        label: "Go to Year Calendar",
        hint: "12 Months",
        icon: <CalendarDays className="w-4 h-4" />,
        keywords: "year calendar annual 12 months dates holidays events overview",
        onExecute: () => {
          onSelectSection("calendar");
          onClose();
        },
      },
      {
        id: "nav-goals",
        group: "Navigate",
        label: "Go to Goals & Achievements",
        hint: "Milestones & XP",
        icon: <Target className="w-4 h-4" />,
        keywords: "goals achievements milestones targets xp progress fitness study life",
        onExecute: () => {
          onSelectSection("goals");
          onClose();
        },
      },
      {
        id: "nav-school",
        group: "Navigate",
        label: "Go to School & Exams Hub",
        hint: "Timetable & AI",
        icon: <GraduationCap className="w-4 h-4" />,
        keywords: "school exams timetable study plan importer",
        onExecute: () => {
          onSelectSection("school");
          onClose();
        },
      },
      {
        id: "nav-alarms",
        group: "Navigate",
        label: "Go to Alarms & Reminders",
        hint: "Alerts",
        icon: <AlarmClock className="w-4 h-4" />,
        keywords: "alarms reminders clock",
        onExecute: () => {
          onSelectSection("alarms");
          onClose();
        },
      },
      {
        id: "nav-focus",
        group: "Navigate",
        label: "Go to Focus Sprint",
        hint: "Timer",
        icon: <Timer className="w-4 h-4" />,
        keywords: "focus sprint timer countdown",
        onExecute: () => {
          onSelectSection("focus");
          onClose();
        },
      },
      {
        id: "nav-shield",
        group: "Navigate",
        label: "Go to Focus Shield & Website Blocker",
        hint: "Blocklist",
        icon: <ShieldCheck className="w-4 h-4" />,
        keywords: "focus shield website blocker reddit discord youtube strict lock extension",
        onExecute: () => {
          onSelectSection("shield");
          onClose();
        },
      },
      {
        id: "nav-analytics",
        group: "Navigate",
        label: "Go to Analytics & Insights",
        hint: "Focus Hours & Readiness",
        icon: <BarChart3 className="w-4 h-4" />,
        keywords: "analytics insights stats charts focus hours peak productivity exam readiness",
        onExecute: () => {
          onSelectSection("analytics");
          onClose();
        },
      },
      ...(onOpenShieldExtension
        ? [
            {
              id: "act-shield-ext",
              group: "Quick Actions",
              label: "Download Focus Shield Browser Extension",
              hint: "Chrome / Edge",
              icon: <ShieldCheck className="w-4 h-4" style={{ color: textAccentColor }} />,
              keywords: "download chrome edge extension focus shield website blocker zip",
              onExecute: () => {
                onOpenShieldExtension();
                onClose();
              },
            },
          ]
        : []),
      ...(onOpenWindowsDownload
        ? [
            {
              id: "act-windows-download",
              group: "Quick Actions",
              label: "Download CommandPlan for Windows",
              hint: "Desktop App",
              icon: <Monitor className="w-4 h-4" style={{ color: textAccentColor }} />,
              keywords: "download windows desktop install exe app shortcut taskbar pc zip",
              onExecute: () => {
                onOpenWindowsDownload();
                onClose();
              },
            },
          ]
        : []),
      ...(onOpenTestStudio
        ? [
            {
              id: "act-test-studio",
              group: "Quick Actions",
              label: "Create Printable Quiz / Specialized Test",
              hint: "AI Test Studio",
              icon: <ClipboardList className="w-4 h-4" style={{ color: textAccentColor }} />,
              keywords: "quiz test printable pdf exam review flashcards generate ai practice",
              onExecute: () => {
                onOpenTestStudio();
                onClose();
              },
            },
          ]
        : []),
      ...(onOpenRoleSetup
        ? [
            {
              id: "act-role-setup",
              group: "Quick Actions",
              label: "Change Role, Version & Theme Pack",
              hint: "Onboarding",
              icon: <Sparkles className="w-4 h-4" style={{ color: textAccentColor }} />,
              keywords: "role student tutor worker onboarding theme pack preset setup",
              onExecute: () => {
                onOpenRoleSetup();
                onClose();
              },
            },
          ]
        : []),
    ];

    if (!trimmed) return staticItems;

    const lower = trimmed.toLowerCase();
    const matchedStatic = staticItems.filter(
      (item) =>
        item.label.toLowerCase().includes(lower) ||
        item.keywords.toLowerCase().includes(lower)
    );
    return [...items, ...matchedStatic];
  }, [
    trimmed,
    parsed,
    activeMode,
    muted,
    textAccentColor,
    onQuickAddTask,
    onQuickAddMagicTask,
    onQuickAddExam,
    onAskAiCoach,
    onQuickReminder,
    onStartFocusSprint,
    onToggleMute,
    onOpenSoundSettings,
    onOpenExportSchedule,
    onOpenShieldExtension,
    onOpenWindowsDownload,
    onOpenTestStudio,
    onOpenRoleSetup,
    onTestAlert,
    onSelectMode,
    onSelectSection,
    onClose,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, commands.length]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (commands.length === 0 ? 0 : (i + 1) % commands.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) =>
        commands.length === 0 ? 0 : (i - 1 + commands.length) % commands.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = commands[selectedIndex];
      if (target) target.onExecute();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.1] rounded-xl overflow-hidden shadow-2xl animate-panel-enter">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-white/[0.08]">
          <Search className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a mode, add a task, set a reminder, or ask Gemini AI..."
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {parsed && parsed.hasTokens && (
          <div className="px-4 py-2 border-b border-slate-200 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02] flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
            <span className="font-sans font-semibold uppercase tracking-wider text-[10px]" style={{ color: textAccentColor }}>
              {parsed.intent === "focus" ? "Focus Sprint" : parsed.intent === "exam" ? "Exam" : "Task"}
            </span>
            <span>·</span>
            <span className="font-sans font-medium text-slate-900 dark:text-white truncate max-w-[200px]">
              {parsed.title}
            </span>
            {parsed.mode && (
              <>
                <span>·</span>
                <span className="font-sans capitalize">{parsed.mode}</span>
              </>
            )}
            {parsed.dateLabel && (
              <>
                <span>·</span>
                <span>{parsed.dateLabel}</span>
              </>
            )}
            {parsed.timeLabel && (
              <>
                <span>·</span>
                <span>{parsed.timeLabel}</span>
              </>
            )}
            {parsed.durationMinutes && (
              <>
                <span>·</span>
                <span>{parsed.durationMinutes}m</span>
              </>
            )}
            {parsed.priority === "High" && (
              <>
                <span>·</span>
                <span className="font-sans font-semibold text-rose-400">High</span>
              </>
            )}
          </div>
        )}

        <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
          {commands.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching commands.
            </p>
          ) : (
            commands.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const prevGroup = idx > 0 ? commands[idx - 1].group : null;
              const showGroup = item.group !== prevGroup;

              return (
                <React.Fragment key={item.id}>
                  {showGroup && (
                    <div className="px-3 pt-2 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={item.onExecute}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-slate-100 dark:bg-white/[0.08] text-slate-900 dark:text-white"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0 flex items-center justify-center w-5">
                        {item.icon}
                      </span>
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                      {item.hint && <span>{item.hint}</span>}
                      {isSelected && (
                        <ArrowRight className="w-3 h-3" style={{ color: accentColor }} />
                      )}
                    </span>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16]/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
          <span>↑↓ navigate · Enter run</span>
          <span>Esc close</span>
        </div>
      </div>
    </div>
  );
};
