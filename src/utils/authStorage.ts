import {
  ActiveSession,
  DEFAULT_SOUND_SETTINGS,
  TaskItem,
  UserWorkspaceData,
} from "../types";
import { generateId } from "./time";

const SESSION_KEY = "cp_active_session_v1";
const WORKSPACE_PREFIX = "cp_workspace_v1_";

export function createDefaultWorkspace(isGuest = false): UserWorkspaceData {
  const seedTasks: TaskItem[] = [
    {
      id: generateId(),
      mode: "daily",
      title: "Hydrate and review today's top 3 priorities",
      done: false,
      priority: "High",
      tag: "Habit",
      createdAt: Date.now(),
    },
    {
      id: generateId(),
      mode: "school",
      title: isGuest
        ? "Import weekly class timetable & exam dates into School Hub"
        : "Sync your weekly class timetable & upcoming exam dates",
      done: false,
      priority: "High",
      tag: "Setup",
      createdAt: Date.now(),
    },
  ];

  return {
    activeMode: "daily",
    tasks: seedTasks,
    schoolClasses: [],
    exams: [],
    studyPlan: [],
    scheduleBlocks: [],
    alarms: [],
    reminders: [],
    brainDump: "",
    flashcards: [],
    soundSettings: { ...DEFAULT_SOUND_SETTINGS, customTracks: [] },
  };
}

export function getActiveSession(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as ActiveSession) : null;
  } catch {
    return null;
  }
}

export function saveActiveSession(session: ActiveSession | null) {
  if (session === null) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

export function createGuestSession(): ActiveSession {
  const session: ActiveSession = {
    userId: "guest",
    email: "guest@local",
    displayName: "Guest",
    isGuest: true,
    authProvider: "guest",
    emailVerified: false,
  };
  saveActiveSession(session);
  return session;
}

export function loadUserWorkspace(userId: string): UserWorkspaceData {
  const fallback = createDefaultWorkspace(userId === "guest");
  try {
    const raw = localStorage.getItem(`${WORKSPACE_PREFIX}${userId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserWorkspaceData>;
    return {
      ...fallback,
      ...parsed,
      soundSettings: {
        ...DEFAULT_SOUND_SETTINGS,
        ...(parsed.soundSettings || {}),
        customTracks: Array.isArray(parsed.soundSettings?.customTracks)
          ? parsed.soundSettings.customTracks
          : [],
      },
    };
  } catch {
    return fallback;
  }
}

export function saveUserWorkspace(userId: string, data: UserWorkspaceData) {
  try {
    localStorage.setItem(`${WORKSPACE_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}
