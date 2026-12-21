import {
  CheckCircle2,
  Download,
  HardDriveDownload,
  Music,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import React, { useRef, useState } from "react";
import {
  BUILT_IN_SOUNDS,
  CustomAudioMeta,
  DEFAULT_SOUND_SETTINGS,
  FlashcardDeck,
  FocusAnalyticsState,
  GeneratedTest,
  GoalItem,
  ModeId,
  MomentumState,
  SoundSettings,
  UserWorkspaceData,
  YearCalendarEvent,
} from "../types";
import { playAlertSound } from "../utils/audio";
import { deleteCustomAudioBlob, saveCustomAudioBlob } from "../utils/soundStorage";
import { generateId, getTodayIso } from "../utils/time";
import { PWAInstallState } from "../hooks/usePWAInstall";
import { DesktopInstallButton } from "./PWAControls";

export interface FullBackupExtras {
  flashcardDecks?: FlashcardDeck[];
  momentum?: MomentumState;
  analytics?: FocusAnalyticsState;
  yearEvents?: YearCalendarEvent[];
  goals?: GoalItem[];
  savedTests?: GeneratedTest[];
}

interface SoundSettingsModalProps {
  open: boolean;
  onClose: () => void;
  accentColor: string;
  textAccentColor: string;
  settings: SoundSettings;
  onChange: (next: SoundSettings) => void;
  workspace: UserWorkspaceData;
  onRestoreWorkspace: (next: UserWorkspaceData, extras?: FullBackupExtras) => void;
  backupExtras?: FullBackupExtras;
  pwa?: PWAInstallState;
  onOpenWindowsGuide?: () => void;
}

interface PendingRestorePreview {
  data: UserWorkspaceData;
  extras: FullBackupExtras;
  exportedAt?: string;
  version: number;
  counts: {
    tasks: number;
    classes: number;
    exams: number;
    studyPlan: number;
    blocks: number;
    alarms: number;
    reminders: number;
    flashcardDecks: number;
    xp: number;
    analyticsSessions: number;
    savedTests: number;
  };
}

function validateAndNormalizeWorkspace(raw: unknown): UserWorkspaceData {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid backup format.");
  }
  const obj = raw as Record<string, unknown>;
  const candidate = (
    obj.workspace && typeof obj.workspace === "object" ? obj.workspace : obj
  ) as Partial<UserWorkspaceData>;

  if (!Array.isArray(candidate.tasks) && !Array.isArray(candidate.schoolClasses) && !Array.isArray(candidate.alarms)) {
    throw new Error("Backup file does not contain CommandPlan workspace data.");
  }

  const validModes = new Set<ModeId>(["daily", "school", "fitness", "projects", "focus"]);
  const activeMode: ModeId =
    typeof candidate.activeMode === "string" && validModes.has(candidate.activeMode as ModeId)
      ? (candidate.activeMode as ModeId)
      : "daily";

  return {
    activeMode,
    tasks: Array.isArray(candidate.tasks) ? candidate.tasks : [],
    schoolClasses: Array.isArray(candidate.schoolClasses) ? candidate.schoolClasses : [],
    exams: Array.isArray(candidate.exams) ? candidate.exams : [],
    studyPlan: Array.isArray(candidate.studyPlan) ? candidate.studyPlan : [],
    scheduleBlocks: Array.isArray(candidate.scheduleBlocks) ? candidate.scheduleBlocks : [],
    alarms: Array.isArray(candidate.alarms) ? candidate.alarms : [],
    reminders: Array.isArray(candidate.reminders) ? candidate.reminders : [],
    brainDump: typeof candidate.brainDump === "string" ? candidate.brainDump : "",
    flashcards: Array.isArray(candidate.flashcards) ? candidate.flashcards : [],
    soundSettings: {
      ...DEFAULT_SOUND_SETTINGS,
      ...(candidate.soundSettings && typeof candidate.soundSettings === "object"
        ? candidate.soundSettings
        : {}),
      customTracks: Array.isArray(candidate.soundSettings?.customTracks)
        ? candidate.soundSettings.customTracks
        : [],
    },
  };
}

