import { ModeId, MomentumState } from "../types";
import { getTodayIso } from "./time";

const STORAGE_PREFIX = "cp_momentum_v1_";
const IDB_NAME = "commandplan-momentum-db";
const IDB_VERSION = 1;
const IDB_STORE = "momentum_state";

export const XP_PER_LEVEL = 100;

export const MODE_QUOTES: Record<ModeId, Array<{ quote: string; author: string }>> = {
  daily: [
    { quote: "Win the first hour and the rest of the day falls into formation.", author: "Daily Reset" },
    { quote: "Small daily disciplines compound into unshakeable momentum.", author: "CommandPlan" },
    { quote: "Clarity is deciding what matters right now and letting the noise wait.", author: "Daily Reset" },
    { quote: "Order your morning, and you own your attention until midnight.", author: "CommandPlan" },
  ],
  school: [
    { quote: "Understanding one hard concept today beats cramming ten tomorrow.", author: "Study Mode" },
    { quote: "Active recall feels harder because it is the exact moment learning sticks.", author: "Study Mode" },
    { quote: "Do not wait for exam week to meet your syllabus — master it in quiet blocks.", author: "CommandPlan" },
    { quote: "Every practice problem solved turns exam anxiety into calm precision.", author: "Study Mode" },
  ],
  fitness: [
    { quote: "Show up on the low-energy days; that is where real conditioning is forged.", author: "Fitness & Health" },
    { quote: "Hydrate, move with intent, recover deeply — consistency beats intensity.", author: "CommandPlan" },
    { quote: "Strength is built in the reps you almost skipped.", author: "Fitness & Health" },
    { quote: "Respect your sleep and fuel like an athlete respecting game day.", author: "CommandPlan" },
  ],
  projects: [
    { quote: "Ship the smallest working slice today; polish is easier on living code.", author: "Projects & Build" },
    { quote: "Momentum comes from finishing one crisp milestone before chasing three.", author: "CommandPlan" },
    { quote: "Every clean commit removes friction for tomorrow's builder.", author: "Projects & Build" },
    { quote: "Break vague ambition into concrete steps and watch resistance vanish.", author: "CommandPlan" },
  ],
  focus: [
    { quote: "Protect 25 uninterrupted minutes and you can solve almost any problem.", author: "Focus Sprint" },
    { quote: "Distractions cost more than minutes — they tax your deep mental gear.", author: "CommandPlan" },
    { quote: "One tab. One objective. Zero negotiation until the timer hits 00:00.", author: "Focus Sprint" },
    { quote: "Depth is a superpower in an age trained to skim.", author: "Focus Sprint" },
  ],
};

export function createDefaultMomentumState(): MomentumState {
  return {
    xp: 0,
    level: 1,
    streakDays: 0,
    lastActiveDate: null,
    activeDates: [],
    awardedTaskIds: [],
    totalTasksCompleted: 0,
    totalSprintsCompleted: 0,
    streakFreezeTokens: 0,
    awardedGoalKeys: [],
  };
}

export function computeLevelFromXp(xp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  pct: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const xpIntoLevel = safeXp % XP_PER_LEVEL;
  const pct = Math.min(100, Math.round((xpIntoLevel / XP_PER_LEVEL) * 100));
  return { level, xpIntoLevel, xpForNextLevel: XP_PER_LEVEL, pct };
}

function getOffsetIso(daysOffset: number, now = new Date()): string {
  const prev = new Date(now);
  prev.setDate(prev.getDate() + daysOffset);
  return getTodayIso(prev);
}

function getMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function getCurrentWeekDates(now = new Date()): Array<{ label: string; iso: string }> {
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dayIdx = (now.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - dayIdx);

  return labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return { label, iso: getTodayIso(d) };
  });
}

