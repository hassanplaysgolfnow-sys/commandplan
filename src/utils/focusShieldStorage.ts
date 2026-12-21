import {
  BlockedAppItem,
  BlockedSiteItem,
  FocusShieldState,
  ScheduleBlock,
  SchoolClass,
  ShieldScope,
} from "../types";
import { getCurrentDayOfWeek, getTodayIso, timeToMinutes } from "./time";

const STORAGE_PREFIX = "cp_focus_shield_v1_";
const IDB_NAME = "commandplan-shield-db";
const IDB_VERSION = 1;
const IDB_STORE = "shield_state";

export const STRICT_LOCK_UNLOCK_SENTENCE =
  "I am consciously choosing to break my focus commitment right now and allow myself to open a distracting website today";

export const DEFAULT_BLOCKED_DOMAINS: Array<{ domain: string; scope: ShieldScope }> = [
  { domain: "reddit.com", scope: "focus-only" },
  { domain: "discord.com", scope: "focus-only" },
  { domain: "youtube.com", scope: "focus-only" },
  { domain: "tiktok.com", scope: "always" },
  { domain: "instagram.com", scope: "study-hours" },
  { domain: "x.com", scope: "focus-only" },
];

export const DEFAULT_BLOCKED_APPS: Array<{ processName: string; label: string; enabled: boolean }> = [
  { processName: "Discord.exe", label: "Discord", enabled: true },
  { processName: "Steam.exe", label: "Steam", enabled: true },
  { processName: "RobloxPlayerBeta.exe", label: "Roblox", enabled: true },
  { processName: "EpicGamesLauncher.exe", label: "Epic Games", enabled: false },
  { processName: "Spotify.exe", label: "Spotify", enabled: false },
  { processName: "Telegram.exe", label: "Telegram", enabled: false },
  { processName: "WhatsApp.exe", label: "WhatsApp", enabled: false },
];