function extractBackupExtras(raw: unknown): FullBackupExtras {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const extras: FullBackupExtras = {};
  if (Array.isArray(obj.flashcardDecks)) extras.flashcardDecks = obj.flashcardDecks as FlashcardDeck[];
  if (obj.momentum && typeof obj.momentum === "object" && typeof (obj.momentum as Record<string, unknown>).xp === "number") {
    extras.momentum = obj.momentum as MomentumState;
  }
  if (
    obj.analytics &&
    typeof obj.analytics === "object" &&
    Array.isArray((obj.analytics as Record<string, unknown>).focusSessions)
  ) {
    extras.analytics = obj.analytics as FocusAnalyticsState;
  }
  if (Array.isArray(obj.yearEvents)) extras.yearEvents = obj.yearEvents as YearCalendarEvent[];
  if (Array.isArray(obj.goals)) extras.goals = obj.goals as GoalItem[];
  if (Array.isArray(obj.savedTests)) extras.savedTests = obj.savedTests as GeneratedTest[];
  return extras;
}

export const SoundSettingsModal: React.FC<SoundSettingsModalProps> = ({
  open,
  onClose,
  accentColor,
  textAccentColor,
  settings,
  onChange,
  workspace,
  onRestoreWorkspace,
  backupExtras,
  pwa,
  onOpenWindowsGuide,
}) => {
  const [activeTab, setActiveTab] = useState<"sounds" | "backup">("sounds");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupSuccess, setBackupSuccess] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestorePreview | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const soundOptions = [
    ...BUILT_IN_SOUNDS.map((s) => ({ id: s.id, label: `${s.name} (Built-in)` })),
    ...settings.customTracks.map((t) => ({ id: `custom:${t.id}`, label: `${t.name} (Uploaded)` })),
  ];

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validExt = /\.(mp3|wav|ogg)$/i.test(file.name);
    if (!file.type.startsWith("audio/") && !validExt) {
      setUploadError("Please select an .mp3, .wav, or .ogg audio file.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError("Audio file must be under 25 MB.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setUploadError(null);
    setUploading(true);
    try {
      const id = generateId();
      await saveCustomAudioBlob(id, file);
      const meta: CustomAudioMeta = {
        id,
        name: file.name.replace(/\.[^/.]+$/, ""),
        mimeType: file.type || "audio/mpeg",
        sizeBytes: file.size,
      };
      onChange({
        ...settings,
        customTracks: [...settings.customTracks, meta],
        reminderSoundId: `custom:${id}`,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to save custom sound.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveTrack = async (trackId: string) => {
    await deleteCustomAudioBlob(trackId);
    const customKey = `custom:${trackId}`;
    onChange({
      ...settings,
      customTracks: settings.customTracks.filter((t) => t.id !== trackId),
      reminderSoundId: settings.reminderSoundId === customKey ? "soft-chime" : settings.reminderSoundId,
      alarmSoundId: settings.alarmSoundId === customKey ? "urgent-alarm" : settings.alarmSoundId,
      focusSoundId: settings.focusSoundId === customKey ? "upbeat-arpeggio" : settings.focusSoundId,
    });
  };

  const handleExportJson = () => {
    setBackupError(null);
    setBackupSuccess(null);
    const payload = {
      app: "CommandPlan",
      version: 2,
      exportedAt: new Date().toISOString(),
      workspace,
      ...(backupExtras?.flashcardDecks ? { flashcardDecks: backupExtras.flashcardDecks } : {}),
      ...(backupExtras?.momentum ? { momentum: backupExtras.momentum } : {}),
      ...(backupExtras?.analytics ? { analytics: backupExtras.analytics } : {}),
      ...(backupExtras?.yearEvents ? { yearEvents: backupExtras.yearEvents } : {}),
      ...(backupExtras?.goals ? { goals: backupExtras.goals } : {}),
      ...(backupExtras?.savedTests ? { savedTests: backupExtras.savedTests } : {}),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `commandplan-backup-${getTodayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupSuccess("Workspace JSON backup downloaded.");
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);
    setBackupSuccess(null);
    setPendingRestore(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const normalized = validateAndNormalizeWorkspace(parsed);
      const extras = extractBackupExtras(parsed);
      setPendingRestore({
        data: normalized,
        extras,
        version: typeof parsed.version === "number" ? parsed.version : 1,
        exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : undefined,
        counts: {
          tasks: normalized.tasks.length,
          classes: normalized.schoolClasses.length,
          exams: normalized.exams.length,
          studyPlan: normalized.studyPlan.length,
          blocks: normalized.scheduleBlocks.length,
          alarms: normalized.alarms.length,
          reminders: normalized.reminders.length,
          flashcardDecks: extras.flashcardDecks?.length || 0,
          xp: extras.momentum?.xp ?? 0,
          analyticsSessions: extras.analytics?.focusSessions?.length || 0,
          savedTests: extras.savedTests?.length || 0,
        },
      });
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "Could not read backup JSON file.");
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = "";
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    onRestoreWorkspace(pendingRestore.data, pendingRestore.extras);
    setPendingRestore(null);
    setBackupError(null);
    setBackupSuccess("Workspace restored from JSON backup.");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sound-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-[#05080f]/80 backdrop-blur-sm p-4 no-print"
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.1] rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col animate-panel-enter">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {activeTab === "sounds" ? (
              <Music className="w-5 h-5" style={{ color: textAccentColor }} />
            ) : (
              <HardDriveDownload className="w-5 h-5" style={{ color: textAccentColor }} />
            )}
            <h2 id="sound-settings-title" className="text-base font-semibold text-slate-900 dark:text-white">
              {activeTab === "sounds" ? "Sound Settings & Alert Tones" : "Workspace Backup & Restore"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-6 pt-3 pb-0 border-b border-slate-200 dark:border-white/[0.08] flex items-center gap-2 bg-slate-50/70 dark:bg-[#090d16]">
          <button
            type="button"
            onClick={() => setActiveTab("sounds")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "sounds"
                ? "text-slate-950 dark:text-white"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
            style={activeTab === "sounds" ? { borderColor: textAccentColor } : undefined}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Alert Sounds</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("backup")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "backup"
                ? "text-slate-950 dark:text-white"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
            style={activeTab === "backup" ? { borderColor: textAccentColor } : undefined}
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>Backup &amp; Restore</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {activeTab === "sounds" ? (
            <>
              {/* Volume & Mute */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/[0.08]">
                <div className="flex-1">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    <span>Master Volume</span>
                    <span className="font-mono-tabular text-slate-900 dark:text-slate-200">
                      {Math.round(settings.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(settings.volume * 100)}
                    onChange={(e) =>
                      onChange({ ...settings, volume: Number(e.target.value) / 100 })
                    }
                    aria-label="Master volume"
                    className="w-full accent-sky-600 dark:accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onChange({ ...settings, muted: !settings.muted })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] transition-colors"
                  >
                    {settings.muted ? (
                      <VolumeX className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>{settings.muted ? "Muted" : "Unmuted"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => playAlertSound(settings.reminderSoundId, false, settings.volume)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-colors"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Preview Sound</span>
                  </button>
                </div>
              </div>

              {/* Built-in Synthesized Tones */}
              <div>
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                  Built-in Web Audio Tones
                </h3>
                <div className="divide-y divide-slate-200 dark:divide-white/[0.06] border border-slate-200 dark:border-white/[0.08] rounded-xl bg-slate-50 dark:bg-[#090d16]">
                  {BUILT_IN_SOUNDS.map((tone) => (
                    <div key={tone.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{tone.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{tone.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => playAlertSound(tone.id, false, settings.volume)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
                      >
                        <Play className="w-3 h-3" />
                        <span>Preview</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Upload Custom Audio File */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Custom Uploaded Sounds (.mp3, .wav, .ogg)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Stored as binary audio blobs in IndexedDB (up to 25 MB)
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".mp3,.wav,.ogg,audio/*"
                    onChange={handleUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/[0.2] transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                    <span>{uploading ? "Saving..." : "Upload Audio"}</span>
                  </button>
                </div>

                {uploadError && <p className="text-xs text-rose-600 dark:text-rose-400 mb-2">{uploadError}</p>}

                {settings.customTracks.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3 px-3.5 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]">
                    No custom audio files uploaded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-white/[0.06] border border-slate-200 dark:border-white/[0.08] rounded-xl bg-slate-50 dark:bg-[#090d16]">
                    {settings.customTracks.map((track) => (
                      <div key={track.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{track.name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                            {Math.max(1, Math.round(track.sizeBytes / 1024))} KB
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => playAlertSound(`custom:${track.id}`, false, settings.volume)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Play className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveTrack(track.id)}
                            aria-label={`Delete ${track.name}`}
                            className="p-1 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Assign Sounds per Event Type */}
              <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Assign Alert Sounds by Category
                </h3>

                {(
                  [
                    { key: "reminderSoundId", label: "Reminders & Schedule Alerts" },
                    { key: "alarmSoundId", label: "Default Alarm Tone" },
                    { key: "focusSoundId", label: "Focus Sprint Completion" },
                  ] as const
                ).map((row) => (
                  <div key={row.key} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
                    <label className="sm:col-span-5 text-xs text-slate-700 dark:text-slate-300">{row.label}</label>
                    <div className="sm:col-span-7 flex items-center gap-2">
                      <select
                        value={settings[row.key]}
                        onChange={(e) => onChange({ ...settings, [row.key]: e.target.value })}
                        className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100"
                      >
                        {soundOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => playAlertSound(settings[row.key], false, settings.volume)}
                        aria-label={`Preview ${row.label}`}
                        className="p-2 rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-5">
              {/* Export Backup */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Download JSON Backup
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Save a portable v2 snapshot of tasks, schedules, exams, flashcards, XP/streaks, analytics history, goals, year events, tests, alarms, and notes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-colors whitespace-nowrap shrink-0"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Backup (.json)</span>
                  </button>
                </div>

                <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
                  Current: {workspace.tasks.length} tasks · {workspace.schoolClasses.length} classes ·{" "}
                  {workspace.exams.length} exams · {backupExtras?.flashcardDecks?.length ?? 0} decks ·{" "}
                  {backupExtras?.momentum?.xp ?? 0} XP · {backupExtras?.analytics?.focusSessions?.length ?? 0} sprints ·{" "}
                  {backupExtras?.savedTests?.length ?? 0} tests
                </div>
              </div>

              {/* Restore Backup */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Restore from Backup File
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Load a previously exported CommandPlan `.json` file and inspect its contents before overwriting.
                    </p>
                  </div>

                  <input
                    ref={backupInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleSelectBackupFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/[0.2] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                    <span>Select .json File</span>
                  </button>
                </div>

                {backupError && <p className="text-xs text-rose-600 dark:text-rose-400">{backupError}</p>}
                {backupSuccess && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{backupSuccess}</span>
                  </p>
                )}

                {pendingRestore && (
                  <div className="mt-2 p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.12] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Ready to Restore Snapshot
                      </span>
                      {pendingRestore.exportedAt && (
                        <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                          {pendingRestore.exportedAt.slice(0, 10)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                      {pendingRestore.counts.tasks} tasks · {pendingRestore.counts.classes} classes ·{" "}
                      {pendingRestore.counts.exams} exams · {pendingRestore.counts.blocks} blocks ·{" "}
                      {pendingRestore.counts.alarms} alarms · {pendingRestore.counts.reminders} reminders
                      {pendingRestore.version >= 2
                        ? ` · ${pendingRestore.counts.flashcardDecks} decks · ${pendingRestore.counts.xp} XP · ${pendingRestore.counts.analyticsSessions} sprints · ${pendingRestore.counts.savedTests} tests`
                        : " (legacy v1 backup)"}
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingRestore(null)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmRestore}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg text-slate-950 transition-colors"
                        style={{ backgroundColor: accentColor }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Confirm Restore</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {pwa && (
            <div className="pt-4 mt-4 border-t border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Desktop App (Windows / Mac)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Install CommandPlan as a standalone window with taskbar shortcuts and offline support.
                </p>
              </div>
              <DesktopInstallButton
                pwa={pwa}
                accentColor={accentColor}
                onOpenWindowsGuide={onOpenWindowsGuide}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
