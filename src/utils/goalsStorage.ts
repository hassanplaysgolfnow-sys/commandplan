import { GoalCategory, GoalItem, GoalMilestone } from "../types";

const STORAGE_PREFIX = "cp_goals_v1_";
const IDB_NAME = "commandplan-goals-db";
const IDB_VERSION = 1;
const IDB_STORE = "goals_list";

export const GOAL_CATEGORY_META: Record<
  GoalCategory,
  { label: string; color: string }
> = {
  study: { label: "Study", color: "#a855f7" },
  fitness: { label: "Fitness", color: "#22c55e" },
  life: { label: "Life", color: "#38bdf8" },
  career: { label: "Career", color: "#f59e0b" },
  finance: { label: "Finance", color: "#10b981" },
  creative: { label: "Creative", color: "#f43f5e" },
};

export const GOAL_XP_TIERS = [
  { label: "Quick Goal (+40 XP)", xp: 40 },
  { label: "Big Goal (+75 XP)", xp: 75 },
  { label: "Major Goal (+120 XP)", xp: 120 },
] as const;

export function computeGoalProgress(
  milestones: GoalMilestone[],
  manualProgress: number,
  done: boolean
): number {
  if (done) return 100;
  if (milestones.length > 0) {
    const completed = milestones.filter((m) => m.done).length;
    return Math.round((completed / milestones.length) * 100);
  }
  return Math.max(0, Math.min(100, Math.round(manualProgress)));
}

function sanitizeGoal(raw: unknown): GoalItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  if (!id || !title) return null;

  const rawCat = String(obj.category || "life");
  const category: GoalCategory =
    rawCat === "study" ||
    rawCat === "fitness" ||
    rawCat === "career" ||
    rawCat === "finance" ||
    rawCat === "creative"
      ? rawCat
      : "life";

  const rawDate = typeof obj.targetDate === "string" ? obj.targetDate.trim() : "";
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;

  const milestones: GoalMilestone[] = Array.isArray(obj.milestones)
    ? obj.milestones
        .map((m) => {
          if (!m || typeof m !== "object") return null;
          const mo = m as Record<string, unknown>;
          const mid = typeof mo.id === "string" ? mo.id.trim() : "";
          const mtitle = typeof mo.title === "string" ? mo.title.trim() : "";
          if (!mid || !mtitle) return null;
          return { id: mid, title: mtitle, done: Boolean(mo.done) };
        })
        .filter((m): m is GoalMilestone => m !== null)
    : [];

  const done = Boolean(obj.done);
  const rawProgress = typeof obj.progress === "number" ? obj.progress : 0;
  const xpReward =
    typeof obj.xpReward === "number" && obj.xpReward > 0
      ? Math.min(500, Math.round(obj.xpReward))
      : 75;

  return {
    id,
    title,
    category,
    targetDate,
    notes: typeof obj.notes === "string" && obj.notes.trim() ? obj.notes.trim() : undefined,
    milestones,
    progress: computeGoalProgress(milestones, rawProgress, done),
    done,
    xpReward,
    createdAt: typeof obj.createdAt === "number" ? obj.createdAt : Date.now(),
  };
}

export function loadGoalsLocal(userId: string): GoalItem[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeGoal)
      .filter((g): g is GoalItem => g !== null)
      .sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function saveGoalsLocal(userId: string, goals: GoalItem[]): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(goals));
  } catch {
    // Ignore storage quota errors
  }
}

function openGoalsDb(): Promise<IDBDatabase> {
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
    req.onerror = () => reject(req.error || new Error("Failed to open goals DB"));
  });
}

export async function loadGoalsIDB(userId: string): Promise<GoalItem[] | null> {
  try {
    const db = await openGoalsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(userId);
      req.onsuccess = () => {
        if (!Array.isArray(req.result)) {
          resolve(null);
          return;
        }
        const cleaned = req.result
          .map(sanitizeGoal)
          .filter((g): g is GoalItem => g !== null)
          .sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt - a.createdAt);
        resolve(cleaned);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveGoalsIDB(userId: string, goals: GoalItem[]): Promise<void> {
  try {
    const db = await openGoalsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(goals, userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback saved in localStorage
  }
}