export function createDefaultBlockedApps(): BlockedAppItem[] {
  return DEFAULT_BLOCKED_APPS.map((app) => ({
    id: `app-${app.processName.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
    processName: app.processName,
    label: app.label,
    enabled: app.enabled,
  }));
}

export function createDefaultFocusShieldState(): FocusShieldState {
  const now = Date.now();
  return {
    sites: DEFAULT_BLOCKED_DOMAINS.map((entry, idx) => ({
      id: `default-${entry.domain.replace(/[^a-z0-9]/g, "")}`,
      domain: entry.domain,
      enabled: true,
      scope: entry.scope,
      isDefault: true,
      addedAt: now + idx,
    })),
    strictLock: false,
    blockedApps: createDefaultBlockedApps(),
    tabGuardEnabled: true,
    autoFullscreenOnSprint: false,
    stats: {
      activeMinutes: 0,
      sitesBlockedCount: DEFAULT_BLOCKED_DOMAINS.length,
      streakDays: 0,
      lastActiveDate: null,
      distractionAlertsCount: 0,
    },
  };
}

export function normalizeDomain(raw: string): string {
  let clean = (raw || "").trim().toLowerCase();
  if (!clean) return "";
  clean = clean.replace(/^[a-z]+:\/\//i, "");
  clean = clean.replace(/^www\./i, "");
  clean = clean.split(/[/?#:\s]/)[0] || "";
  clean = clean.replace(/^\.+|\.+$/g, "");
  if (!clean || !clean.includes(".") || clean.length > 120) {
    return "";
  }
  return clean;
}

export function isValidDomain(domain: string): boolean {
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(domain);
}

export function loadFocusShieldLocal(userId: string): FocusShieldState {
  const fallback = createDefaultFocusShieldState();
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<FocusShieldState>;
    const sites: BlockedSiteItem[] = Array.isArray(parsed.sites)
      ? parsed.sites.filter((s) => s && typeof s.domain === "string")
      : fallback.sites;
    const blockedApps: BlockedAppItem[] = Array.isArray(parsed.blockedApps)
      ? parsed.blockedApps.filter((a) => a && typeof a.processName === "string")
      : createDefaultBlockedApps();
    return {
      sites,
      strictLock: Boolean(parsed.strictLock),
      blockedApps,
      tabGuardEnabled: parsed.tabGuardEnabled !== false,
      autoFullscreenOnSprint: Boolean(parsed.autoFullscreenOnSprint),
      stats: {
        activeMinutes: Math.max(0, Number(parsed.stats?.activeMinutes ?? 0)),
        sitesBlockedCount: Math.max(0, Number(parsed.stats?.sitesBlockedCount ?? sites.filter((s) => s.enabled).length)),
        streakDays: Math.max(0, Number(parsed.stats?.streakDays ?? 0)),
        lastActiveDate:
          typeof parsed.stats?.lastActiveDate === "string" ? parsed.stats.lastActiveDate : null,
        distractionAlertsCount: Math.max(0, Number(parsed.stats?.distractionAlertsCount ?? 0)),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveFocusShieldLocal(userId: string, state: FocusShieldState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

function openShieldDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open Focus Shield DB"));
  });
}

export async function loadFocusShieldIDB(userId: string): Promise<FocusShieldState | null> {
  try {
    const db = await openShieldDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(userId);
      req.onsuccess = () => {
        const res = req.result as FocusShieldState | undefined;
        if (!res || !Array.isArray(res.sites)) {
          resolve(null);
          return;
        }
        resolve({
          ...res,
          blockedApps: Array.isArray(res.blockedApps) ? res.blockedApps : createDefaultBlockedApps(),
          tabGuardEnabled: res.tabGuardEnabled !== false,
          autoFullscreenOnSprint: Boolean(res.autoFullscreenOnSprint),
          stats: {
            ...res.stats,
            distractionAlertsCount: Math.max(0, Number(res.stats?.distractionAlertsCount ?? 0)),
          },
        });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveFocusShieldIDB(
  userId: string,
  state: FocusShieldState
): Promise<void> {
  try {
    const db = await openShieldDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(state, userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback is already persisted in localStorage
  }
}

export function isWithinScheduledStudyHours(
  scheduleBlocks: ScheduleBlock[],
  schoolClasses: SchoolClass[],
  now = new Date()
): boolean {
  const todayDay = getCurrentDayOfWeek(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const inBlock = scheduleBlocks.some((b) => {
    if (b.day !== todayDay) return false;
    const start = timeToMinutes(b.startTime);
    const end = timeToMinutes(b.endTime);
    return nowMins >= start && nowMins < end;
  });

  if (inBlock) return true;

  return schoolClasses.some((c) => {
    if (c.day !== todayDay) return false;
    const start = timeToMinutes(c.startTime);
    const end = timeToMinutes(c.endTime);
    return nowMins >= start && nowMins < end;
  });
}

export function computeActiveShieldStatus(
  state: FocusShieldState,
  focusRunning: boolean,
  scheduleBlocks: ScheduleBlock[],
  schoolClasses: SchoolClass[],
  now = new Date()
): {
  active: boolean;
  reason: "Focus Sprint" | "Study Hours" | "Always On" | "Standby";
  activeSites: BlockedSiteItem[];
  strictLockedNow: boolean;
} {
  const inStudyHours = isWithinScheduledStudyHours(scheduleBlocks, schoolClasses, now);
  const enabledSites = state.sites.filter((s) => s.enabled);

  const activeSites = enabledSites.filter((s) => {
    if (s.scope === "always") return true;
    if (s.scope === "focus-only") return focusRunning;
    if (s.scope === "study-hours") return focusRunning || inStudyHours;
    return false;
  });

  let reason: "Focus Sprint" | "Study Hours" | "Always On" | "Standby" = "Standby";
  if (focusRunning && activeSites.length > 0) {
    reason = "Focus Sprint";
  } else if (inStudyHours && activeSites.some((s) => s.scope === "study-hours")) {
    reason = "Study Hours";
  } else if (activeSites.some((s) => s.scope === "always")) {
    reason = "Always On";
  }

  return {
    active: activeSites.length > 0,
    reason,
    activeSites,
    strictLockedNow: Boolean(state.strictLock && focusRunning),
  };
}

export function getYesterdayIso(now = new Date()): string {
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  return getTodayIso(prev);
}

export function recordActiveShieldMinute(
  state: FocusShieldState,
  now = new Date()
): FocusShieldState {
  const todayIso = getTodayIso(now);
  const yesterdayIso = getYesterdayIso(now);
  const prevDate = state.stats.lastActiveDate;

  let nextStreak = state.stats.streakDays;
  if (prevDate !== todayIso) {
    nextStreak = prevDate === yesterdayIso ? Math.max(1, prevDate ? nextStreak + 1 : 1) : 1;
  }

  return {
    ...state,
    stats: {
      ...state.stats,
      activeMinutes: state.stats.activeMinutes + 1,
      sitesBlockedCount: Math.max(
        state.stats.sitesBlockedCount,
        state.sites.filter((s) => s.enabled).length
      ),
      streakDays: nextStreak,
      lastActiveDate: todayIso,
    },
  };
}

export function recordShieldDistractionAlert(state: FocusShieldState): FocusShieldState {
  return {
    ...state,
    stats: {
      ...state.stats,
      distractionAlertsCount: Math.max(0, (state.stats.distractionAlertsCount ?? 0) + 1),
    },
  };
}
