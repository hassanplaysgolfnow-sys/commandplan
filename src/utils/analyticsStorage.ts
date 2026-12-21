import { FocusAnalyticsState, ModeId } from "../types";
import { getTodayIso } from "./time";

const STORAGE_PREFIX = "cp_analytics_v1_";

export const EMPTY_ANALYTICS: FocusAnalyticsState = {
  focusSessions: [],
  taskCompletions: [],
};

export function loadAnalyticsLocal(userId: string): FocusAnalyticsState {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return EMPTY_ANALYTICS;
    const parsed = JSON.parse(raw) as Partial<FocusAnalyticsState>;
    return {
      focusSessions: Array.isArray(parsed.focusSessions) ? parsed.focusSessions.slice(-500) : [],
      taskCompletions: Array.isArray(parsed.taskCompletions)
        ? parsed.taskCompletions.slice(-1000)
        : [],
    };
  } catch {
    return EMPTY_ANALYTICS;
  }
}

export function saveAnalyticsLocal(userId: string, state: FocusAnalyticsState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function appendFocusSession(
  prev: FocusAnalyticsState,
  mode: ModeId,
  minutes: number,
  now = new Date()
): FocusAnalyticsState {
  return {
    ...prev,
    focusSessions: [
      ...prev.focusSessions,
      {
        id: `${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
        mode,
        minutes: Math.max(1, Math.round(minutes)),
        completedAt: now.getTime(),
        dateIso: getTodayIso(now),
      },
    ].slice(-500),
  };
}

export function appendTaskCompletion(
  prev: FocusAnalyticsState,
  taskId: string,
  mode: ModeId,
  now = new Date()
): FocusAnalyticsState {
  return {
    ...prev,
    taskCompletions: [
      ...prev.taskCompletions,
      {
        taskId,
        mode,
        completedAt: now.getTime(),
        hour: now.getHours(),
        dateIso: getTodayIso(now),
      },
    ].slice(-1000),
  };
}

export function getFocusMinutesToday(state: FocusAnalyticsState, todayIso = getTodayIso()): number {
  return state.focusSessions
    .filter((s) => s.dateIso === todayIso)
    .reduce((sum, s) => sum + s.minutes, 0);
}