export function awardMomentumXp(
  state: MomentumState,
  deltaXp: number,
  options?: {
    taskId?: string;
    incrementTask?: boolean;
    incrementSprint?: boolean;
    xpMultiplier?: number;
    hasMonthlyStreakFreeze?: boolean;
    markWelcomeBonus?: boolean;
    skipStreakUpdate?: boolean;
    goalKey?: string;
    now?: Date;
  }
): { next: MomentumState; leveledUp: boolean; awardedXp: number; streakSaved: boolean; alreadyClaimed?: boolean } {
  const now = options?.now || new Date();
  const todayIso = getTodayIso(now);
  const yesterdayIso = getOffsetIso(-1, now);
  const twoDaysAgoIso = getOffsetIso(-2, now);
  const monthKey = getMonthKey(now);

  if (options?.taskId && state.awardedTaskIds.includes(options.taskId)) {
    return { next: state, leveledUp: false, awardedXp: 0, streakSaved: false, alreadyClaimed: true };
  }
  if (options?.goalKey && (state.awardedGoalKeys || []).includes(options.goalKey)) {
    return { next: state, leveledUp: false, awardedXp: 0, streakSaved: false, alreadyClaimed: true };
  }

  const mult = options?.xpMultiplier && options.xpMultiplier > 0 ? options.xpMultiplier : 1;
  const awardedXp = deltaXp > 0 ? Math.max(1, Math.round(deltaXp * mult)) : 0;

  const prevLevel = computeLevelFromXp(state.xp).level;
  const nextXp = Math.max(0, state.xp + awardedXp);
  const nextLevel = computeLevelFromXp(nextXp).level;

  let nextStreak = state.streakDays;
  let nextLastActiveDate = state.lastActiveDate;
  let nextFreezeMonth = state.streakFreezeMonth ?? null;
  let nextFreezesUsed = state.streakFreezesUsed ?? 0;
  let nextFreezeTokens = Math.max(0, state.streakFreezeTokens ?? 0);
  let streakSaved = false;

  if (!options?.skipStreakUpdate) {
    nextLastActiveDate = todayIso;
    if (state.lastActiveDate !== todayIso) {
      if (state.lastActiveDate === yesterdayIso) {
        nextStreak = Math.max(1, state.streakDays + 1);
      } else if (state.lastActiveDate === twoDaysAgoIso && state.streakDays > 0) {
        if (nextFreezeTokens > 0) {
          nextStreak = state.streakDays + 1;
          nextFreezeTokens -= 1;
          nextFreezesUsed += 1;
          streakSaved = true;
        } else if (
          options?.hasMonthlyStreakFreeze &&
          state.streakFreezeMonth !== monthKey
        ) {
          nextStreak = state.streakDays + 1;
          nextFreezeMonth = monthKey;
          nextFreezesUsed += 1;
          streakSaved = true;
        } else {
          nextStreak = 1;
        }
      } else {
        nextStreak = 1;
      }
    }
  }

  const nextActiveDates = options?.skipStreakUpdate
    ? state.activeDates
    : state.activeDates.includes(todayIso)
      ? state.activeDates
      : [...state.activeDates, todayIso].slice(-60);

  const nextAwarded = options?.taskId
    ? [...state.awardedTaskIds, options.taskId].slice(-300)
    : state.awardedTaskIds;

  const existingGoalKeys = state.awardedGoalKeys || [];
  const nextGoalKeys = options?.goalKey
    ? [...existingGoalKeys, options.goalKey].slice(-300)
    : existingGoalKeys;

  return {
    next: {
      xp: nextXp,
      level: nextLevel,
      streakDays: nextStreak,
      lastActiveDate: nextLastActiveDate,
      activeDates: nextActiveDates,
      awardedTaskIds: nextAwarded,
      totalTasksCompleted: state.totalTasksCompleted + (options?.incrementTask ? 1 : 0),
      totalSprintsCompleted: state.totalSprintsCompleted + (options?.incrementSprint ? 1 : 0),
      welcomeBonusClaimed: Boolean(state.welcomeBonusClaimed || options?.markWelcomeBonus),
      streakFreezeMonth: nextFreezeMonth,
      streakFreezesUsed: nextFreezesUsed,
      streakFreezeTokens: nextFreezeTokens,
      awardedGoalKeys: nextGoalKeys,
    },
    leveledUp: nextLevel > prevLevel,
    awardedXp,
    streakSaved,
  };
}

export function purchaseStreakFreezeToken(
  state: MomentumState,
  costXp = 150
): { ok: boolean; next: MomentumState } {
  if (state.xp < costXp) {
    return { ok: false, next: state };
  }
  const nextXp = state.xp - costXp;
  return {
    ok: true,
    next: {
      ...state,
      xp: nextXp,
      level: computeLevelFromXp(nextXp).level,
      streakFreezeTokens: Math.max(0, (state.streakFreezeTokens ?? 0) + 1),
    },
  };
}

export function loadMomentumLocal(userId: string): MomentumState {
  const fallback = createDefaultMomentumState();
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MomentumState>;
    const xp = Math.max(0, Number(parsed.xp ?? 0));
    return {
      xp,
      level: computeLevelFromXp(xp).level,
      streakDays: Math.max(0, Number(parsed.streakDays ?? 0)),
      lastActiveDate: typeof parsed.lastActiveDate === "string" ? parsed.lastActiveDate : null,
      activeDates: Array.isArray(parsed.activeDates)
        ? parsed.activeDates.filter((d): d is string => typeof d === "string").slice(-60)
        : [],
      awardedTaskIds: Array.isArray(parsed.awardedTaskIds)
        ? parsed.awardedTaskIds.filter((id): id is string => typeof id === "string").slice(-300)
        : [],
      totalTasksCompleted: Math.max(0, Number(parsed.totalTasksCompleted ?? 0)),
      totalSprintsCompleted: Math.max(0, Number(parsed.totalSprintsCompleted ?? 0)),
      welcomeBonusClaimed: Boolean(parsed.welcomeBonusClaimed),
      streakFreezeMonth:
        typeof parsed.streakFreezeMonth === "string" ? parsed.streakFreezeMonth : null,
      streakFreezesUsed: Math.max(0, Number(parsed.streakFreezesUsed ?? 0)),
      streakFreezeTokens: Math.max(0, Number(parsed.streakFreezeTokens ?? 0)),
      awardedGoalKeys: Array.isArray(parsed.awardedGoalKeys)
        ? parsed.awardedGoalKeys.filter((k): k is string => typeof k === "string").slice(-300)
        : [],
    };
  } catch {
    return fallback;
  }
}

export function saveMomentumLocal(userId: string, state: MomentumState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function openMomentumDb(): Promise<IDBDatabase> {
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
    req.onerror = () => reject(req.error || new Error("Failed to open momentum DB"));
  });
}

export async function loadMomentumIDB(userId: string): Promise<MomentumState | null> {
  try {
    const db = await openMomentumDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(userId);
      req.onsuccess = () => {
        const res = req.result as MomentumState | undefined;
        resolve(res && typeof res.xp === "number" ? res : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveMomentumIDB(userId: string, state: MomentumState): Promise<void> {
  try {
    const db = await openMomentumDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(state, userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback saved in localStorage
  }
}
