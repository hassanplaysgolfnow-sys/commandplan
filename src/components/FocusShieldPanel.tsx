import {
  Bell,
  BellRing,
  Clock,
  Download,
  FolderArchive,
  Globe,
  Laptop,
  Lock,
  Maximize2,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { BlockedAppItem, BlockedSiteItem, FocusShieldState, ShieldScope } from "../types";
import { generateDesktopBlockerFiles } from "../utils/desktopBlockerGenerator";
import {
  createDefaultBlockedApps,
  isValidDomain,
  normalizeDomain,
  STRICT_LOCK_UNLOCK_SENTENCE,
} from "../utils/focusShieldStorage";
import { generateId } from "../utils/time";
import { buildZipBlob } from "../utils/zipBuilder";

interface FocusShieldPanelProps {
  accentColor: string;
  textAccentColor: string;
  shieldState: FocusShieldState;
  shieldStatus: {
    active: boolean;
    reason: "Focus Sprint" | "Study Hours" | "Always On" | "Standby";
    activeSites: BlockedSiteItem[];
    strictLockedNow: boolean;
  };
  focusRunning: boolean;
  focusSecondsLeft: number;
  focusDurationMinutes: number;
  notificationPermission: NotificationPermission | "unsupported";
  onRequestNotifications: () => void;
  onTestNotification: () => void;
  onChangeShieldState: (updater: (prev: FocusShieldState) => FocusShieldState) => void;
  onOpenExtensionExporter: () => void;
  onStartFocusSprint?: () => void;
}

type PendingStrictAction =
  | { type: "disable-strict-lock" }
  | { type: "toggle-site"; siteId: string; domain: string }
  | { type: "delete-site"; siteId: string; domain: string }
  | { type: "change-scope"; siteId: string; domain: string; nextScope: ShieldScope }
  | { type: "toggle-app"; appId: string; label: string }
  | { type: "delete-app"; appId: string; label: string };

type FilterMode = "all" | "active-now" | ShieldScope;

const SCOPE_LABELS: Record<ShieldScope, string> = {
  "focus-only": "Focus Sprint Only",
  "study-hours": "Scheduled Study Hours",
  always: "Always",
};

function countWords(text: string): number {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  return tokens.length;
}

function normalizeSentence(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeAppProcess(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, "");
  if (!cleaned) return "";
  return cleaned.includes(".") ? cleaned : `${cleaned}.exe`;
}

export const FocusShieldPanel: React.FC<FocusShieldPanelProps> = ({
  accentColor,
  textAccentColor,
  shieldState,
  shieldStatus,
  focusRunning,
  focusSecondsLeft,
  focusDurationMinutes,
  notificationPermission,
  onRequestNotifications,
  onTestNotification,
  onChangeShieldState,
  onOpenExtensionExporter,
  onStartFocusSprint,
}) => {
  const [domainInput, setDomainInput] = useState("");
  const [scopeInput, setScopeInput] = useState<ShieldScope>("focus-only");
  const [domainError, setDomainError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [pendingAction, setPendingAction] = useState<PendingStrictAction | null>(null);
  const [frictionInput, setFrictionInput] = useState("");
  const [frictionError, setFrictionError] = useState<string | null>(null);

  const [appInput, setAppInput] = useState("");
  const [appError, setAppError] = useState<string | null>(null);
  const [kitMinutes, setKitMinutes] = useState<number>(focusDurationMinutes || 25);
  const [kitNotice, setKitNotice] = useState<string | null>(null);

  const blockedApps = useMemo<BlockedAppItem[]>(
    () => (Array.isArray(shieldState.blockedApps) ? shieldState.blockedApps : createDefaultBlockedApps()),
    [shieldState.blockedApps]
  );

  const enabledAppsCount = blockedApps.filter((a) => a.enabled).length;
  const tabGuardEnabled = shieldState.tabGuardEnabled !== false;
  const autoFullscreen = Boolean(shieldState.autoFullscreenOnSprint);

  const activeIdSet = useMemo(
    () => new Set(shieldStatus.activeSites.map((s) => s.id)),
    [shieldStatus.activeSites]
  );

  const enabledSitesCount = shieldState.sites.filter((s) => s.enabled).length;

  const filteredSites = useMemo(() => {
    return shieldState.sites.filter((site) => {
      if (filter === "active-now") return activeIdSet.has(site.id);
      if (filter === "focus-only" || filter === "study-hours" || filter === "always") {
        return site.scope === filter;
      }
      return true;
    });
  }, [shieldState.sites, filter, activeIdSet]);

  const handleAddSite = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeDomain(domainInput);
    if (!normalized || !isValidDomain(normalized)) {
      setDomainError("Enter a valid domain such as twitch.tv or netflix.com.");
      return;
    }
    if (shieldState.sites.some((s) => s.domain.toLowerCase() === normalized)) {
      setDomainError(`${normalized} is already on your blocklist.`);
      return;
    }
    setDomainError(null);
    const entry: BlockedSiteItem = {
      id: generateId(),
      domain: normalized,
      enabled: true,
      scope: scopeInput,
      addedAt: Date.now(),
    };
    onChangeShieldState((prev) => ({
      ...prev,
      sites: [entry, ...prev.sites],
      stats: {
        ...prev.stats,
        sitesBlockedCount: Math.max(
          prev.stats.sitesBlockedCount,
          prev.sites.filter((s) => s.enabled).length + 1
        ),
      },
    }));
    setDomainInput("");
  };

  const handleAddApp = (e: React.FormEvent) => {
    e.preventDefault();
    const rawLabel = appInput.trim();
    const proc = normalizeAppProcess(rawLabel);
    if (!proc) {
      setAppError("Enter an app or process name such as Discord.exe, Steam, or Spotify.");
      return;
    }
    if (blockedApps.some((a) => a.processName.toLowerCase() === proc.toLowerCase())) {
      setAppError(`${proc} is already on your desktop app list.`);
      return;
    }
    setAppError(null);
    const entry: BlockedAppItem = {
      id: `app-${generateId()}`,
      processName: proc,
      label: rawLabel.replace(/\.exe$/i, ""),
      enabled: true,
    };
    onChangeShieldState((prev) => ({
      ...prev,
      blockedApps: [entry, ...(prev.blockedApps || createDefaultBlockedApps())],
    }));
    setAppInput("");
  };

  const handleDownloadDesktopKit = () => {
    const files = generateDesktopBlockerFiles(shieldState.sites, blockedApps, kitMinutes);
    const zip = buildZipBlob(files);
    const url = URL.createObjectURL(zip);
    const a = document.createElement("a");
    a.href = url;
    a.download = "commandplan-desktop-blocker-kit.zip";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setKitNotice(
      `Downloaded commandplan-desktop-blocker-kit.zip (${enabledSitesCount} sites, ${enabledAppsCount} apps${
        kitMinutes > 0 ? `, auto-unlock ${kitMinutes}m` : ", manual stop"
      }). Unzip and run Start-Focus-Shield-Windows.bat on your laptop.`
    );
    window.setTimeout(() => setKitNotice(null), 9000);
  };

  const applyPendingAction = (action: PendingStrictAction) => {
    onChangeShieldState((prev) => {
      if (action.type === "disable-strict-lock") {
        return { ...prev, strictLock: false };
      }
      if (action.type === "toggle-site") {
        const nextSites = prev.sites.map((s) =>
          s.id === action.siteId ? { ...s, enabled: !s.enabled } : s
        );
        return {
          ...prev,
          sites: nextSites,
          stats: {
            ...prev.stats,
            sitesBlockedCount: Math.max(
              prev.stats.sitesBlockedCount,
              nextSites.filter((s) => s.enabled).length
            ),
          },
        };
      }
      if (action.type === "delete-site") {
        return { ...prev, sites: prev.sites.filter((s) => s.id !== action.siteId) };
      }
      if (action.type === "change-scope") {
        return {
          ...prev,
          sites: prev.sites.map((s) =>
            s.id === action.siteId ? { ...s, scope: action.nextScope } : s
          ),
        };
      }
      if (action.type === "toggle-app") {
        const list = prev.blockedApps || createDefaultBlockedApps();
        return {
          ...prev,
          blockedApps: list.map((a) =>
            a.id === action.appId ? { ...a, enabled: !a.enabled } : a
          ),
        };
      }
      if (action.type === "delete-app") {
        const list = prev.blockedApps || createDefaultBlockedApps();
        return { ...prev, blockedApps: list.filter((a) => a.id !== action.appId) };
      }
      return prev;
    });
  };

  const requestGuardedAction = (action: PendingStrictAction) => {
    if (!shieldStatus.strictLockedNow) {
      applyPendingAction(action);
      return;
    }
    setPendingAction(action);
    setFrictionInput("");
    setFrictionError(null);
  };

  const handleToggleStrictLock = () => {
    if (!shieldState.strictLock) {
      onChangeShieldState((prev) => ({ ...prev, strictLock: true }));
      return;
    }
    if (shieldStatus.strictLockedNow) {
      requestGuardedAction({ type: "disable-strict-lock" });
    } else {
      onChangeShieldState((prev) => ({ ...prev, strictLock: false }));
    }
  };

  const handleToggleSite = (site: BlockedSiteItem) => {
    if (!site.enabled) {
      applyPendingAction({ type: "toggle-site", siteId: site.id, domain: site.domain });
      return;
    }
    requestGuardedAction({ type: "toggle-site", siteId: site.id, domain: site.domain });
  };

  const handleScopeChange = (site: BlockedSiteItem, nextScope: ShieldScope) => {
    const isWeakeningWhileProtected =
      shieldStatus.strictLockedNow && site.enabled && activeIdSet.has(site.id);
    if (isWeakeningWhileProtected) {
      requestGuardedAction({
        type: "change-scope",
        siteId: site.id,
        domain: site.domain,
        nextScope,
      });
    } else {
      applyPendingAction({
        type: "change-scope",
        siteId: site.id,
        domain: site.domain,
        nextScope,
      });
    }
  };

  const handleDeleteSite = (site: BlockedSiteItem) => {
    if (site.enabled && shieldStatus.strictLockedNow) {
      requestGuardedAction({ type: "delete-site", siteId: site.id, domain: site.domain });
    } else {
      applyPendingAction({ type: "delete-site", siteId: site.id, domain: site.domain });
    }
  };

  const handleToggleApp = (app: BlockedAppItem) => {
    if (!app.enabled) {
      applyPendingAction({ type: "toggle-app", appId: app.id, label: app.label });
      return;
    }
    requestGuardedAction({ type: "toggle-app", appId: app.id, label: app.label });
  };

  const handleDeleteApp = (app: BlockedAppItem) => {
    if (app.enabled && shieldStatus.strictLockedNow) {
      requestGuardedAction({ type: "delete-app", appId: app.id, label: app.label });
    } else {
      applyPendingAction({ type: "delete-app", appId: app.id, label: app.label });
    }
  };

  const handleSubmitFrictionUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAction) return;
    const expected = normalizeSentence(STRICT_LOCK_UNLOCK_SENTENCE);
    const actual = normalizeSentence(frictionInput);
    if (actual !== expected) {
      setFrictionError(
        "Type the exact 20-word sentence shown above to unlock Focus Shield early."
      );
      return;
    }
    applyPendingAction(pendingAction);
    setPendingAction(null);
    setFrictionInput("");
    setFrictionError(null);
  };

  const sprintMins = String(Math.floor(focusSecondsLeft / 60)).padStart(2, "0");
  const sprintSecs = String(focusSecondsLeft % 60).padStart(2, "0");
  const typedWords = countWords(frictionInput);

  return (
    <div className="space-y-6">
      {/* Top Overview + Desktop Kit & Browser Extension Export */}
      <section
        aria-label="Focus Shield Overview"
        className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 transition-colors"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/[0.08]">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] shrink-0"
              aria-hidden="true"
            >
              {shieldStatus.active ? (
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Shield className="w-5 h-5" style={{ color: textAccentColor }} />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Focus Shield · App &amp; Site Blocker
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                  · {shieldStatus.active ? `Active (${shieldStatus.reason})` : "Standby"}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-2xl">
                Enforces tab-leave alerts and laptop notifications inside CommandPlan. For real OS-level app closing &amp; cross-browser site blocking on your laptop, download the Desktop Blocker Kit or Browser Extension below.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!focusRunning && onStartFocusSprint && (
              <button
                type="button"
                onClick={onStartFocusSprint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>Start {focusDurationMinutes}m Sprint</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenExtensionExporter}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Browser Extension</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadDesktopKit}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Laptop App Blocker</span>
            </button>
          </div>
        </div>

        {kitNotice && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300">
            {kitNotice}
          </div>
        )}

        {/* 4-Column Accountability Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-5">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]">
            <p className="text-xs text-slate-600 dark:text-slate-400">Active Minutes</p>
            <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
              {shieldState.stats.activeMinutes}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">min</span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]">
            <p className="text-xs text-slate-600 dark:text-slate-400">Sites / Apps</p>
            <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
              {enabledSitesCount}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                sites · {enabledAppsCount} apps
              </span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]">
            <p className="text-xs text-slate-600 dark:text-slate-400">Distraction Alerts</p>
            <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
              {shieldState.stats.distractionAlertsCount ?? 0}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">sent</span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]">
            <p className="text-xs text-slate-600 dark:text-slate-400">Clean Streak</p>
            <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
              {shieldState.stats.streakDays}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                {shieldState.stats.streakDays === 1 ? "day" : "days"}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Laptop Notifications & Active Tab Guard */}
      <section
        aria-label="Laptop Notifications and Focus Guard"
        className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 space-y-4 transition-colors"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/[0.08]">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] shrink-0">
              {notificationPermission === "granted" ? (
                <BellRing className="w-4 h-4 text-emerald-500" />
              ) : (
                <Bell className="w-4 h-4" style={{ color: textAccentColor }} />
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Laptop OS Notifications &amp; Tab-Leave Guard
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {notificationPermission === "granted"
                  ? "Enabled — native laptop alerts will fire for sprint start/end, classes, and tab-switch warnings."
                  : notificationPermission === "denied"
                    ? "Blocked in browser settings. Click the lock/site icon in your address bar to allow Notifications."
                    : notificationPermission === "unsupported"
                      ? "This browser does not support OS Notifications; in-app alerts and audio chimes remain active."
                      : "Enable native laptop notifications so CommandPlan can warn you even when you switch apps."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {notificationPermission !== "granted" && notificationPermission !== "unsupported" && (
              <button
                type="button"
                onClick={onRequestNotifications}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105"
                style={{ backgroundColor: accentColor }}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Enable Laptop Notifications</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTestNotification}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25 transition-colors"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Test Laptop Alert</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Tab-Switch Distraction Alert
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Sends a laptop notification &amp; chime if you switch tabs or apps during a Focus Sprint.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={tabGuardEnabled}
              aria-label="Toggle Tab-Switch Distraction Alert"
              onClick={() =>
                onChangeShieldState((prev) => ({
                  ...prev,
                  tabGuardEnabled: prev.tabGuardEnabled === false ? true : false,
                }))
              }
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${
                tabGuardEnabled
                  ? "border-transparent"
                  : "bg-slate-200 dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.15]"
              }`}
              style={tabGuardEnabled ? { backgroundColor: accentColor } : undefined}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition mt-0.5 ${
                  tabGuardEnabled ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-start gap-2.5">
              <Maximize2 className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Auto-Fullscreen on Sprint Start
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Hides browser tabs &amp; bookmarks automatically when a Focus Sprint begins.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoFullscreen}
              aria-label="Toggle Auto-Fullscreen on Sprint Start"
              onClick={() =>
                onChangeShieldState((prev) => ({
                  ...prev,
                  autoFullscreenOnSprint: !prev.autoFullscreenOnSprint,
                }))
              }
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${
                autoFullscreen
                  ? "border-transparent"
                  : "bg-slate-200 dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.15]"
              }`}
              style={autoFullscreen ? { backgroundColor: accentColor } : undefined}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition mt-0.5 ${
                  autoFullscreen ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Strict Lock + Friction Gate */}
      <section
        aria-label="Strict Lock Control"
        className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 transition-colors"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] shrink-0">
              {shieldStatus.strictLockedNow ? (
                <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              ) : (
                <Unlock className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Strict Lock Mode
                </h3>
                <span
                  className={`text-xs font-medium ${
                    shieldStatus.strictLockedNow
                      ? "text-rose-600 dark:text-rose-400"
                      : shieldState.strictLock
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  ·{" "}
                  {shieldStatus.strictLockedNow
                    ? `Locked until 00:00 (${sprintMins}:${sprintSecs} remaining)`
                    : shieldState.strictLock
                      ? "Armed for next Focus Sprint"
                      : "Off"}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                During a running Focus Sprint, you cannot turn off blocked sites, blocked apps, or Strict Lock without typing the 20-word friction sentence.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={shieldState.strictLock}
            aria-label="Toggle Strict Lock Mode"
            onClick={handleToggleStrictLock}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              shieldState.strictLock
                ? "border-transparent"
                : "bg-slate-200 dark:bg-[#090d16] border-slate-300 dark:border-white/[0.15]"
            }`}
            style={shieldState.strictLock ? { backgroundColor: accentColor } : undefined}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-150 mt-0.5 ${
                shieldState.strictLock ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>

        {pendingAction && (
          <form
            onSubmit={handleSubmitFrictionUnlock}
            className="mt-4 p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-500/30 space-y-3 animate-panel-enter"
          >
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Strict Lock Challenge — Focus Sprint Active ({sprintMins}:{sprintSecs} left)
                </p>
                <p className="text-slate-700 dark:text-slate-300">
                  To proceed with{" "}
                  <strong className="font-semibold">
                    {pendingAction.type === "disable-strict-lock"
                      ? "disabling Strict Lock"
                      : pendingAction.type === "toggle-app" || pendingAction.type === "delete-app"
                        ? `modifying ${pendingAction.label}`
                        : `modifying ${pendingAction.domain}`}
                  </strong>
                  , type this exact 20-word sentence below:
                </p>
                <p className="font-mono-tabular text-[11px] p-2.5 rounded-lg bg-white dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.1] text-slate-800 dark:text-slate-200 select-all">
                  {STRICT_LOCK_UNLOCK_SENTENCE}
                </p>
              </div>
            </div>

            <textarea
              rows={2}
              value={frictionInput}
              onChange={(e) => {
                setFrictionInput(e.target.value);
                if (frictionError) setFrictionError(null);
              }}
              placeholder="Type the 20-word sentence exactly as shown above..."
              className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.12] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-rose-500"
            />

            {frictionError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{frictionError}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-400">
                {typedWords} / 20 words
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingAction(null);
                    setFrictionInput("");
                    setFrictionError(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#090d16] text-slate-700 dark:text-slate-200"
                >
                  Stay Locked In
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-500 transition-colors"
                >
                  Unlock Action
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Real Desktop Apps Blocker List (Windows / macOS / Linux Kit) */}
      <section
        aria-label="Desktop Apps Blocker"
        className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 space-y-4 transition-colors"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Laptop className="w-4 h-4 mt-0.5 shrink-0" style={{ color: textAccentColor }} />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Blocked Desktop Apps ({enabledAppsCount}/{blockedApps.length})
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Included in the downloadable Laptop App Blocker Kit — automatically closes selected apps &amp; blocks sites system-wide until your sprint ends.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Auto-unlock timer for Desktop Blocker Kit"
              value={kitMinutes}
              onChange={(e) => setKitMinutes(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-800 dark:text-slate-100"
            >
              <option value={25}>Auto-unlock: 25m</option>
              <option value={45}>Auto-unlock: 45m</option>
              <option value={60}>Auto-unlock: 60m</option>
              <option value={90}>Auto-unlock: 90m</option>
              <option value={0}>Until stopped manually</option>
            </select>
            <button
              type="button"
              onClick={handleDownloadDesktopKit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105"
              style={{ backgroundColor: accentColor }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .zip</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleAddApp} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={appInput}
            onChange={(e) => {
              setAppInput(e.target.value);
              if (appError) setAppError(null);
            }}
            placeholder="Add desktop app (e.g. Valorant, Battle.net.exe, Minecraft)"
            className="sm:col-span-9 px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white hover:border-slate-400 dark:hover:border-white/25"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add App</span>
          </button>
        </form>

        {appError && <p className="text-xs text-rose-600 dark:text-rose-400">{appError}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {blockedApps.map((app) => (
            <div
              key={app.id}
              className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p
                  className={`text-xs font-semibold truncate ${
                    app.enabled
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-400 dark:text-slate-500 line-through"
                  }`}
                >
                  {app.label}
                </p>
                <p className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
                  {app.processName}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={app.enabled}
                  aria-label={`Toggle blocking for ${app.label}`}
                  onClick={() => handleToggleApp(app)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${
                    app.enabled
                      ? "border-transparent"
                      : "bg-slate-200 dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.15]"
                  }`}
                  style={app.enabled ? { backgroundColor: accentColor } : undefined}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition mt-0.5 ${
                      app.enabled ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteApp(app)}
                  aria-label={`Remove ${app.label}`}
                  className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Website Blocklist Manager */}
      <section
        aria-label="Distraction Blocklist"
        className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 transition-colors"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Blocked Websites ({enabledSitesCount}/{shieldState.sites.length})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Synced to both the Browser Extension and the Laptop App Blocker Kit.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] rounded-lg gap-0.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "active-now", label: "Active Now" },
                { id: "focus-only", label: "Focus Only" },
                { id: "study-hours", label: "Study Hours" },
                { id: "always", label: "Always" },
              ] as Array<{ id: FilterMode; label: string }>
            ).map((tab) => {
              const selected = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? "bg-white dark:bg-white/[0.1] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleAddSite} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-4">
          <input
            type="text"
            value={domainInput}
            onChange={(e) => {
              setDomainInput(e.target.value);
              if (domainError) setDomainError(null);
            }}
            placeholder="Add distracting domain (e.g. twitch.tv, netflix.com)"
            className="sm:col-span-6 px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/30"
          />

          <select
            value={scopeInput}
            onChange={(e) => setScopeInput(e.target.value as ShieldScope)}
            aria-label="Blocking schedule rule"
            className="sm:col-span-4 px-3 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-slate-500 dark:focus:border-white/30"
          >
            <option value="focus-only">Focus Sprint Only</option>
            <option value="study-hours">Scheduled Study Hours</option>
            <option value="always">Always</option>
          </select>

          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg text-slate-950 transition-colors whitespace-nowrap shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            <Plus className="w-4 h-4" />
            <span>Add Site</span>
          </button>
        </form>

        {domainError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 mb-4">{domainError}</p>
        )}

        {filteredSites.length === 0 ? (
          <div className="py-8 text-center border-t border-slate-200 dark:border-white/[0.08] space-y-2.5">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {filter === "active-now"
                ? "No websites are actively blocked right now. Start a Focus Sprint or set a domain to Always."
                : "No domains match this filter."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {filter !== "all" && (
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200"
                >
                  Show All Domains
                </button>
              )}
              {filter === "active-now" && !focusRunning && onStartFocusSprint && (
                <button
                  type="button"
                  onClick={onStartFocusSprint}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-950"
                  style={{ backgroundColor: accentColor }}
                >
                  Start {focusDurationMinutes}m Focus Sprint
                </button>
              )}
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-white/[0.06] border-t border-slate-200 dark:border-white/[0.08]">
            {filteredSites.map((site) => {
              const isBlockingNow = activeIdSet.has(site.id);
              const scopeToneClass =
                site.scope === "always"
                  ? "text-rose-700 dark:text-rose-400"
                  : site.scope === "study-hours"
                    ? "text-violet-700 dark:text-violet-400"
                    : "text-sky-700 dark:text-sky-400";

              return (
                <li
                  key={site.id}
                  className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Globe
                      className={`w-4 h-4 shrink-0 ${
                        isBlockingNow
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-400 dark:text-slate-500"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-mono-tabular font-medium truncate ${
                            site.enabled
                              ? "text-slate-900 dark:text-white"
                              : "text-slate-400 dark:text-slate-500 line-through"
                          }`}
                        >
                          {site.domain}
                        </span>
                        <span className={`text-xs font-medium ${scopeToneClass}`}>
                          · {SCOPE_LABELS[site.scope]}
                        </span>
                        {isBlockingNow && (
                          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                            · Blocking now
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <select
                      value={site.scope}
                      onChange={(e) => handleScopeChange(site, e.target.value as ShieldScope)}
                      aria-label={`Schedule rule for ${site.domain}`}
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 focus:outline-none"
                    >
                      <option value="focus-only">Focus Sprint Only</option>
                      <option value="study-hours">Scheduled Study Hours</option>
                      <option value="always">Always</option>
                    </select>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={site.enabled}
                      aria-label={`Toggle blocking for ${site.domain}`}
                      onClick={() => handleToggleSite(site)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors duration-150 ${
                        site.enabled
                          ? "border-transparent"
                          : "bg-slate-200 dark:bg-[#090d16] border-slate-300 dark:border-white/[0.15]"
                      }`}
                      style={site.enabled ? { backgroundColor: accentColor } : undefined}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-150 mt-0.5 ${
                          site.enabled ? "translate-x-4" : "translate-x-0.5"
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSite(site)}
                      aria-label={`Remove ${site.domain}`}
                      className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
