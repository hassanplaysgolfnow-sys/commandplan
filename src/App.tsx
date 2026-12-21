import {
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailLink,
  signOut,
} from "firebase/auth";
import { Loader2, MailCheck } from "lucide-react";
import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AICoachSidebar } from "./components/AICoachSidebar";
import { AlarmsRemindersPanel } from "./components/AlarmsRemindersPanel";
import { AlertBannerList } from "./components/AlertBannerList";
import { AnalyticsPanel } from "./components/AnalyticsPanel";
import { AuthScreen, EMAIL_SIGNIN_STORAGE_KEY } from "./components/AuthScreen";
import { BrainDumpCard } from "./components/BrainDumpCard";
import { ChecklistPanel } from "./components/ChecklistPanel";
import { CommandPalette } from "./components/CommandPalette";
import { ConfettiBurst } from "./components/ConfettiBurst";
import { DailyMotivationCard } from "./components/DailyMotivationCard";
import { DailySchedulePanel } from "./components/DailySchedulePanel";
import { DashboardGreetingStrip } from "./components/DashboardGreetingStrip";
import { DashboardNextUpCard } from "./components/DashboardNextUpCard";
import { ExtensionExporterModal } from "./components/ExtensionExporterModal";
import { FocusShieldPanel } from "./components/FocusShieldPanel";
import { FocusTimer } from "./components/FocusTimer";
import { GoalsPanel } from "./components/GoalsPanel";
import { GreetingHeader } from "./components/GreetingHeader";
import { HeaderBar } from "./components/HeaderBar";
import { MemberPerksModal } from "./components/MemberPerksModal";
import { ModeSwitcher } from "./components/ModeSwitcher";
import {
  IOSInstallGuideModal,
  OfflineIndicator,
  OfflineReadyToast,
  PWAInstallBanner,
  PWAUpdateToast,
} from "./components/PWAControls";
import { RingingAlarmModal } from "./components/RingingAlarmModal";
import { ScheduleExportModal } from "./components/ScheduleExportModal";
import { SchoolExamsHub } from "./components/SchoolExamsHub";
import { SidebarNav } from "./components/SidebarNav";
import { RoleOnboardingGate } from "./components/RoleOnboardingGate";
import { SoundSettingsModal } from "./components/SoundSettingsModal";
import { AITestStudioModal, TestStudioInitialConfig } from "./components/TestStudioPanel";
import { WindowsDownloadModal } from "./components/WindowsDownloadModal";
import { YearCalendarPanel } from "./components/YearCalendarPanel";
import { auth } from "./firebase";
import {
  useOfflineReadyToast,
  useOnlineStatus,
  usePWAInstall,
  useSWUpdate,
} from "./hooks/usePWAInstall";
import { useThemePreference } from "./hooks/useThemePreference";
import {
  ActiveSession,
  AIPersona,
  AlarmItem,
  AlertBanner,
  DayOfWeek,
  ExamItem,
  FlashcardDeck,
  GeneratedTest,
  FocusAnalyticsState,
  FocusShieldState,
  GoalCategory,
  GoalItem,
  MemberAccentId,
  MODES,
  ModeId,
  MomentumState,
  NavSection,
  PhotoAttachment,
  ProposedChange,
  ScheduleBlock,
  SchoolClass,
  ShieldScope,
  SoundSettings,
  SRSRating,
  StudyPlanItem,
  TaskStatus,
  ThemePreference,
  UserWorkspaceData,
  YearCalendarEvent,
  YearEventCategory,
} from "./types";
import {
  playAlertSound,
  registerNotificationServiceWorker,
  sendDeviceNotification,
  startAlarmLoop,
  stopAlarmLoop,
} from "./utils/audio";
import {
  appendFocusSession,
  appendTaskCompletion,
  getFocusMinutesToday,
  loadAnalyticsLocal,
  saveAnalyticsLocal,
} from "./utils/analyticsStorage";
import {
  getActiveSession,
  loadUserWorkspace,
  saveActiveSession,
  saveUserWorkspace,
} from "./utils/authStorage";
import {
  ensureUserProfile,
  fetchFirestoreWorkspace,
  saveFirestoreWorkspace,
} from "./utils/firestoreWorkspace";
import {
  countDueCards,
  loadFlashcardDecksIDB,
  loadFlashcardDecksLocal,
  saveFlashcardDecksIDB,
  saveFlashcardDecksLocal,
  SRS_INTERVALS,
} from "./utils/flashcardStorage";
import {
  computeActiveShieldStatus,
  isValidDomain,
  loadFocusShieldIDB,
  loadFocusShieldLocal,
  normalizeDomain,
  recordActiveShieldMinute,
  recordShieldDistractionAlert,
  saveFocusShieldIDB,
  saveFocusShieldLocal,
} from "./utils/focusShieldStorage";
import {
  computeGoalProgress,
  loadGoalsIDB,
  loadGoalsLocal,
  saveGoalsIDB,
  saveGoalsLocal,
} from "./utils/goalsStorage";
import { loadGeneratedTests, saveGeneratedTests } from "./utils/testStorage";
import { RolePowerWorkspace } from "./components/RolePowerWorkspace";
import {
  AIPersonaPresetId,
  getRoleDefinition,
  getRoleVersionPreset,
  loadRoleProfile,
  loadSavedAIPrompts,
  resolveEffectiveRoleTheme,
  RoleProfileState,
  SavedAIPrompt,
  saveRoleProfile,
  saveSavedAIPrompts,
} from "./utils/roleProfiles";
import {
  loadWorkerHubState,
  saveWorkerHubState,
  WorkerHubState,
} from "./utils/roleHubStorage";
import {
  getMemberAccentTheme,
  loadMemberAccentId,
  MEMBER_WELCOME_XP,
  MEMBER_XP_MULTIPLIER,
  saveMemberAccentId,
} from "./utils/memberPerks";
import { StartMyDayModal } from "./components/StartMyDayModal";
import { STREAK_FREEZE_COST_XP } from "./utils/achievements";
import {
  awardMomentumXp,
  loadMomentumIDB,
  loadMomentumLocal,
  purchaseStreakFreezeToken,
  saveMomentumIDB,
  saveMomentumLocal,
} from "./utils/momentumStorage";
import {
  deletePhotoAttachment,
  fileToPhotoAttachment,
  loadUserPhotos,
  savePhotoAttachment,
} from "./utils/photoStorage";
import {
  isValidIsoDate,
  loadYearEventsIDB,
  loadYearEventsLocal,
  saveYearEventsIDB,
  saveYearEventsLocal,
  YEAR_EVENT_CATEGORY_META,
} from "./utils/yearCalendarStorage";
import {
  addMinutesToNow,
  formatTime24To12,
  generateId,
  getCurrentDayOfWeek,
  getTodayIso,
  minutesToTime,
  normalizeDay,
  parseLocalDateTimeMs,
  timeToMinutes,
} from "./utils/time";

interface WorkspaceProps {
  session: ActiveSession;
  onSignOut: () => void;
  onRefreshVerification: () => Promise<void>;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  resolvedTheme: "dark" | "light";
  systemThemeLabel: string;
}

const SECTION_HEADINGS: Record<NavSection, { title: string; description: string }> = {
  dashboard: {
    title: "CommandPlan Workspace",
    description: "Daily checklists, time-blocking, alarms, and AI study planner in one view",
  },
  checklist: {
    title: "Checklist",
    description: "Focus on your active priorities for this mode",
  },
  notes: {
    title: "Brain Dump",
    description: "Capture notes, paste screenshots, and turn thoughts into tasks or flashcards",
  },
  schedule: {
    title: "Schedule",
    description: "Time-block your day alongside classes and study sessions",
  },
  calendar: {
    title: "Year Calendar",
    description: "Annual overview of events, exams, deadlines, and active days",
  },
  goals: {
    title: "Goals",
    description: "Track long-term targets, break them into milestones, and earn bonus XP",
  },
  school: {
    title: "School & Exam Hub",
    description: "Import timetables, inspect exam readiness, and manage revision checklists",
  },
  alarms: {
    title: "Alarms & Timed Reminders",
    description: "Timestamp-accurate alarms and native desktop notifications",
  },
  focus: {
    title: "Focus Sprint",
    description: "Deep work countdown timer paired with your focus checklist",
  },
  shield: {
    title: "Focus Shield · App & Site Blocker",
    description: "Tab-leave laptop alerts, Strict Lock, Browser Extension, and downloadable Desktop App Blocker Kit",
  },
  analytics: {
    title: "Analytics & Insights",
    description: "Focus hours by mode, weekly completions, peak productivity hour, and exam readiness",
  },
};

function CommandPlanWorkspace({
  session,
  onSignOut,
  onRefreshVerification,
  themePreference,
  onChangeTheme,
  resolvedTheme,
  systemThemeLabel,
}: WorkspaceProps) {
  const [workspace, setWorkspace] = useState<UserWorkspaceData>(() =>
    loadUserWorkspace(session.userId)
  );
  const [cloudReady, setCloudReady] = useState<boolean>(
    session.isGuest || !session.emailVerified
  );
  const [verificationSent, setVerificationSent] = useState(false);

  const skipNextCloudWriteRef = useRef<boolean>(true);
  const saveTimerRef = useRef<number | null>(null);

  // Hydrate from Firestore once for verified signed-in users
  useEffect(() => {
    if (session.isGuest || !session.emailVerified) {
      setCloudReady(true);
      return;
    }

    let cancelled = false;
    setCloudReady(false);

    (async () => {
      try {
        await ensureUserProfile(session.userId, session.email, session.displayName);
        const remote = await fetchFirestoreWorkspace(session.userId);
        if (cancelled) return;
        if (remote) {
          skipNextCloudWriteRef.current = true;
          setWorkspace(remote);
          saveUserWorkspace(session.userId, remote);
        } else {
          const localInitial = loadUserWorkspace(session.userId);
          await saveFirestoreWorkspace(session.userId, localInitial);
        }
      } catch (err) {
        console.error("Cloud sync load error:", err);
      } finally {
        if (!cancelled) {
          setCloudReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session.userId, session.email, session.displayName, session.isGuest, session.emailVerified]);

  // Save locally immediately and debounce Firestore writes (>= 1.2s)
  useEffect(() => {
    saveUserWorkspace(session.userId, workspace);

    if (session.isGuest || !session.emailVerified || !cloudReady) return;
    if (skipNextCloudWriteRef.current) {
      skipNextCloudWriteRef.current = false;
      return;
    }

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void saveFirestoreWorkspace(session.userId, workspace).catch((err) => {
        console.error("Cloud sync write error:", err);
      });
    }, 1200);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [workspace, session.userId, session.isGuest, session.emailVerified, cloudReady]);

  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const val =
        localStorage.getItem("cp_sidebar_collapsed_v1") ??
        localStorage.getItem("cp_sidebar_collapsed");
      return val === "1";
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [windowsModalOpen, setWindowsModalOpen] = useState<boolean>(false);
  const [testStudioOpen, setTestStudioOpen] = useState<boolean>(false);
  const [testStudioConfig, setTestStudioConfig] = useState<TestStudioInitialConfig | null>(null);
  const [roleSetupOpen, setRoleSetupOpen] = useState<boolean>(false);
  const [startMyDayOpen, setStartMyDayOpen] = useState<boolean>(false);

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(() => getCurrentDayOfWeek());
  const [aiPanelOpen, setAiPanelOpen] = useState<boolean>(false);
  const [aiPromptRequest, setAiPromptRequest] = useState<{
    id: string;
    text: string;
    persona?: AIPersona;
  } | null>(null);
  const [aiUndoSnapshot, setAiUndoSnapshot] = useState<{
    workspace: UserWorkspaceData;
    focusShield: FocusShieldState;
    yearEvents: YearCalendarEvent[];
    goals: GoalItem[];
    themePreference: ThemePreference;
    activeSection: NavSection;
    selectedDay: DayOfWeek;
  } | null>(null);

  // Persistent Focus Sprint timer state (survives switching between sections)
  const [focusDurationMinutes, setFocusDurationMinutes] = useState<number>(25);
  const [focusSecondsLeft, setFocusSecondsLeft] = useState<number>(25 * 60);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);
  const focusEndTimestampRef = useRef<number | null>(null);
  const focusCompletedRef = useRef<boolean>(false);

  // Focus Shield state persisted per user account in localStorage + IndexedDB
  const [focusShield, setFocusShield] = useState<FocusShieldState>(() =>
    loadFocusShieldLocal(session.userId)
  );
  const shieldDirtyRef = useRef<boolean>(false);
  const [extensionModalOpen, setExtensionModalOpen] = useState<boolean>(false);
  const [shieldClockNow, setShieldClockNow] = useState<number>(() => Date.now());
  const shieldLastSecondMsRef = useRef<number | null>(null);
  const shieldAccumSecRef = useRef<number>(0);

  const [soundModalOpen, setSoundModalOpen] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [distractionFree, setDistractionFree] = useState<boolean>(false);
  const [alerts, setAlerts] = useState<AlertBanner[]>([]);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });

  // IndexedDB photo attachments (tasks & brain dump) + Momentum Engine state
  const [photos, setPhotos] = useState<PhotoAttachment[]>([]);
  const [momentum, setMomentum] = useState<MomentumState>(() =>
    loadMomentumLocal(session.userId)
  );
  const momentumDirtyRef = useRef<boolean>(false);
  const [momentumHydrated, setMomentumHydrated] = useState<boolean>(false);
  const [perksModalOpen, setPerksModalOpen] = useState<boolean>(false);
  const [memberAccentId, setMemberAccentId] = useState<MemberAccentId>(() =>
    loadMemberAccentId(session.userId)
  );
  const [justLeveledUp, setJustLeveledUp] = useState<boolean>(false);
  const [confettiKey, setConfettiKey] = useState<number>(0);

  // Full Year custom events persisted in localStorage + IndexedDB
  const [yearEvents, setYearEvents] = useState<YearCalendarEvent[]>(() =>
    loadYearEventsLocal(session.userId)
  );
  const yearEventsDirtyRef = useRef<boolean>(false);

  // Personal Goals & Achievements persisted in localStorage + IndexedDB
  const [goals, setGoals] = useState<GoalItem[]>(() => loadGoalsLocal(session.userId));
  const goalsDirtyRef = useRef<boolean>(false);

  // Active Recall Flashcard Decks (SRS) persisted in localStorage + IndexedDB
  const [flashcardDecks, setFlashcardDecks] = useState<FlashcardDeck[]>(() =>
    loadFlashcardDecksLocal(session.userId)
  );
  const flashcardDecksDirtyRef = useRef<boolean>(false);

  // Saved AI-generated quizzes & printable tests
  const [savedTests, setSavedTests] = useState<GeneratedTest[]>(() =>
    loadGeneratedTests(session.userId)
  );

  // Role, 3-version preset, theme pack, and AI perk preferences
  const [roleProfile, setRoleProfile] = useState<RoleProfileState>(() =>
    loadRoleProfile(session.userId)
  );
  const [savedPrompts, setSavedPrompts] = useState<SavedAIPrompt[]>(() =>
    loadSavedAIPrompts(session.userId)
  );
  const [workerHub, setWorkerHub] = useState<WorkerHubState>(() =>
    loadWorkerHubState(session.userId, getTodayIso())
  );
  const [pendingTimetableFile, setPendingTimetableFile] = useState<File | null>(null);

  // Focus & Completion Analytics persisted in localStorage
  const [analytics, setAnalytics] = useState<FocusAnalyticsState>(() =>
    loadAnalyticsLocal(session.userId)
  );

  // Installable PWA & offline state
  const pwa = usePWAInstall();
  const swUpdate = useSWUpdate();
  const offlineReady = useOfflineReadyToast();
  const isOnline = useOnlineStatus();
  const [iosInstallOpen, setIosInstallOpen] = useState(false);

  const firedEventsRef = useRef<Set<string>>(new Set());
  const lastCheckMsRef = useRef<number>(Date.now());

  const {
    activeMode,
    tasks,
    schoolClasses,
    exams,
    studyPlan,
    scheduleBlocks,
    alarms,
    reminders,
    brainDump,
    flashcards,
    soundSettings,
  } = workspace;

  const isSignedInMember = !session.isGuest;
  const activeRoleDef = getRoleDefinition(roleProfile.role);
  const activeRoleVersion = getRoleVersionPreset(roleProfile.role, roleProfile.version);
  const effectiveRoleTheme = resolveEffectiveRoleTheme(roleProfile, isSignedInMember);
  const baseModeConfig = MODES.find((m) => m.id === activeMode) || MODES[0];
  const activeMemberTheme = isSignedInMember ? getMemberAccentTheme(memberAccentId) : null;
  const useRolePack = isSignedInMember && roleProfile.themePack !== "role-basic";
  const currentModeConfig = useRolePack
    ? {
        ...baseModeConfig,
        accent: effectiveRoleTheme.accent,
        lightAccent: effectiveRoleTheme.lightAccent,
      }
    : activeMemberTheme
      ? {
          ...baseModeConfig,
          accent: activeMemberTheme.accent,
          lightAccent: activeMemberTheme.lightAccent,
        }
      : {
          ...baseModeConfig,
          accent: isSignedInMember ? baseModeConfig.accent : effectiveRoleTheme.accent,
          lightAccent: isSignedInMember ? baseModeConfig.lightAccent : effectiveRoleTheme.lightAccent,
        };
  const textAccentColor =
    resolvedTheme === "dark" ? currentModeConfig.accent : currentModeConfig.lightAccent;
  const schoolAccentColor = activeMode === "school" ? "#a855f7" : currentModeConfig.accent;
  const schoolTextAccentColor =
    resolvedTheme === "dark"
      ? schoolAccentColor
      : activeMode === "school"
      ? "#7e22ce"
      : currentModeConfig.lightAccent;

  const updateWorkspace = useCallback(
    (updater: (prev: UserWorkspaceData) => UserWorkspaceData) => {
      setWorkspace((prev) => updater(prev));
    },
    []
  );

  const updateFocusShield = useCallback(
    (updater: (prev: FocusShieldState) => FocusShieldState) => {
      shieldDirtyRef.current = true;
      setFocusShield((prev) => updater(prev));
    },
    []
  );

  // Hydrate Focus Shield from IndexedDB on load, and persist every change to localStorage + IndexedDB
  useEffect(() => {
    let cancelled = false;
    shieldDirtyRef.current = false;
    (async () => {
      const stored = await loadFocusShieldIDB(session.userId);
      if (!cancelled && stored && !shieldDirtyRef.current) {
        setFocusShield(stored);
        saveFocusShieldLocal(session.userId, stored);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.userId]);

  useEffect(() => {
    saveFocusShieldLocal(session.userId, focusShield);
    void saveFocusShieldIDB(session.userId, focusShield);
  }, [session.userId, focusShield]);

  // Hydrate and persist Flashcard Decks (SRS)
  useEffect(() => {
    let cancelled = false;
    flashcardDecksDirtyRef.current = false;
    (async () => {
      const stored = await loadFlashcardDecksIDB(session.userId);
      if (!cancelled && stored && stored.length > 0 && !flashcardDecksDirtyRef.current) {
        setFlashcardDecks(stored);
        saveFlashcardDecksLocal(session.userId, stored);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.userId]);

  useEffect(() => {
    saveFlashcardDecksLocal(session.userId, flashcardDecks);
    void saveFlashcardDecksIDB(session.userId, flashcardDecks);
  }, [session.userId, flashcardDecks]);

  // Persist Focus & Completion Analytics
  useEffect(() => {
    saveAnalyticsLocal(session.userId, analytics);
  }, [session.userId, analytics]);

  // Persist AI-generated quizzes & tests
  useEffect(() => {
    saveGeneratedTests(session.userId, savedTests);
  }, [session.userId, savedTests]);

  // Persist role profile & saved AI prompts and apply member CSS variables
  useEffect(() => {
    saveRoleProfile(session.userId, roleProfile);
  }, [session.userId, roleProfile]);

  useEffect(() => {
    saveSavedAIPrompts(session.userId, savedPrompts);
  }, [session.userId, savedPrompts]);

  useEffect(() => {
    saveWorkerHubState(session.userId, workerHub);
  }, [session.userId, workerHub]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.setProperty("--cp-accent", textAccentColor);
    const tint =
      resolvedTheme === "dark"
        ? effectiveRoleTheme.surfaceTintDark
        : effectiveRoleTheme.surfaceTintLight;
    const glow =
      resolvedTheme === "dark"
        ? effectiveRoleTheme.surfaceGlowDark
        : effectiveRoleTheme.surfaceGlowLight;
    const borderAccent =
      resolvedTheme === "dark"
        ? effectiveRoleTheme.borderAccentDark
        : effectiveRoleTheme.borderAccentLight;
    root.style.setProperty("--cp-surface-tint", isSignedInMember ? tint : "transparent");
    root.style.setProperty("--cp-surface-glow", isSignedInMember ? glow : "transparent");
    root.style.setProperty(
      "--cp-border-accent",
      isSignedInMember ? borderAccent : resolvedTheme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.07)"
    );
  }, [
    textAccentColor,
    resolvedTheme,
    effectiveRoleTheme.surfaceTintDark,
    effectiveRoleTheme.surfaceTintLight,
    effectiveRoleTheme.surfaceGlowDark,
    effectiveRoleTheme.surfaceGlowLight,
    effectiveRoleTheme.borderAccentDark,
    effectiveRoleTheme.borderAccentLight,
    isSignedInMember,
  ]);

  // Hydrate photo attachments from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await loadUserPhotos(session.userId);
      if (!cancelled) setPhotos(loaded);
    })();
    return () => {
      cancelled = true;
    };
  }, [session.userId]);

  const updateMomentum = useCallback((updater: (prev: MomentumState) => MomentumState) => {
    momentumDirtyRef.current = true;
    setMomentum((prev) => updater(prev));
  }, []);

  // Hydrate & persist Momentum Engine state (localStorage + IndexedDB)
  useEffect(() => {
    let cancelled = false;
    momentumDirtyRef.current = false;
    setMomentumHydrated(false);
    setMemberAccentId(loadMemberAccentId(session.userId));
    (async () => {
      const stored = await loadMomentumIDB(session.userId);
      if (!cancelled) {
        if (stored && !momentumDirtyRef.current) {
          setMomentum(stored);
          saveMomentumLocal(session.userId, stored);
        }
        setMomentumHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.userId]);

  useEffect(() => {
    saveMomentumLocal(session.userId, momentum);
    void saveMomentumIDB(session.userId, momentum);
  }, [session.userId, momentum]);

  // Hydrate & persist Full Year Calendar events (localStorage + IndexedDB)
  useEffect(() => {
    let cancelled = false;
    yearEventsDirtyRef.current = false;
    (async () => {
      const stored = await loadYearEventsIDB(session.userId);
      if (!cancelled && stored && !yearEventsDirtyRef.current) {
        setYearEvents(stored);
        saveYearEventsLocal(session.userId, stored);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.userId]);

  useEffect(() => {
    saveYearEventsLocal(session.userId, yearEvents);
    void saveYearEventsIDB(session.userId, yearEvents);
  }, [session.userId, yearEvents]);

  const handleSaveYearEvent = useCallback((event: YearCalendarEvent) => {
    yearEventsDirtyRef.current = true;
    setYearEvents((prev) => {
      const exists = prev.some((e) => e.id === event.id);
      const next = exists
        ? prev.map((e) => (e.id === event.id ? event : e))
        : [...prev, event];
      return next.sort(
        (a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || "")
      );
    });
  }, []);

  const handleDeleteYearEvent = useCallback((id: string) => {
    yearEventsDirtyRef.current = true;
    setYearEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  // Hydrate & persist Goals & Achievements (localStorage + IndexedDB)
  useEffect(() => {
    let cancelled = false;
    goalsDirtyRef.current = false;
    (async () => {
      const stored = await loadGoalsIDB(session.userId);
      if (!cancelled && stored && !goalsDirtyRef.current) {
        setGoals(stored);
        saveGoalsLocal(session.userId, stored);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.userId]);

  useEffect(() => {
    saveGoalsLocal(session.userId, goals);
    void saveGoalsIDB(session.userId, goals);
  }, [session.userId, goals]);

  const handleSaveGoal = useCallback((goal: GoalItem) => {
    goalsDirtyRef.current = true;
    setGoals((prev) => {
      const exists = prev.some((g) => g.id === goal.id);
      return exists ? prev.map((g) => (g.id === goal.id ? goal : g)) : [goal, ...prev];
    });
  }, []);

  const handleDeleteGoal = useCallback((id: string) => {
    goalsDirtyRef.current = true;
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const handleUpdateGoalProgress = useCallback((goalId: string, progress: number) => {
    goalsDirtyRef.current = true;
    setGoals((prev) =>
      prev.map((g) =>
        g.id === goalId ? { ...g, progress: Math.max(0, Math.min(100, Math.round(progress))) } : g
      )
    );
  }, []);

  const photosByTask = useMemo(() => {
    const map: Record<string, PhotoAttachment[]> = {};
    for (const p of photos) {
      if (p.scope === "task") {
        if (!map[p.ownerId]) map[p.ownerId] = [];
        map[p.ownerId].push(p);
      }
    }
    return map;
  }, [photos]);

  const brainDumpPhotos = useMemo(
    () => photos.filter((p) => p.scope === "brain-dump"),
    [photos]
  );

  const handleAttachPhotosToOwner = useCallback(
    async (scope: "task" | "brain-dump", ownerId: string, files: File[]) => {
      const imgs = files.filter((f) => f.type.startsWith("image/"));
      if (imgs.length === 0) return;
      const created = await Promise.all(
        imgs.map((f) => fileToPhotoAttachment(f, session.userId, scope, ownerId))
      );
      await Promise.all(created.map((att) => savePhotoAttachment(att)));
      setPhotos((prev) => [...prev, ...created]);
    },
    [session.userId]
  );

  const handleRemovePhoto = useCallback((photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    void deletePhotoAttachment(photoId);
  }, []);

  // Global Ctrl+K / Cmd+K Command Palette & Escape-to-close modal shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape" && !e.defaultPrevented) {
        if (testStudioOpen) {
          setTestStudioOpen(false);
        } else if (startMyDayOpen) {
          setStartMyDayOpen(false);
        } else if (roleSetupOpen) {
          setRoleSetupOpen(false);
        } else if (windowsModalOpen) {
          setWindowsModalOpen(false);
        } else if (perksModalOpen) {
          setPerksModalOpen(false);
        } else if (extensionModalOpen) {
          setExtensionModalOpen(false);
        } else if (exportModalOpen) {
          setExportModalOpen(false);
        } else if (soundModalOpen) {
          setSoundModalOpen(false);
        } else if (iosInstallOpen) {
          setIosInstallOpen(false);
        } else if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    testStudioOpen,
    startMyDayOpen,
    roleSetupOpen,
    windowsModalOpen,
    perksModalOpen,
    extensionModalOpen,
    exportModalOpen,
    soundModalOpen,
    iosInstallOpen,
    mobileMenuOpen,
  ]);

  const handleToggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("cp_sidebar_collapsed_v1", next ? "1" : "0");
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const pushAlert = useCallback(
    (
      title: string,
      message: string,
      kind: AlertBanner["kind"],
      accent = currentModeConfig.accent,
      requireInteraction = false
    ) => {
      const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const id = generateId();
      setAlerts((prev) => [{ id, title, message, accent, kind, timestamp }, ...prev].slice(0, 4));
      void sendDeviceNotification(title, message, {
        requireInteraction,
        tag: `commandplan-${kind}-${id}`,
      });
      window.setTimeout(() => {
        setAlerts((prev) => prev.filter((a) => a.id !== id));
      }, 9000);
    },
    [currentModeConfig.accent]
  );

  useEffect(() => {
    void registerNotificationServiceWorker();
  }, []);

  // Handle native Windows taskbar shortcut URLs: /?view=sprint | /?view=checklist | /?view=ai
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const view = params.get("view");
    if (!view) return;
    if (view === "sprint") {
      setActiveSection("focus");
    } else if (view === "checklist") {
      setActiveSection("checklist");
    } else if (view === "ai") {
      setAiPanelOpen(true);
    }
    params.delete("view");
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);
  }, []);

  const handleRequestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotificationPermission(perm);
      if (perm === "granted") {
        void playAlertSound(soundSettings.reminderSoundId, soundSettings.muted, soundSettings.volume);
        pushAlert(
          "Device Notifications Enabled",
          "CommandPlan will display native laptop notifications for alarms, reminders, and classes.",
          "test"
        );
      }
    } catch {
      // Ignore permission dialog errors
    }
  };

  const handleTestAlert = useCallback(() => {
    void playAlertSound(soundSettings.reminderSoundId, soundSettings.muted, soundSettings.volume);
    pushAlert(
      "CommandPlan Laptop Notification",
      "Your device OS notification and custom alert sound are working.",
      "test"
    );
  }, [soundSettings.reminderSoundId, soundSettings.muted, soundSettings.volume, pushAlert]);

  // Drift-free timestamp-delta watcher for Alarms, Reminders, Schedule Blocks, and Class Alerts
  useEffect(() => {
    const checkTick = () => {
      const nowMs = Date.now();

      // 1. Check Timed Reminders via exact epoch timestamp comparison
      const dueReminders = reminders.filter((r) => {
        if (r.triggered) return false;
        const targetMs = r.targetTimestamp ?? parseLocalDateTimeMs(r.targetDate, r.targetTime);
        if (!Number.isFinite(targetMs)) return false;
        return nowMs >= targetMs && nowMs - targetMs < 12 * 3600 * 1000;
      });

      if (dueReminders.length > 0) {
        updateWorkspace((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            dueReminders.some((d) => d.id === r.id) ? { ...r, triggered: true } : r
          ),
        }));
        dueReminders.forEach((rem) => {
          void playAlertSound(
            soundSettings.reminderSoundId,
            soundSettings.muted,
            soundSettings.volume
          );
          pushAlert("Timed Reminder", rem.label, "reminder", "#38bdf8");
        });
      }

      // 2. Sweep minute boundaries since last check (handles throttled background tabs)
      const sweepStartMs = Math.max(lastCheckMsRef.current, nowMs - 15 * 60 * 1000);
      const startMinute = Math.floor(sweepStartMs / 60000) * 60000;
      const endMinute = Math.floor(nowMs / 60000) * 60000;

      for (let ts = startMinute; ts <= endMinute; ts += 60000) {
        const d = new Date(ts);
        const todayIso = getTodayIso(d);
        const todayDay = getCurrentDayOfWeek(d);
        const hh = String(d.getHours()).padStart(2, "0");
        const mm = String(d.getMinutes()).padStart(2, "0");
        const currentHHMM = `${hh}:${mm}`;
        const minuteKey = `${todayIso}-${currentHHMM}`;

        for (const alarm of alarms) {
          if (!alarm.enabled) continue;
          const dayMatches = alarm.days.length === 0 || alarm.days.includes(todayDay);
          const eventKey = `alarm-${alarm.id}-${minuteKey}`;
          if (dayMatches && alarm.time === currentHHMM && !firedEventsRef.current.has(eventKey)) {
            firedEventsRef.current.add(eventKey);
            setRingingAlarm(alarm);
            const soundId = alarm.soundId || soundSettings.alarmSoundId;
            void startAlarmLoop(soundId, soundSettings.muted, soundSettings.volume);
            void sendDeviceNotification(
              `Alarm: ${alarm.label}`,
              `It is ${formatTime24To12(alarm.time)} — Click to snooze or dismiss.`,
              { requireInteraction: true, tag: `commandplan-alarm-${alarm.id}` }
            );
          }
        }

        for (const blk of scheduleBlocks) {
          if (!blk.notifyOnStart || blk.day !== todayDay) continue;
          const eventKey = `block-${blk.id}-${minuteKey}`;
          if (blk.startTime === currentHHMM && !firedEventsRef.current.has(eventKey)) {
            firedEventsRef.current.add(eventKey);
            void playAlertSound(
              soundSettings.reminderSoundId,
              soundSettings.muted,
              soundSettings.volume
            );
            pushAlert(
              "Schedule Block Starting",
              `${blk.title} (${formatTime24To12(blk.startTime)} – ${formatTime24To12(blk.endTime)})`,
              "schedule",
              blk.color
            );
          }
        }

        for (const cls of schoolClasses) {
          if (cls.alertBeforeMinutes === null || cls.day !== todayDay) continue;
          const alertTime = minutesToTime(timeToMinutes(cls.startTime) - cls.alertBeforeMinutes);
          const eventKey = `class-${cls.id}-${minuteKey}`;
          if (alertTime === currentHHMM && !firedEventsRef.current.has(eventKey)) {
            firedEventsRef.current.add(eventKey);
            void playAlertSound(
              soundSettings.reminderSoundId,
              soundSettings.muted,
              soundSettings.volume
            );
            pushAlert(
              `Class in ${cls.alertBeforeMinutes}m`,
              `${cls.subject}${cls.roomOrNotes ? ` (${cls.roomOrNotes})` : ""} starts at ${formatTime24To12(cls.startTime)}`,
              "schedule",
              "#a855f7"
            );
          }
        }
      }

      lastCheckMsRef.current = nowMs;
    };

    checkTick();
    const timer = window.setInterval(checkTick, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        checkTick();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", checkTick);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", checkTick);
    };
  }, [alarms, reminders, scheduleBlocks, schoolClasses, soundSettings, pushAlert, updateWorkspace]);

  const triggerXpAward = useCallback(
    (
      deltaXp: number,
      options?: {
        taskId?: string;
        goalKey?: string;
        goalLabel?: string;
        incrementTask?: boolean;
        incrementSprint?: boolean;
      }
    ) => {
      updateMomentum((prev) => {
        const { next, leveledUp, streakSaved, awardedXp, alreadyClaimed } = awardMomentumXp(
          prev,
          deltaXp,
          {
            ...options,
            xpMultiplier: isSignedInMember ? MEMBER_XP_MULTIPLIER : 1,
            hasMonthlyStreakFreeze: isSignedInMember,
          }
        );
        if (alreadyClaimed) return prev;
        if (options?.goalLabel && awardedXp > 0) {
          pushAlert(
            `Goal Completed · +${awardedXp} XP`,
            `${options.goalLabel}${isSignedInMember ? " (includes 1.25× Member boost)" : ""}!`,
            "test"
          );
        }
        if (streakSaved) {
          pushAlert(
            "Streak Freeze Activated!",
            `Your member Streak Freeze protected your ${next.streakDays}-day streak. It refills next month.`,
            "test"
          );
        }
        if (leveledUp) {
          setJustLeveledUp(true);
          window.setTimeout(() => setJustLeveledUp(false), 3200);
          pushAlert(
            `Level ${next.level} Unlocked!`,
            `You reached Level ${next.level} (${next.xp} total XP) — keep the momentum going!`,
            "test"
          );
        }
        return next;
      });
    },
    [updateMomentum, pushAlert, isSignedInMember]
  );

  const handleClaimWelcomeBonus = useCallback(() => {
    if (!isSignedInMember) return;
    updateMomentum((prev) => {
      if (prev.welcomeBonusClaimed) return prev;
      const { next, leveledUp } = awardMomentumXp(prev, MEMBER_WELCOME_XP, {
        markWelcomeBonus: true,
        skipStreakUpdate: true,
      });
      if (leveledUp) {
        setJustLeveledUp(true);
        window.setTimeout(() => setJustLeveledUp(false), 3200);
      }
      pushAlert(
        "Member Welcome Bonus Claimed!",
        `Added +${MEMBER_WELCOME_XP} XP to your account. Enjoy 1.25× XP, your monthly Streak Freeze, and custom themes!`,
        "test"
      );
      return next;
    });
  }, [isSignedInMember, updateMomentum, pushAlert]);

  const handleSelectMemberAccent = useCallback(
    (nextAccent: MemberAccentId) => {
      if (!isSignedInMember) return;
      setMemberAccentId(nextAccent);
      saveMemberAccentId(session.userId, nextAccent);
    },
    [isSignedInMember, session.userId]
  );

  // Auto-grant one-time +100 Welcome XP bonus the first time a signed-in member opens CommandPlan
  useEffect(() => {
    if (!momentumHydrated || !isSignedInMember) return;
    if (momentum.welcomeBonusClaimed) return;
    handleClaimWelcomeBonus();
  }, [momentumHydrated, isSignedInMember, momentum.welcomeBonusClaimed, handleClaimWelcomeBonus]);

  const handleFocusComplete = useCallback(
    (minutes: number) => {
      void playAlertSound(soundSettings.focusSoundId, soundSettings.muted, soundSettings.volume);
      const earned = isSignedInMember
        ? Math.round(40 * MEMBER_XP_MULTIPLIER)
        : 40;
      triggerXpAward(40, { incrementSprint: true });
      setAnalytics((prev) => appendFocusSession(prev, activeMode, minutes));
      pushAlert(
        "Focus Sprint Complete",
        `Your ${minutes}-minute deep focus sprint finished (+${earned} XP${
          isSignedInMember ? " w/ 1.25× Member boost" : ""
        }). Take a quick break!`,
        "focus",
        "#f43f5e",
        true
      );
    },
    [soundSettings, pushAlert, triggerXpAward, isSignedInMember, activeMode]
  );

  // Persistent Focus Sprint timer loop (continues smoothly across section switches & background tabs)
  const syncFocusRemaining = useCallback(() => {
    if (!focusRunning || focusEndTimestampRef.current === null) return;
    const remaining = Math.max(0, Math.ceil((focusEndTimestampRef.current - Date.now()) / 1000));
    setFocusSecondsLeft(remaining);
    if (remaining <= 0) {
      focusEndTimestampRef.current = null;
      setFocusRunning(false);
      if (!focusCompletedRef.current) {
        focusCompletedRef.current = true;
        handleFocusComplete(focusDurationMinutes);
      }
    }
  }, [focusRunning, focusDurationMinutes, handleFocusComplete]);

  useEffect(() => {
    if (!focusRunning) return;
    syncFocusRemaining();
    const timer = window.setInterval(syncFocusRemaining, 250);
    const handleWake = () => syncFocusRemaining();
    document.addEventListener("visibilitychange", handleWake);
    window.addEventListener("focus", handleWake);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleWake);
      window.removeEventListener("focus", handleWake);
    };
  }, [focusRunning, syncFocusRemaining]);

  const handleSelectFocusDuration = useCallback((mins: number) => {
    focusEndTimestampRef.current = null;
    setFocusRunning(false);
    focusCompletedRef.current = false;
    setFocusDurationMinutes(mins);
    setFocusSecondsLeft(mins * 60);
  }, []);

  const handleToggleFocusRun = useCallback(() => {
    if (focusRunning) {
      if (focusEndTimestampRef.current !== null) {
        const remaining = Math.max(0, Math.ceil((focusEndTimestampRef.current - Date.now()) / 1000));
        setFocusSecondsLeft(remaining);
      }
      focusEndTimestampRef.current = null;
      setFocusRunning(false);
      return;
    }

    const startFrom = focusSecondsLeft === 0 ? focusDurationMinutes * 60 : focusSecondsLeft;
    if (focusSecondsLeft === 0) {
      setFocusSecondsLeft(startFrom);
    }
    focusCompletedRef.current = false;
    focusEndTimestampRef.current = Date.now() + startFrom * 1000;
    setFocusRunning(true);
    if (focusShield.autoFullscreenOnSprint && typeof document !== "undefined" && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    pushAlert(
      "Focus Sprint Started",
      `Stay locked in for ${Math.ceil(startFrom / 60)} min.${
        focusShield.tabGuardEnabled !== false ? " Tab-leave laptop alerts are armed." : ""
      }`,
      "focus",
      currentModeConfig.accent
    );
  }, [focusRunning, focusSecondsLeft, focusDurationMinutes, focusShield.autoFullscreenOnSprint, focusShield.tabGuardEnabled, pushAlert, currentModeConfig.accent]);

  const handleResetFocusTimer = useCallback(() => {
    focusEndTimestampRef.current = null;
    setFocusRunning(false);
    focusCompletedRef.current = false;
    setFocusSecondsLeft(focusDurationMinutes * 60);
  }, [focusDurationMinutes]);

  const handleDismissAlarm = () => {
    stopAlarmLoop();
    setRingingAlarm(null);
  };

  const handleSnoozeAlarm = (minutes: number) => {
    stopAlarmLoop();
    if (ringingAlarm) {
      const { targetTime, targetDate, targetTimestamp } = addMinutesToNow(minutes);
      updateWorkspace((prev) => ({
        ...prev,
        reminders: [
          ...prev.reminders,
          {
            id: generateId(),
            targetTime,
            targetDate,
            targetTimestamp,
            label: `Snoozed: ${ringingAlarm.label}`,
            triggered: false,
          },
        ],
      }));
      pushAlert("Alarm Snoozed", `${ringingAlarm.label} snoozed for ${minutes} minutes.`, "alarm");
    }
    setRingingAlarm(null);
  };

  const handleAddTask = (
    title: string,
    priority: "High" | "Normal",
    tag: string,
    modeOverride?: ModeId,
    initialPhotos?: PhotoAttachment[]
  ) => {
    const newTaskId = generateId();
    updateWorkspace((prev) => ({
      ...prev,
      tasks: [
        {
          id: newTaskId,
          mode: modeOverride || prev.activeMode,
          title,
          done: false,
          priority,
          tag,
          createdAt: Date.now(),
        },
        ...prev.tasks,
      ],
    }));
    if (initialPhotos && initialPhotos.length > 0) {
      const boundPhotos = initialPhotos.map((p) => ({
        ...p,
        scope: "task" as const,
        ownerId: newTaskId,
      }));
      void Promise.all(boundPhotos.map((p) => savePhotoAttachment(p)));
      setPhotos((prev) => [...prev, ...boundPhotos]);
    }
  };

  const handleImportResults = (payload: {
    classes: SchoolClass[];
    exams: ExamItem[];
    studyPlan: StudyPlanItem[];
    studyBlocks: ScheduleBlock[];
  }) => {
    updateWorkspace((prev) => ({
      ...prev,
      schoolClasses: [...prev.schoolClasses, ...payload.classes],
      exams: [...prev.exams, ...payload.exams],
      studyPlan: [...prev.studyPlan, ...payload.studyPlan],
      scheduleBlocks: [...prev.scheduleBlocks, ...payload.studyBlocks],
    }));
  };

  const handleCreateClassReminder = (cls: SchoolClass) => {
    const alertTime = minutesToTime(timeToMinutes(cls.startTime) - 15);
    const todayIso = getTodayIso();
    const targetTimestamp = parseLocalDateTimeMs(todayIso, alertTime);
    updateWorkspace((prev) => ({
      ...prev,
      schoolClasses: prev.schoolClasses.map((c) =>
        c.id === cls.id ? { ...c, alertBeforeMinutes: 15 } : c
      ),
      reminders: [
        ...prev.reminders,
        {
          id: generateId(),
          targetTime: alertTime,
          targetDate: todayIso,
          targetTimestamp: Number.isFinite(targetTimestamp) ? targetTimestamp : undefined,
          label: `Class in 15m: ${cls.subject} (${cls.day})`,
          triggered: false,
        },
      ],
    }));
    pushAlert(
      "Class Reminder Added",
      `Alert set 15m before ${cls.subject} on ${cls.day} (${formatTime24To12(alertTime)}).`,
      "schedule",
      "#a855f7"
    );
  };

  const handleCreateExamReminder = (exam: ExamItem) => {
    const targetTime = exam.time ? minutesToTime(timeToMinutes(exam.time) - 60) : "08:00";
    const targetTimestamp = parseLocalDateTimeMs(exam.date, targetTime);
    updateWorkspace((prev) => ({
      ...prev,
      reminders: [
        ...prev.reminders,
        {
          id: generateId(),
          targetTime,
          targetDate: exam.date,
          targetTimestamp: Number.isFinite(targetTimestamp) ? targetTimestamp : undefined,
          label: `Exam Alert: ${exam.subject} — ${exam.examTitle}`,
          triggered: false,
        },
      ],
    }));
    pushAlert(
      "Exam Reminder Added",
      `Reminder scheduled for ${exam.subject} (${exam.examTitle}) on ${exam.date}.`,
      "reminder",
      "#a855f7"
    );
  };

  const handleSaveBlock = (block: ScheduleBlock) => {
    updateWorkspace((prev) => {
      const exists = prev.scheduleBlocks.some((b) => b.id === block.id);
      return {
        ...prev,
        scheduleBlocks: exists
          ? prev.scheduleBlocks.map((b) => (b.id === block.id ? block : b))
          : [...prev.scheduleBlocks, block],
      };
    });
  };

  const handleSaveFlashcardDeck = useCallback((deck: FlashcardDeck) => {
    flashcardDecksDirtyRef.current = true;
    setFlashcardDecks((prev) => {
      const exists = prev.some((d) => d.id === deck.id);
      return exists ? prev.map((d) => (d.id === deck.id ? deck : d)) : [deck, ...prev];
    });
  }, []);

  const handleDeleteFlashcardDeck = useCallback((deckId: string) => {
    flashcardDecksDirtyRef.current = true;
    setFlashcardDecks((prev) => prev.filter((d) => d.id !== deckId));
  }, []);

  const handleSaveTest = useCallback((test: GeneratedTest) => {
    setSavedTests((prev) => {
      const exists = prev.some((t) => t.id === test.id);
      return exists ? prev.map((t) => (t.id === test.id ? test : t)) : [test, ...prev];
    });
  }, []);

  const handleDeleteTest = useCallback((testId: string) => {
    setSavedTests((prev) => prev.filter((t) => t.id !== testId));
  }, []);

  const handleAddMissedToFlashcards = useCallback(
    (subject: string, cards: Array<{ front: string; back: string }>) => {
      if (cards.length === 0) return;
      flashcardDecksDirtyRef.current = true;
      const cleanSub = subject.trim() || "General Study";
      setFlashcardDecks((prev) => {
        const existingIdx = prev.findIndex(
          (d) => d.subject.toLowerCase() === cleanSub.toLowerCase()
        );
        const newCards = cards.map((c) => ({
          id: generateId(),
          front: c.front,
          back: c.back,
          dueAt: 0,
          reps: 0,
          lastRating: "again" as const,
        }));
        if (existingIdx >= 0) {
          return prev.map((d, i) =>
            i === existingIdx ? { ...d, cards: [...newCards, ...d.cards] } : d
          );
        }
        return [
          { id: generateId(), subject: cleanSub, cards: newCards, createdAt: Date.now() },
          ...prev,
        ];
      });
    },
    []
  );

  const handleOpenTestStudio = useCallback((config?: TestStudioInitialConfig) => {
    setTestStudioConfig(config || null);
    setTestStudioOpen(true);
  }, []);

  const handleApplyRoleProfile = useCallback(
    (next: RoleProfileState) => {
      setRoleProfile(next);
      setRoleSetupOpen(false);
      const preset = getRoleVersionPreset(next.role, next.version);
      updateWorkspace((prev) => ({
        ...prev,
        activeMode: preset.defaultMode,
      }));
      setFocusDurationMinutes(preset.defaultFocusMinutes);
      pushAlert(
        "Workspace Updated",
        `${next.role[0].toUpperCase() + next.role.slice(1)} · ${preset.label} applied.`,
        "test"
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const handleSavePrompt = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const label = clean.length > 28 ? `${clean.slice(0, 28)}…` : clean;
    setSavedPrompts((prev) => {
      if (prev.some((p) => p.text === clean)) return prev;
      return [{ id: generateId(), label, text: clean, createdAt: Date.now() }, ...prev].slice(0, 20);
    });
  }, []);

  const handleDeletePrompt = useCallback((id: string) => {
    setSavedPrompts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleUpdateAIPerks = useCallback(
    (patch: { aiExpandedContext?: boolean; aiPersonaPreset?: AIPersonaPresetId }) => {
      setRoleProfile((prev) => ({ ...prev, ...patch, updatedAt: Date.now() }));
    },
    []
  );

  const handleRateFlashcard = useCallback((deckId: string, cardId: string, rating: SRSRating) => {
    flashcardDecksDirtyRef.current = true;
    const nowMs = Date.now();
    const interval = SRS_INTERVALS[rating].ms;
    setFlashcardDecks((prev) =>
      prev.map((deck) => {
        if (deck.id !== deckId) return deck;
        return {
          ...deck,
          cards: deck.cards.map((card) => {
            if (card.id !== cardId) return card;
            return {
              ...card,
              dueAt: nowMs + interval,
              reps: rating === "again" ? 0 : card.reps + 1,
              lastRating: rating,
              lastReviewedAt: nowMs,
            };
          }),
        };
      })
    );
  }, []);

  const handleRescheduleOverdue = useCallback((): number => {
    const now = new Date();
    const todayDay = getCurrentDayOfWeek(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const nextHour = Math.min(22, Math.max(6, Math.ceil(nowMin / 60)));

    const usedHoursToday = new Set<number>();
    const addOccupied = (start: string, end: string) => {
      const sh = Math.floor(timeToMinutes(start) / 60);
      const eh = Math.ceil(timeToMinutes(end) / 60);
      for (let h = sh; h < eh; h++) usedHoursToday.add(h);
    };

    schoolClasses
      .filter((c) => c.day === todayDay)
      .forEach((c) => addOccupied(c.startTime, c.endTime));
    scheduleBlocks
      .filter((b) => b.day === todayDay)
      .forEach((b) => addOccupied(b.startTime, b.endTime));

    const daysOrder: DayOfWeek[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const tomorrowDay = daysOrder[(daysOrder.indexOf(todayDay) + 1) % 7];

    const findNextSlot = (startH: number): { day: DayOfWeek; start: string; end: string } => {
      for (let h = startH; h <= 22; h++) {
        if (!usedHoursToday.has(h)) {
          usedHoursToday.add(h);
          return {
            day: todayDay,
            start: `${String(h).padStart(2, "0")}:00`,
            end: `${String(Math.min(23, h + 1)).padStart(2, "0")}:00`,
          };
        }
      }
      return { day: tomorrowDay, start: "09:00", end: "10:00" };
    };

    // Find unscheduled High-priority open tasks and earlier uncompleted blocks
    const scheduledTitles = new Set(
      scheduleBlocks.map((b) => b.title.trim().toLowerCase())
    );
    const overdueTasks = tasks
      .filter(
        (t) =>
          !t.done &&
          t.priority === "High" &&
          !scheduledTitles.has(t.title.trim().toLowerCase())
      )
      .slice(0, 4);

    if (overdueTasks.length === 0) return 0;

    const newBlocks: ScheduleBlock[] = overdueTasks.map((t) => {
      const slot = findNextSlot(nextHour);
      return {
        id: generateId(),
        day: slot.day,
        startTime: slot.start,
        endTime: slot.end,
        title: t.title,
        color: "#f43f5e",
        notifyOnStart: true,
        source: "manual",
      };
    });

    updateWorkspace((prev) => ({
      ...prev,
      scheduleBlocks: [...prev.scheduleBlocks, ...newBlocks],
    }));

    return newBlocks.length;
  }, [schoolClasses, scheduleBlocks, tasks, updateWorkspace]);

  const handleApplyProposedChanges = (changes: ProposedChange[]): number => {
    if (changes.length === 0) return 0;

    setAiUndoSnapshot({
      workspace,
      focusShield,
      yearEvents,
      goals,
      themePreference,
      activeSection,
      selectedDay,
    });

    let appliedCount = 0;

    updateWorkspace((prev) => {
      let nextTasks = [...prev.tasks];
      let nextBlocks = [...prev.scheduleBlocks];
      let nextClasses = [...prev.schoolClasses];
      let nextExams = [...prev.exams];
      let nextStudy = [...prev.studyPlan];
      let nextAlarms = [...prev.alarms];
      let nextReminders = [...prev.reminders];
      let nextFlashcards = [...prev.flashcards];
      let nextBrainDump = prev.brainDump;
      let nextMode = prev.activeMode;
      let nextSound = { ...prev.soundSettings };

      for (const chg of changes) {
        if (chg.blockedReason) continue;
        const p = chg.payload || {};

        if (chg.entity === "task") {
          if (chg.op === "add") {
            const title = String(p.title || "").trim();
            if (!title) continue;
            const mode = (["daily", "school", "fitness", "projects", "focus"].includes(String(p.mode))
              ? String(p.mode)
              : nextMode) as ModeId;
            nextTasks = [
              {
                id: generateId(),
                mode,
                title,
                done: Boolean(p.done),
                priority: p.priority === "High" ? "High" : "Normal",
                tag: String(p.tag || "General").trim(),
                createdAt: Date.now(),
              },
              ...nextTasks,
            ];
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextTasks.length;
            nextTasks = nextTasks.filter((t) => t.id !== chg.targetId);
            if (nextTasks.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextTasks = nextTasks.map((t) => {
              if (t.id !== chg.targetId) return t;
              appliedCount++;
              return {
                ...t,
                title: typeof p.title === "string" && p.title.trim() ? p.title.trim() : t.title,
                priority: p.priority === "High" || p.priority === "Normal" ? p.priority : t.priority,
                tag: typeof p.tag === "string" && p.tag.trim() ? p.tag.trim() : t.tag,
                mode: ["daily", "school", "fitness", "projects", "focus"].includes(String(p.mode))
                  ? (String(p.mode) as ModeId)
                  : t.mode,
                done: typeof p.done === "boolean" ? p.done : t.done,
              };
            });
          }
        } else if (chg.entity === "block") {
          if (chg.op === "add") {
            nextBlocks = [
              ...nextBlocks,
              {
                id: generateId(),
                day: normalizeDay(String(p.day || selectedDay)),
                startTime: String(p.startTime || "15:00"),
                endTime: String(p.endTime || "16:00"),
                title: String(p.title || "Focus Session").trim(),
                color: String(p.color || currentModeConfig.accent),
                notifyOnStart: p.notifyOnStart !== false,
                source: "ai-study",
              },
            ];
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextBlocks.length;
            nextBlocks = nextBlocks.filter((b) => b.id !== chg.targetId);
            if (nextBlocks.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextBlocks = nextBlocks.map((b) => {
              if (b.id !== chg.targetId) return b;
              appliedCount++;
              return {
                ...b,
                day: typeof p.day === "string" ? normalizeDay(p.day) : b.day,
                startTime: typeof p.startTime === "string" ? p.startTime : b.startTime,
                endTime: typeof p.endTime === "string" ? p.endTime : b.endTime,
                title: typeof p.title === "string" && p.title.trim() ? p.title.trim() : b.title,
                color: typeof p.color === "string" && p.color.trim() ? p.color.trim() : b.color,
                notifyOnStart:
                  typeof p.notifyOnStart === "boolean" ? p.notifyOnStart : b.notifyOnStart,
              };
            });
          }
        } else if (chg.entity === "class") {
          if (chg.op === "add") {
            nextClasses = [
              ...nextClasses,
              {
                id: generateId(),
                day: normalizeDay(String(p.day || selectedDay)),
                startTime: String(p.startTime || "09:00"),
                endTime: String(p.endTime || "10:00"),
                subject: String(p.subject || "Class").trim(),
                roomOrNotes: String(p.roomOrNotes || "").trim(),
                alertBeforeMinutes:
                  p.alertBeforeMinutes === null ? null : Number(p.alertBeforeMinutes ?? 15),
              },
            ];
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextClasses.length;
            nextClasses = nextClasses.filter((c) => c.id !== chg.targetId);
            if (nextClasses.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextClasses = nextClasses.map((c) => {
              if (c.id !== chg.targetId) return c;
              appliedCount++;
              return {
                ...c,
                day: typeof p.day === "string" ? normalizeDay(p.day) : c.day,
                startTime: typeof p.startTime === "string" ? p.startTime : c.startTime,
                endTime: typeof p.endTime === "string" ? p.endTime : c.endTime,
                subject: typeof p.subject === "string" && p.subject.trim() ? p.subject.trim() : c.subject,
                roomOrNotes:
                  typeof p.roomOrNotes === "string" ? p.roomOrNotes.trim() : c.roomOrNotes,
                alertBeforeMinutes:
                  p.alertBeforeMinutes !== undefined
                    ? p.alertBeforeMinutes === null
                      ? null
                      : Number(p.alertBeforeMinutes)
                    : c.alertBeforeMinutes,
              };
            });
          }
        } else if (chg.entity === "exam") {
          if (chg.op === "add") {
            nextExams = [
              ...nextExams,
              {
                id: generateId(),
                subject: String(p.subject || "Course").trim(),
                examTitle: String(p.examTitle || "Exam").trim(),
                date: String(p.date || getTodayIso()),
                time: String(p.time || ""),
                location: String(p.location || "").trim(),
                priorityTopics: Array.isArray(p.priorityTopics)
                  ? p.priorityTopics.map((x) => String(x)).filter(Boolean)
                  : [],
                alertEnabled: true,
              },
            ];
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextExams.length;
            nextExams = nextExams.filter((e) => e.id !== chg.targetId);
            if (nextExams.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextExams = nextExams.map((e) => {
              if (e.id !== chg.targetId) return e;
              appliedCount++;
              return {
                ...e,
                subject: typeof p.subject === "string" && p.subject.trim() ? p.subject.trim() : e.subject,
                examTitle:
                  typeof p.examTitle === "string" && p.examTitle.trim()
                    ? p.examTitle.trim()
                    : e.examTitle,
                date: typeof p.date === "string" && p.date.trim() ? p.date.trim() : e.date,
                time: typeof p.time === "string" ? p.time : e.time,
                location: typeof p.location === "string" ? p.location.trim() : e.location,
                priorityTopics: Array.isArray(p.priorityTopics)
                  ? p.priorityTopics.map((x) => String(x)).filter(Boolean)
                  : e.priorityTopics,
              };
            });
          }
        } else if (chg.entity === "studyItem") {
          if (chg.op === "add") {
            nextStudy = [
              {
                id: generateId(),
                subject: String(p.subject || "Study").trim(),
                title: String(p.title || "Review").trim(),
                priority: p.priority === "High" ? "High" : "Normal",
                targetDate: String(p.targetDate || getTodayIso()),
                done: Boolean(p.done),
              },
              ...nextStudy,
            ];
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextStudy.length;
            nextStudy = nextStudy.filter((s) => s.id !== chg.targetId);
            if (nextStudy.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextStudy = nextStudy.map((s) => {
              if (s.id !== chg.targetId) return s;
              appliedCount++;
              return {
                ...s,
                subject: typeof p.subject === "string" && p.subject.trim() ? p.subject.trim() : s.subject,
                title: typeof p.title === "string" && p.title.trim() ? p.title.trim() : s.title,
                priority: p.priority === "High" || p.priority === "Normal" ? p.priority : s.priority,
                targetDate:
                  typeof p.targetDate === "string" && p.targetDate.trim()
                    ? p.targetDate.trim()
                    : s.targetDate,
                done: typeof p.done === "boolean" ? p.done : s.done,
              };
            });
          }
        } else if (chg.entity === "alarm") {
          if (chg.op === "add") {
            nextAlarms = [
              {
                id: generateId(),
                time: String(p.time || "07:00"),
                label: String(p.label || "Alarm").trim(),
                days: Array.isArray(p.days) ? p.days.map((d) => normalizeDay(String(d))) : [],
                enabled: p.enabled !== false,
              },
              ...nextAlarms,
            ];
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextAlarms.length;
            nextAlarms = nextAlarms.filter((a) => a.id !== chg.targetId);
            if (nextAlarms.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextAlarms = nextAlarms.map((a) => {
              if (a.id !== chg.targetId) return a;
              appliedCount++;
              return {
                ...a,
                time: typeof p.time === "string" ? p.time : a.time,
                label: typeof p.label === "string" && p.label.trim() ? p.label.trim() : a.label,
                days: Array.isArray(p.days)
                  ? p.days.map((d) => normalizeDay(String(d)))
                  : a.days,
                enabled: typeof p.enabled === "boolean" ? p.enabled : a.enabled,
              };
            });
          }
        } else if (chg.entity === "reminder") {
          if (chg.op === "add") {
            const mins =
              typeof p.minutesFromNow === "number" && Number.isFinite(p.minutesFromNow)
                ? p.minutesFromNow
                : undefined;
            if (mins) {
              const { targetTime, targetDate, targetTimestamp } = addMinutesToNow(mins);
              nextReminders = [
                {
                  id: generateId(),
                  targetTime,
                  targetDate,
                  targetTimestamp,
                  label: String(p.label || "Reminder").trim(),
                  triggered: false,
                },
                ...nextReminders,
              ];
            } else {
              const tDate = String(p.targetDate || getTodayIso());
              const tTime = String(p.targetTime || "12:00");
              const ts = parseLocalDateTimeMs(tDate, tTime);
              nextReminders = [
                {
                  id: generateId(),
                  targetTime: tTime,
                  targetDate: tDate,
                  targetTimestamp: Number.isFinite(ts) ? ts : undefined,
                  label: String(p.label || "Reminder").trim(),
                  triggered: false,
                },
                ...nextReminders,
              ];
            }
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextReminders.length;
            nextReminders = nextReminders.filter((r) => r.id !== chg.targetId);
            if (nextReminders.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextReminders = nextReminders.map((r) => {
              if (r.id !== chg.targetId) return r;
              appliedCount++;
              const nextDate =
                typeof p.targetDate === "string" && p.targetDate.trim()
                  ? p.targetDate.trim()
                  : r.targetDate;
              const nextTime = typeof p.targetTime === "string" ? p.targetTime : r.targetTime;
              const ts = parseLocalDateTimeMs(nextDate, nextTime);
              return {
                ...r,
                label: typeof p.label === "string" && p.label.trim() ? p.label.trim() : r.label,
                targetDate: nextDate,
                targetTime: nextTime,
                targetTimestamp: Number.isFinite(ts) ? ts : r.targetTimestamp,
              };
            });
          }
        } else if (chg.entity === "brainDump") {
          const opMode = String(p.operation || (chg.op === "delete" ? "clear" : "append"));
          const txt = String(p.text || "").trim();
          if (opMode === "clear" || chg.op === "delete") {
            nextBrainDump = "";
            appliedCount++;
          } else if (opMode === "replace") {
            nextBrainDump = txt;
            appliedCount++;
          } else if (txt) {
            nextBrainDump = nextBrainDump.trim() ? `${nextBrainDump.trim()}\n${txt}` : txt;
            appliedCount++;
          }
        } else if (chg.entity === "flashcard") {
          if (chg.op === "add") {
            const front = String(p.front || "").trim();
            const back = String(p.back || "").trim();
            if (front && back) {
              nextFlashcards = [{ id: generateId(), front, back }, ...nextFlashcards].slice(0, 30);
              appliedCount++;
            }
          } else if (chg.op === "delete" && chg.targetId) {
            const before = nextFlashcards.length;
            nextFlashcards = nextFlashcards.filter((f) => f.id !== chg.targetId);
            if (nextFlashcards.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            nextFlashcards = nextFlashcards.map((f) => {
              if (f.id !== chg.targetId) return f;
              appliedCount++;
              return {
                ...f,
                front: typeof p.front === "string" && p.front.trim() ? p.front.trim() : f.front,
                back: typeof p.back === "string" && p.back.trim() ? p.back.trim() : f.back,
              };
            });
          }
        } else if (chg.entity === "appControl") {
          if (["daily", "school", "fitness", "projects", "focus"].includes(String(p.mode))) {
            nextMode = String(p.mode) as ModeId;
            appliedCount++;
          }
          if (typeof p.muted === "boolean") {
            nextSound = { ...nextSound, muted: p.muted };
            appliedCount++;
          }
        }
      }

      return {
        ...prev,
        activeMode: nextMode,
        tasks: nextTasks,
        scheduleBlocks: nextBlocks,
        schoolClasses: nextClasses,
        exams: nextExams,
        studyPlan: nextStudy,
        alarms: nextAlarms,
        reminders: nextReminders,
        flashcards: nextFlashcards,
        brainDump: nextBrainDump,
        soundSettings: nextSound,
      };
    });

    // Also route AI Teacher staged flashcards into School & Exams Flashcard Decks
    const addedDeckCards = changes.filter(
      (c) => !c.blockedReason && c.entity === "flashcard" && c.op === "add"
    );
    if (addedDeckCards.length > 0) {
      flashcardDecksDirtyRef.current = true;
      setFlashcardDecks((prev) => {
        const next = [...prev];
        for (const chg of addedDeckCards) {
          const p = chg.payload || {};
          const front = String(p.front || "").trim();
          const back = String(p.back || "").trim();
          if (!front || !back) continue;
          const subject = String(p.subject || "").trim() || exams[0]?.subject || "General Study";
          const idx = next.findIndex((d) => d.subject.toLowerCase() === subject.toLowerCase());
          const newCard = { id: generateId(), front, back, dueAt: 0, reps: 0 };
          if (idx >= 0) {
            next[idx] = { ...next[idx], cards: [...next[idx].cards, newCard] };
          } else {
            next.unshift({
              id: generateId(),
              subject,
              cards: [newCard],
              createdAt: Date.now(),
            });
          }
        }
        return next;
      });
    }

    // Focus Shield updates
    const shieldChanges = changes.filter(
      (c) => !c.blockedReason && (c.entity === "shieldSite" || (c.entity === "appControl" && typeof c.payload?.strictLock === "boolean"))
    );
    if (shieldChanges.length > 0) {
      updateFocusShield((prev) => {
        let nextSites = [...prev.sites];
        let nextStrict = prev.strictLock;
        const lockedNow = Boolean(prev.strictLock && focusRunning);

        for (const chg of shieldChanges) {
          const p = chg.payload || {};
          if (chg.entity === "shieldSite") {
            if (chg.op === "add") {
              const domain = normalizeDomain(String(p.domain || ""));
              if (domain && isValidDomain(domain) && !nextSites.some((s) => s.domain === domain)) {
                const scope: ShieldScope =
                  p.scope === "always" || p.scope === "study-hours" ? p.scope : "focus-only";
                nextSites = [
                  {
                    id: generateId(),
                    domain,
                    enabled: p.enabled !== false,
                    scope,
                    addedAt: Date.now(),
                  },
                  ...nextSites,
                ];
                appliedCount++;
              }
            } else if (chg.op === "delete" && chg.targetId && !lockedNow) {
              const before = nextSites.length;
              nextSites = nextSites.filter((s) => s.id !== chg.targetId);
              if (nextSites.length < before) appliedCount++;
            } else if (chg.op === "edit" && chg.targetId) {
              nextSites = nextSites.map((s) => {
                if (s.id !== chg.targetId) return s;
                if (lockedNow && p.enabled === false) return s;
                appliedCount++;
                const nextScope: ShieldScope =
                  p.scope === "always" || p.scope === "study-hours" || p.scope === "focus-only"
                    ? p.scope
                    : s.scope;
                return {
                  ...s,
                  enabled: typeof p.enabled === "boolean" ? p.enabled : s.enabled,
                  scope: nextScope,
                };
              });
            }
          } else if (chg.entity === "appControl" && typeof p.strictLock === "boolean") {
            if (!(lockedNow && p.strictLock === false)) {
              nextStrict = p.strictLock;
              appliedCount++;
            }
          }
        }

        return { ...prev, sites: nextSites, strictLock: nextStrict };
      });
    }

    // Year Calendar event updates
    const yearEventChanges = changes.filter(
      (c) => !c.blockedReason && c.entity === "yearEvent"
    );
    if (yearEventChanges.length > 0) {
      yearEventsDirtyRef.current = true;
      setYearEvents((prev) => {
        let next = [...prev];
        const validCats: YearEventCategory[] = [
          "personal",
          "academic",
          "deadline",
          "fitness",
          "travel",
        ];

        for (const chg of yearEventChanges) {
          const p = chg.payload || {};
          if (chg.op === "add") {
            const title = String(p.title || "").trim();
            const date = String(p.date || "").trim();
            if (!title || !isValidIsoDate(date)) continue;
            const rawEnd = typeof p.endDate === "string" ? p.endDate.trim() : "";
            const endDate =
              rawEnd && isValidIsoDate(rawEnd) && rawEnd > date ? rawEnd : undefined;
            const rawCat = String(p.category || "personal") as YearEventCategory;
            const category: YearEventCategory = validCats.includes(rawCat)
              ? rawCat
              : "personal";
            next.push({
              id: generateId(),
              date,
              endDate,
              title,
              category,
              color: YEAR_EVENT_CATEGORY_META[category].color,
              time:
                typeof p.time === "string" && p.time.trim()
                  ? p.time.trim()
                  : undefined,
              notes:
                typeof p.notes === "string" && p.notes.trim()
                  ? p.notes.trim()
                  : undefined,
              repeatsYearly: Boolean(p.repeatsYearly) || undefined,
              createdAt: Date.now(),
            });
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = next.length;
            next = next.filter((ev) => ev.id !== chg.targetId);
            if (next.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            next = next.map((ev) => {
              if (ev.id !== chg.targetId) return ev;
              appliedCount++;
              const nextDate =
                typeof p.date === "string" && isValidIsoDate(p.date.trim())
                  ? p.date.trim()
                  : ev.date;
              let nextEnd = ev.endDate;
              if (typeof p.endDate === "string") {
                const rawEnd = p.endDate.trim();
                nextEnd =
                  rawEnd && isValidIsoDate(rawEnd) && rawEnd > nextDate
                    ? rawEnd
                    : undefined;
              } else if (nextEnd && nextEnd <= nextDate) {
                nextEnd = undefined;
              }
              const rawCat = String(p.category || ev.category) as YearEventCategory;
              const nextCategory: YearEventCategory = validCats.includes(rawCat)
                ? rawCat
                : ev.category;
              return {
                ...ev,
                title:
                  typeof p.title === "string" && p.title.trim()
                    ? p.title.trim()
                    : ev.title,
                date: nextDate,
                endDate: nextEnd,
                category: nextCategory,
                color: YEAR_EVENT_CATEGORY_META[nextCategory].color,
                time:
                  typeof p.time === "string"
                    ? p.time.trim() || undefined
                    : ev.time,
                notes:
                  typeof p.notes === "string"
                    ? p.notes.trim() || undefined
                    : ev.notes,
                repeatsYearly:
                  typeof p.repeatsYearly === "boolean"
                    ? p.repeatsYearly || undefined
                    : ev.repeatsYearly,
              };
            });
          }
        }

        return next.sort(
          (a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || "")
        );
      });
    }

    // Goals & Achievements updates
    const goalChanges = changes.filter(
      (c) => !c.blockedReason && c.entity === "goal"
    );
    if (goalChanges.length > 0) {
      goalsDirtyRef.current = true;
      setGoals((prev) => {
        let next = [...prev];
        const validGoalCats: GoalCategory[] = [
          "life",
          "study",
          "fitness",
          "career",
          "finance",
          "creative",
        ];

        for (const chg of goalChanges) {
          const p = chg.payload || {};
          if (chg.op === "add") {
            const title = String(p.title || "").trim();
            if (!title) continue;
            const rawCat = String(p.category || "life").toLowerCase() as GoalCategory;
            const category: GoalCategory = validGoalCats.includes(rawCat) ? rawCat : "life";
            const rawDate = typeof p.targetDate === "string" ? p.targetDate.trim() : "";
            const targetDate = rawDate && isValidIsoDate(rawDate) ? rawDate : undefined;
            const notes =
              typeof p.notes === "string" && p.notes.trim() ? p.notes.trim() : undefined;
            const xpReward =
              typeof p.xpReward === "number" && p.xpReward > 0
                ? Math.min(200, Math.max(25, Math.round(p.xpReward)))
                : 75;
            const milestones = Array.isArray(p.milestones)
              ? p.milestones
                  .map((m) =>
                    typeof m === "string"
                      ? m.trim()
                      : String((m as { title?: string })?.title || "").trim()
                  )
                  .filter(Boolean)
                  .slice(0, 8)
                  .map((mTitle) => ({ id: generateId(), title: mTitle, done: false }))
              : [];
            next = [
              {
                id: generateId(),
                title,
                category,
                targetDate,
                notes,
                milestones,
                progress: 0,
                done: false,
                xpReward,
                createdAt: Date.now(),
              },
              ...next,
            ];
            appliedCount++;
          } else if (chg.op === "delete" && chg.targetId) {
            const before = next.length;
            next = next.filter((g) => g.id !== chg.targetId);
            if (next.length < before) appliedCount++;
          } else if (chg.op === "edit" && chg.targetId) {
            next = next.map((g) => {
              if (g.id !== chg.targetId) return g;
              appliedCount++;
              const rawCat = String(p.category || g.category).toLowerCase() as GoalCategory;
              const nextCat: GoalCategory = validGoalCats.includes(rawCat) ? rawCat : g.category;
              let nextTargetDate = g.targetDate;
              if (typeof p.targetDate === "string") {
                const rawDate = p.targetDate.trim();
                nextTargetDate = rawDate && isValidIsoDate(rawDate) ? rawDate : undefined;
              }
              let nextMilestones = g.milestones;
              if (Array.isArray(p.addMilestones)) {
                const additions = p.addMilestones
                  .map((m) => String(m || "").trim())
                  .filter(Boolean)
                  .slice(0, 6)
                  .map((mTitle) => ({ id: generateId(), title: mTitle, done: false }));
                if (additions.length > 0) {
                  nextMilestones = [...g.milestones, ...additions];
                }
              }
              const nextDone = typeof p.done === "boolean" ? p.done : g.done;
              const manualProgress =
                typeof p.progress === "number"
                  ? Math.max(0, Math.min(100, Math.round(p.progress)))
                  : g.progress;
              const nextGoal: GoalItem = {
                ...g,
                title:
                  typeof p.title === "string" && p.title.trim() ? p.title.trim() : g.title,
                category: nextCat,
                targetDate: nextTargetDate,
                milestones: nextMilestones,
                done: nextDone,
                progress: computeGoalProgress(nextMilestones, manualProgress, nextDone),
              };
              return nextGoal;
            });
          }
        }

        return next;
      });
    }

    // Navigation, theme, day, and Focus timer controls
    for (const chg of changes) {
      if (chg.blockedReason || chg.entity !== "appControl") continue;
      const p = chg.payload || {};
      if (
        [
          "dashboard",
          "checklist",
          "notes",
          "schedule",
          "calendar",
          "goals",
          "school",
          "alarms",
          "focus",
          "shield",
          "analytics",
        ].includes(String(p.section))
      ) {
        setActiveSection(String(p.section) as NavSection);
        appliedCount++;
      }
      if (typeof p.selectedDay === "string") {
        setSelectedDay(normalizeDay(p.selectedDay));
        appliedCount++;
      }
      if (p.theme === "dark" || p.theme === "light" || p.theme === "system") {
        onChangeTheme(p.theme);
        appliedCount++;
      }
      if (p.focusAction === "start") {
        const mins =
          typeof p.focusDurationMinutes === "number" && p.focusDurationMinutes > 0
            ? Math.min(120, Math.round(p.focusDurationMinutes))
            : focusDurationMinutes;
        handleStartFocusFromPalette(mins);
        appliedCount++;
      } else if (p.focusAction === "pause" && focusRunning) {
        handleToggleFocusRun();
        appliedCount++;
      } else if (p.focusAction === "reset") {
        handleResetFocusTimer();
        appliedCount++;
      }
    }

    pushAlert(
      "Changes Confirmed",
      `Applied ${changes.length} AI-staged change${changes.length === 1 ? "" : "s"} to CommandPlan.`,
      "test"
    );
    return changes.length;
  };

  const handleUndoAiChanges = () => {
    if (!aiUndoSnapshot) return;
    const snap = aiUndoSnapshot;
    setWorkspace(snap.workspace);
    updateFocusShield(() => snap.focusShield);
    yearEventsDirtyRef.current = true;
    setYearEvents(snap.yearEvents);
    goalsDirtyRef.current = true;
    setGoals(snap.goals);
    onChangeTheme(snap.themePreference);
    setActiveSection(snap.activeSection);
    setSelectedDay(snap.selectedDay);
    setAiUndoSnapshot(null);
    pushAlert("Changes Reverted", "Restored workspace to state before AI edits.", "test");
  };

  const handleSetSoundSettings = (next: SoundSettings) => {
    updateWorkspace((prev) => ({ ...prev, soundSettings: next }));
  };

  const handleQuickReminder = (minutes: number, label?: string) => {
    const { targetTime, targetDate, targetTimestamp } = addMinutesToNow(minutes);
    const remLabel = label?.trim() || `${minutes}-minute quick reminder`;
    updateWorkspace((prev) => ({
      ...prev,
      reminders: [
        {
          id: generateId(),
          targetTime,
          targetDate,
          targetTimestamp,
          label: remLabel,
          triggered: false,
        },
        ...prev.reminders,
      ],
    }));
    pushAlert(
      "Reminder Scheduled",
      `"${remLabel}" set for ${formatTime24To12(targetTime)}.`,
      "reminder"
    );
  };

  const handleStartFocusFromPalette = (minutes: number) => {
    updateWorkspace((prev) => ({ ...prev, activeMode: "focus" }));
    setActiveSection("focus");
    focusCompletedRef.current = false;
    setFocusDurationMinutes(minutes);
    setFocusSecondsLeft(minutes * 60);
    focusEndTimestampRef.current = Date.now() + minutes * 60 * 1000;
    setFocusRunning(true);
    if (focusShield.autoFullscreenOnSprint && typeof document !== "undefined" && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    pushAlert(
      "Focus Sprint Started",
      `Locked in for ${minutes} min.${
        focusShield.tabGuardEnabled !== false ? " Tab-leave laptop alerts are armed." : ""
      }`,
      "focus",
      currentModeConfig.accent
    );
  };

  const handleAskAiFromPalette = (promptText?: string) => {
    setAiPanelOpen(true);
    if (promptText && promptText.trim()) {
      setAiPromptRequest({ id: generateId(), text: promptText.trim() });
    }
  };

  const handleAskAiWithPersona = useCallback((persona: AIPersona, promptText: string) => {
    setAiPanelOpen(true);
    if (promptText.trim()) {
      setAiPromptRequest({ id: generateId(), text: promptText.trim(), persona });
    }
  }, []);

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
    } catch {
      // Ignore rate limits
    }
  };

  const shieldStatus = computeActiveShieldStatus(
    focusShield,
    focusRunning,
    scheduleBlocks,
    schoolClasses,
    new Date(shieldClockNow)
  );

  // Track Focus Shield Active Minutes & Distraction-Free Streak while active
  useEffect(() => {
    const refreshClock = () => setShieldClockNow(Date.now());
    const clockInterval = window.setInterval(refreshClock, 15000);
    return () => window.clearInterval(clockInterval);
  }, []);

  useEffect(() => {
    if (!shieldStatus.active) {
      shieldLastSecondMsRef.current = null;
      return;
    }

    shieldLastSecondMsRef.current = Date.now();
    const timer = window.setInterval(() => {
      const nowMs = Date.now();
      const prevMs = shieldLastSecondMsRef.current ?? nowMs;
      shieldLastSecondMsRef.current = nowMs;
      const elapsedSec = Math.max(0, Math.min(3600, (nowMs - prevMs) / 1000));
      shieldAccumSecRef.current += elapsedSec;

      if (shieldAccumSecRef.current >= 60) {
        const minsEarned = Math.floor(shieldAccumSecRef.current / 60);
        shieldAccumSecRef.current -= minsEarned * 60;
        updateFocusShield((prev) => {
          let next = prev;
          for (let i = 0; i < minsEarned; i++) {
            next = recordActiveShieldMinute(next, new Date(nowMs));
          }
          return next;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [shieldStatus.active, updateFocusShield]);

  // Real Tab-Leave / App-Switch Distraction Guard during running Focus Sprints
  const distractionLeftAtRef = useRef<number | null>(null);
  const lastDistractionAlertMsRef = useRef<number>(0);
  const focusSecondsLeftRef = useRef<number>(focusSecondsLeft);
  focusSecondsLeftRef.current = focusSecondsLeft;

  useEffect(() => {
    if (!focusRunning || focusShield.tabGuardEnabled === false) {
      distractionLeftAtRef.current = null;
      return;
    }

    const triggerDistractionWarning = () => {
      const now = Date.now();
      if (distractionLeftAtRef.current === null) {
        distractionLeftAtRef.current = now;
      }
      // Throttle so switching quickly doesn't spam notifications
      if (now - lastDistractionAlertMsRef.current < 8000) return;
      lastDistractionAlertMsRef.current = now;

      updateFocusShield((prev) => recordShieldDistractionAlert(prev));
      void playAlertSound(soundSettings.reminderSoundId, soundSettings.muted, soundSettings.volume);
      void sendDeviceNotification(
        "Focus Shield Alert — Come Back!",
        `Your Focus Sprint is still running (${Math.ceil(focusSecondsLeftRef.current / 60)}m left). Close distractions and lock back in!`,
        { requireInteraction: true, tag: "commandplan-shield-tabguard" }
      );
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        triggerDistractionWarning();
      } else if (document.visibilityState === "visible" && distractionLeftAtRef.current !== null) {
        const awaySec = Math.max(1, Math.round((Date.now() - distractionLeftAtRef.current) / 1000));
        distractionLeftAtRef.current = null;
        if (awaySec >= 3) {
          pushAlert(
            "Welcome Back to Focus",
            `You left for ${awaySec}s during an active Focus Sprint. Back on track!`,
            "focus",
            "#f59e0b"
          );
        }
      }
    };

    const handleWindowBlur = () => {
      triggerDistractionWarning();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [
    focusRunning,
    focusShield.tabGuardEnabled,
    soundSettings.reminderSoundId,
    soundSettings.muted,
    soundSettings.volume,
    updateFocusShield,
    pushAlert,
  ]);

  const schoolTasks = tasks.filter((t) => t.mode === "school");
  const modeTasks = tasks.filter((t) => t.mode === activeMode);
  const modeOpenCount = modeTasks.filter((t) => !t.done).length;
  const modeDoneCount = modeTasks.filter((t) => t.done).length;
  const allModeTasksComplete = modeTasks.length > 0 && modeOpenCount === 0;
  const sectionHeading = SECTION_HEADINGS[activeSection];

  const prevModeCompleteRef = useRef<{ mode: ModeId; complete: boolean }>({
    mode: activeMode,
    complete: allModeTasksComplete,
  });

  useEffect(() => {
    const prev = prevModeCompleteRef.current;
    if (prev.mode === activeMode && !prev.complete && allModeTasksComplete) {
      setConfettiKey((k) => k + 1);
    }
    prevModeCompleteRef.current = { mode: activeMode, complete: allModeTasksComplete };
  }, [activeMode, allModeTasksComplete]);

  const handleUpdateTaskPriority = useCallback(
    (id: string, priority: "High" | "Normal") => {
      updateWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, priority } : t)),
      }));
    },
    [updateWorkspace]
  );

  const handleBuyStreakFreeze = useCallback(() => {
    const result = purchaseStreakFreezeToken(momentum, STREAK_FREEZE_COST_XP);
    if (!result.ok) return;
    setMomentum(result.next);
    pushAlert(
      "Streak Freeze Unlocked",
      `Spent ${STREAK_FREEZE_COST_XP} XP. You now own ${result.next.streakFreezeTokens ?? 0} token(s).`,
      "test"
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [momentum]);

  const handleToggleTask = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    const todayIso = getTodayIso();

    if (target && !target.done) {
      setAnalytics((prev) => appendTaskCompletion(prev, target.id, target.mode));
      triggerXpAward(target.priority === "High" ? 25 : 15, {
        taskId: target.id,
        incrementTask: true,
      });

      const simulatedTasks = tasks.map((t) => (t.id === id ? { ...t, done: true } : t));
      const nextModeTasks = simulatedTasks.filter((t) => t.mode === target.mode);
      const nextModeDone = nextModeTasks.filter((t) => t.done).length;
      const totalDoneCount = simulatedTasks.filter((t) => t.done).length;
      const highTasks = nextModeTasks.filter((t) => t.priority === "High");
      const highDone = highTasks.filter((t) => t.done).length;

      if (totalDoneCount >= 3) {
        triggerXpAward(30, {
          goalKey: `goal:daily3:${todayIso}`,
          goalLabel: "Daily Goal hit — 3 tasks completed",
        });
      }
      if (highTasks.length > 0 && highDone === highTasks.length) {
        triggerXpAward(30, {
          goalKey: `goal:high:${target.mode}:${todayIso}`,
          goalLabel: `Cleared all High-Priority tasks in ${currentModeConfig.label}`,
        });
      }
      if (nextModeTasks.length > 0 && nextModeDone === nextModeTasks.length) {
        triggerXpAward(50, {
          goalKey: `goal:mode:${target.mode}:${todayIso}`,
          goalLabel: `100% Goal complete in ${currentModeConfig.label}`,
        });
      }
    }
    updateWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, done: !t.done, status: !t.done ? "done" : "todo" } : t
      ),
    }));
  };

  const handleUpdateTaskStatus = useCallback(
    (id: string, status: TaskStatus) => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return;
      if (status === "done" && !target.done) {
        handleToggleTask(id);
        return;
      }
      if (status !== "done" && target.done) {
        handleToggleTask(id);
      }
      updateWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, status, done: false } : t)),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks]
  );

  const handleToggleStudyItem = (id: string) => {
    const target = studyPlan.find((s) => s.id === id);
    if (target && !target.done) {
      triggerXpAward(20, {
        goalKey: `study:${target.id}`,
        goalLabel: `Study goal completed: ${target.subject}`,
      });
    }
    updateWorkspace((prev) => ({
      ...prev,
      studyPlan: prev.studyPlan.map((s) => (s.id === id ? { ...s, done: !s.done } : s)),
    }));
  };

  const handleToggleGoalDone = (id: string) => {
    const target = goals.find((g) => g.id === id);
    if (!target) return;
    const markingDone = !target.done;
    goalsDirtyRef.current = true;
    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        if (markingDone) {
          return {
            ...g,
            done: true,
            progress: 100,
            milestones: g.milestones.map((m) => ({ ...m, done: true })),
          };
        }
        return {
          ...g,
          done: false,
          progress:
            g.milestones.length > 0
              ? computeGoalProgress(g.milestones, g.progress, false)
              : Math.min(90, g.progress),
        };
      })
    );
    if (markingDone) {
      triggerXpAward(target.xpReward, {
        goalKey: `goal-done:${target.id}`,
        goalLabel: `Achieved goal: ${target.title}`,
      });
      setConfettiKey((k) => k + 1);
    }
  };

  const handleToggleMilestone = (goalId: string, milestoneId: string) => {
    const target = goals.find((g) => g.id === goalId);
    const ms = target?.milestones.find((m) => m.id === milestoneId);
    if (!target || !ms) return;
    const markingDone = !ms.done;
    goalsDirtyRef.current = true;
    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goalId) return g;
        const nextMilestones = g.milestones.map((m) =>
          m.id === milestoneId ? { ...m, done: !m.done } : m
        );
        return {
          ...g,
          milestones: nextMilestones,
          progress: computeGoalProgress(nextMilestones, g.progress, g.done),
        };
      })
    );
    if (markingDone) {
      triggerXpAward(15, {
        goalKey: `goal-ms:${milestoneId}`,
        goalLabel: `Milestone completed: ${ms.title}`,
      });
    }
  };

  const handleDeleteTask = (id: string) => {
    const owned = photosByTask[id] || [];
    if (owned.length > 0) {
      const ownedIds = new Set(owned.map((p) => p.id));
      setPhotos((prev) => prev.filter((p) => !ownedIds.has(p.id)));
      owned.forEach((p) => void deletePhotoAttachment(p.id));
    }
    updateWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  };

  const modeHighTasks = modeTasks.filter((t) => t.priority === "High");
  const modeHighDone = modeHighTasks.filter((t) => t.done).length;
  const studyDoneCount = studyPlan.filter((s) => s.done).length;

  const motivationNode = (
    <DailyMotivationCard
      mode={currentModeConfig}
      textAccentColor={textAccentColor}
      momentum={momentum}
      justLeveledUp={justLeveledUp}
      allModeTasksComplete={allModeTasksComplete}
      isSignedInMember={isSignedInMember}
      onOpenPerks={() => setPerksModalOpen(true)}
      doneTasksCount={modeDoneCount}
      totalTasksCount={modeTasks.length}
      highPriorityDoneCount={modeHighDone}
      highPriorityTotalCount={modeHighTasks.length}
      studyDoneCount={studyDoneCount}
    />
  );

  const checklistNode = (
    <ChecklistPanel
      userId={session.userId}
      mode={currentModeConfig}
      tasks={tasks}
      photosByTask={photosByTask}
      quickAddTags={activeRoleVersion.quickAddTags}
      onAddTask={(title, priority, tag, initialPhotos) =>
        handleAddTask(title, priority, tag, undefined, initialPhotos)
      }
      onToggleTask={handleToggleTask}
      onUpdateTaskStatus={handleUpdateTaskStatus}
      onUpdateTaskPriority={handleUpdateTaskPriority}
      onDeleteTask={handleDeleteTask}
      onUncheckAll={() =>
        updateWorkspace((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.mode === prev.activeMode ? { ...t, done: false } : t
          ),
        }))
      }
      onAttachPhotosToTask={(taskId, files) => handleAttachPhotosToOwner("task", taskId, files)}
      onRemovePhoto={handleRemovePhoto}
    />
  );

  const alarmsNode = (
    <AlarmsRemindersPanel
      accentColor={currentModeConfig.accent}
      textAccentColor={textAccentColor}
      alarms={alarms}
      reminders={reminders}
      soundSettings={soundSettings}
      onOpenSoundSettings={() => setSoundModalOpen(true)}
      onAddAlarm={(alarm) =>
        updateWorkspace((prev) => ({ ...prev, alarms: [alarm, ...prev.alarms] }))
      }
      onToggleAlarm={(id) =>
        updateWorkspace((prev) => ({
          ...prev,
          alarms: prev.alarms.map((a) =>
            a.id === id ? { ...a, enabled: !a.enabled } : a
          ),
        }))
      }
      onDeleteAlarm={(id) =>
        updateWorkspace((prev) => ({
          ...prev,
          alarms: prev.alarms.filter((a) => a.id !== id),
        }))
      }
      onAddReminder={(rem) =>
        updateWorkspace((prev) => ({ ...prev, reminders: [rem, ...prev.reminders] }))
      }
      onDeleteReminder={(id) =>
        updateWorkspace((prev) => ({
          ...prev,
          reminders: prev.reminders.filter((r) => r.id !== id),
        }))
      }
    />
  );

  const scheduleNode = (
    <DailySchedulePanel
      accentColor={currentModeConfig.accent}
      textAccentColor={textAccentColor}
      selectedDay={selectedDay}
      onSelectDay={setSelectedDay}
      blocks={scheduleBlocks}
      schoolClasses={schoolClasses}
      tasks={tasks}
      onSaveBlock={handleSaveBlock}
      onDeleteBlock={(id) =>
        updateWorkspace((prev) => ({
          ...prev,
          scheduleBlocks: prev.scheduleBlocks.filter((b) => b.id !== id),
        }))
      }
      onRescheduleOverdue={handleRescheduleOverdue}
      onOpenExport={() => setExportModalOpen(true)}
    />
  );

  const schoolHubNode = (
    <SchoolExamsHub
      accentColor={schoolAccentColor}
      textAccentColor={schoolTextAccentColor}
      classes={schoolClasses}
      exams={exams}
      studyPlan={studyPlan}
      schoolTasks={schoolTasks}
      initialScheduleFile={pendingTimetableFile}
      onConsumeInitialScheduleFile={() => setPendingTimetableFile(null)}
      onImportResults={handleImportResults}
      onAddClass={(cls) =>
        updateWorkspace((prev) => ({
          ...prev,
          schoolClasses: [...prev.schoolClasses, cls],
        }))
      }
      onDeleteClass={(id) =>
        updateWorkspace((prev) => ({
          ...prev,
          schoolClasses: prev.schoolClasses.filter((c) => c.id !== id),
        }))
      }
      onAddExam={(ex) =>
        updateWorkspace((prev) => ({ ...prev, exams: [...prev.exams, ex] }))
      }
      onDeleteExam={(id) =>
        updateWorkspace((prev) => ({
          ...prev,
          exams: prev.exams.filter((e) => e.id !== id),
        }))
      }
      onToggleStudyItem={handleToggleStudyItem}
      onDeleteStudyItem={(id) =>
        updateWorkspace((prev) => ({
          ...prev,
          studyPlan: prev.studyPlan.filter((s) => s.id !== id),
        }))
      }
      onAddStudyItem={(item) =>
        updateWorkspace((prev) => ({
          ...prev,
          studyPlan: [item, ...prev.studyPlan],
        }))
      }
      onPushStudyToTasks={(item) =>
        handleAddTask(item.title, item.priority, item.subject, "school")
      }
      onCreateClassReminder={handleCreateClassReminder}
      onCreateExamReminder={handleCreateExamReminder}
      flashcardDecks={flashcardDecks}
      onSaveFlashcardDeck={handleSaveFlashcardDeck}
      onDeleteFlashcardDeck={handleDeleteFlashcardDeck}
      onRateFlashcard={handleRateFlashcard}
      onAskTeacherForCards={(subject) =>
        handleAskAiWithPersona(
          "teacher",
          `Create 5 high-yield active-recall flashcards for ${subject} and stage them with stage_workspace_changes (op:"add", entity:"flashcard", payload:{front, back, subject:"${subject}"}).`
        )
      }
      userName={session.displayName}
      legacyFlashcards={flashcards}
      brainDump={brainDump}
      savedTests={savedTests}
      onSaveTest={handleSaveTest}
      onDeleteTest={handleDeleteTest}
      onAddMissedToFlashcards={handleAddMissedToFlashcards}
    />
  );

  const brainDumpNode = (
    <BrainDumpCard
      accentColor={currentModeConfig.accent}
      textAccentColor={textAccentColor}
      activeMode={activeMode}
      notes={brainDump}
      onChangeNotes={(val) =>
        updateWorkspace((prev) => ({ ...prev, brainDump: val }))
      }
      flashcards={flashcards}
      onSaveFlashcards={(cards) =>
        updateWorkspace((prev) => ({ ...prev, flashcards: cards }))
      }
      onAddTasks={(extracted) =>
        extracted.forEach((t) => handleAddTask(t.title, t.priority, t.tag))
      }
      photos={brainDumpPhotos}
      onAttachPhotos={(files) => handleAttachPhotosToOwner("brain-dump", "brain-dump", files)}
      onRemovePhoto={handleRemovePhoto}
    />
  );

  const focusTimerNode = (
    <FocusTimer
      accentColor={currentModeConfig.accent}
      textAccentColor={textAccentColor}
      durationMinutes={focusDurationMinutes}
      secondsLeft={focusSecondsLeft}
      running={focusRunning}
      onSelectDuration={handleSelectFocusDuration}
      onToggleRun={handleToggleFocusRun}
      onReset={handleResetFocusTimer}
      distractionFree={distractionFree}
      onToggleDistractionFree={() => setDistractionFree((v) => !v)}
      shieldActiveCount={
        shieldStatus.active
          ? shieldStatus.activeSites.length
          : focusShield.sites.filter((s) => s.enabled).length
      }
      shieldActiveNow={shieldStatus.active}
      strictLockEnabled={focusShield.strictLock}
      onOpenFocusShield={() => setActiveSection("shield")}
    />
  );

  return (
    <div
      style={{ "--accent": currentModeConfig.accent } as CSSProperties}
      className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 flex flex-col transition-colors relative overflow-x-hidden"
    >
      <ConfettiBurst burstKey={confettiKey} accentColor={currentModeConfig.accent} />
      {/* Very subtle matte ambient tint — keeps focus calm */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-all duration-500 no-print"
        style={{
          background:
            resolvedTheme === "dark"
              ? `radial-gradient(ellipse 65% 38% at 50% -12%, ${currentModeConfig.accent}09, transparent 70%)`
              : `radial-gradient(ellipse 65% 38% at 50% -12%, ${currentModeConfig.accent}05, transparent 70%)`,
        }}
      />

      <HeaderBar
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        activeMode={activeMode}
        onSelectMode={(mode) => updateWorkspace((prev) => ({ ...prev, activeMode: mode }))}
        session={session}
        onSignOut={() => {
          stopAlarmLoop();
          onSignOut();
        }}
        muted={soundSettings.muted}
        onToggleMute={() =>
          handleSetSoundSettings({ ...soundSettings, muted: !soundSettings.muted })
        }
        notificationPermission={notificationPermission}
        onRequestNotifications={handleRequestNotifications}
        onTestAlert={handleTestAlert}
        aiPanelOpen={aiPanelOpen}
        onToggleAiPanel={() => setAiPanelOpen((v) => !v)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onOpenSoundSettings={() => setSoundModalOpen(true)}
        onOpenExportSchedule={() => setExportModalOpen(true)}
        onOpenShield={() => setActiveSection("shield")}
        onOpenPerks={() => setPerksModalOpen(true)}
        onGoHome={() => setActiveSection("dashboard")}
        shieldActive={shieldStatus.active}
        themePreference={themePreference}
        onChangeTheme={onChangeTheme}
        showInstallButton={!pwa.isInstalled && (pwa.isInstallable || pwa.isIOS)}
        onInstallApp={() => {
          void pwa.promptInstall().then((res) => {
            if (res === "ios") setIosInstallOpen(true);
          });
        }}
        onOpenWindowsDownload={() => setWindowsModalOpen(true)}
        onOpenRoleSetup={() => setRoleSetupOpen(true)}
      />

      <div className="flex-1 flex min-w-0 relative z-10">
        <SidebarNav
          activeSection={activeSection}
          onSelectSection={(sec) => {
            setActiveSection(sec);
            if (sec === "focus") {
              updateWorkspace((prev) => ({ ...prev, activeMode: "focus" }));
            }
          }}
          collapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleSidebarCollapse}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onToggleAiPanel={() => setAiPanelOpen((v) => !v)}
          accentColor={currentModeConfig.accent}
          textAccentColor={textAccentColor}
          badges={{
            tasksOpen: tasks.filter((t) => !t.done).length,
            examsCount: exams.length,
            activeAlarms:
              alarms.filter((a) => a.enabled).length +
              reminders.filter((r) => !r.triggered).length,
            shieldBlockedCount: focusShield.sites.filter((s) => s.enabled).length,
            shieldActive: shieldStatus.active,
            yearEventsCount: yearEvents.length,
            goalsOpen: goals.filter((g) => !g.done).length,
          }}
          roleLabel={`${activeRoleDef.label} · ${activeRoleVersion.label}`}
          emphasizedSections={activeRoleDef.emphasizedSections}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {!session.isGuest && !session.emailVerified && (
            <div className="bg-amber-50 dark:bg-[#111827] border-b border-amber-200 dark:border-amber-500/20 px-4 sm:px-6 py-2.5 no-print">
              <div className="max-w-[1180px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <MailCheck className="w-4 h-4 shrink-0" />
                  <span>
                    Verify your email ({session.email}) to enable cloud sync across devices.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    className="px-3 py-1 rounded-md border border-amber-300 dark:border-white/[0.1] bg-white dark:bg-[#090d16] text-slate-800 dark:text-slate-200"
                  >
                    {verificationSent ? "Sent" : "Resend"}
                  </button>
                  <button
                    type="button"
                    onClick={onRefreshVerification}
                    className="px-3 py-1 rounded-md bg-amber-400 text-slate-950 font-semibold"
                  >
                    I&apos;ve Verified
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="flex-1 max-w-[1180px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 pb-24 lg:pb-12">
            <div key={activeSection} className="space-y-6 animate-panel-enter">
              {activeSection === "dashboard" ? (
                <>
                  {/* Card 1: Greeting + compact Daily Streak/XP strip */}
                  <DashboardGreetingStrip
                    displayName={session.displayName}
                    mode={currentModeConfig}
                    momentum={momentum}
                    justLeveledUp={justLeveledUp}
                    allModeTasksComplete={allModeTasksComplete}
                    isSignedInMember={isSignedInMember}
                    onOpenPerks={() => setPerksModalOpen(true)}
                    onStartMyDay={() => setStartMyDayOpen(true)}
                    roleVersionLabel={activeRoleVersion.label}
                  />

                  {/* Cards 2 & 3: Today's Priority Checklist + Next Up */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    <div className="lg:col-span-7 min-w-0">
                      <ChecklistPanel
                        userId={session.userId}
                        mode={currentModeConfig}
                        tasks={tasks}
                        photosByTask={photosByTask}
                        headingOverride={activeRoleVersion.checklistHeading}
                        quickAddTags={activeRoleVersion.quickAddTags}
                        onAddTask={(title, priority, tag, initialPhotos) =>
                          handleAddTask(title, priority, tag, undefined, initialPhotos)
                        }
                        onToggleTask={handleToggleTask}
                        onUpdateTaskStatus={handleUpdateTaskStatus}
                        onUpdateTaskPriority={handleUpdateTaskPriority}
                        onDeleteTask={handleDeleteTask}
                        onUncheckAll={() =>
                          updateWorkspace((prev) => ({
                            ...prev,
                            tasks: prev.tasks.map((t) =>
                              t.mode === prev.activeMode ? { ...t, done: false } : t
                            ),
                          }))
                        }
                        onAttachPhotosToTask={(taskId, files) =>
                          handleAttachPhotosToOwner("task", taskId, files)
                        }
                        onRemovePhoto={handleRemovePhoto}
                      />
                    </div>
                    <div className="lg:col-span-5 min-w-0">
                      <DashboardNextUpCard
                        exams={exams}
                        scheduleBlocks={scheduleBlocks}
                        schoolClasses={schoolClasses}
                        onOpenSchedule={() => setActiveSection("schedule")}
                        onOpenSchool={() => setActiveSection("school")}
                        onOpenNotes={() => setActiveSection("notes")}
                        onStartFocus={() => {
                          updateWorkspace((prev) => ({ ...prev, activeMode: "focus" }));
                          setActiveSection("focus");
                        }}
                        onOpenAi={() => setAiPanelOpen(true)}
                      />
                    </div>
                  </div>

                  {/* Role-Specialized Power Workspace (Student / Teacher / Worker) */}
                  <RolePowerWorkspace
                    roleProfile={roleProfile}
                    accentColor={currentModeConfig.accent}
                    textAccentColor={textAccentColor}
                    tasks={tasks}
                    exams={exams}
                    studyPlan={studyPlan}
                    flashcardDecks={flashcardDecks}
                    cardsDue={countDueCards(flashcardDecks)}
                    scheduleBlocks={scheduleBlocks}
                    analytics={analytics}
                    focusSecondsLeft={focusSecondsLeft}
                    focusDurationMinutes={focusDurationMinutes}
                    focusRunning={focusRunning}
                    todayDay={getCurrentDayOfWeek()}
                    workerHub={workerHub}
                    onUpdateWorkerHub={(updater) => setWorkerHub((prev) => updater(prev))}
                    onToggleTask={handleToggleTask}
                    onAddQuickTask={(title, priority, tag) => handleAddTask(title, priority, tag)}
                    onToggleFocus={handleToggleFocusRun}
                    onStartQuickFocus={(mins) => handleStartFocusFromPalette(mins)}
                    onNavigate={(sec) => setActiveSection(sec)}
                    onAskAI={(promptText, persona) => handleAskAiWithPersona(persona, promptText)}
                    onImportTimetableFiles={(files) => {
                      if (files[0]) setPendingTimetableFile(files[0]);
                      setActiveSection("school");
                    }}
                    onSwitchRoleSetup={() => setRoleSetupOpen(true)}
                  />
                </>
              ) : (
                <>
                  <GreetingHeader
                    sectionTitle={sectionHeading.title}
                    sectionDescription={sectionHeading.description}
                  />

                  {activeSection === "checklist" && (
                    <>
                      <ModeSwitcher
                        activeMode={activeMode}
                        onSelectMode={(mode) =>
                          updateWorkspace((prev) => ({ ...prev, activeMode: mode }))
                        }
                        tasks={tasks}
                        resolvedTheme={resolvedTheme}
                      />
                      {checklistNode}
                    </>
                  )}

                  {activeSection === "notes" && brainDumpNode}

                  {activeSection === "schedule" && scheduleNode}

                  {activeSection === "calendar" && (
                    <YearCalendarPanel
                      accentColor={currentModeConfig.accent}
                      textAccentColor={textAccentColor}
                      yearEvents={yearEvents}
                      exams={exams}
                      studyPlan={studyPlan}
                      reminders={reminders}
                      schoolClasses={schoolClasses}
                      scheduleBlocks={scheduleBlocks}
                      activeDates={momentum.activeDates}
                      onSaveEvent={handleSaveYearEvent}
                      onDeleteEvent={handleDeleteYearEvent}
                      onJumpToScheduleDay={(day) => {
                        setSelectedDay(day);
                        setActiveSection("schedule");
                      }}
                      onToggleStudyItem={handleToggleStudyItem}
                      onOpenExport={() => setExportModalOpen(true)}
                    />
                  )}

                  {activeSection === "goals" && (
                    <GoalsPanel
                      accentColor={currentModeConfig.accent}
                      textAccentColor={textAccentColor}
                      goals={goals}
                      xpMultiplier={isSignedInMember ? MEMBER_XP_MULTIPLIER : 1}
                      onSaveGoal={handleSaveGoal}
                      onDeleteGoal={handleDeleteGoal}
                      onToggleGoalDone={handleToggleGoalDone}
                      onToggleMilestone={handleToggleMilestone}
                      onUpdateProgress={handleUpdateGoalProgress}
                      onAskAiForGoal={handleAskAiWithPersona}
                    />
                  )}

                  {activeSection === "school" && schoolHubNode}

                  {activeSection === "alarms" && alarmsNode}

                  {activeSection === "focus" && (
                    <>
                      {focusTimerNode}
                      {motivationNode}
                      {checklistNode}
                    </>
                  )}

                  {activeSection === "shield" && (
                    <FocusShieldPanel
                      accentColor={currentModeConfig.accent}
                      textAccentColor={textAccentColor}
                      shieldState={focusShield}
                      shieldStatus={shieldStatus}
                      focusRunning={focusRunning}
                      focusSecondsLeft={focusSecondsLeft}
                      focusDurationMinutes={focusDurationMinutes}
                      notificationPermission={notificationPermission}
                      onRequestNotifications={() => void handleRequestNotifications()}
                      onTestNotification={handleTestAlert}
                      onChangeShieldState={updateFocusShield}
                      onOpenExtensionExporter={() => setExtensionModalOpen(true)}
                      onStartFocusSprint={() => handleStartFocusFromPalette(focusDurationMinutes || 25)}
                    />
                  )}

                  {activeSection === "analytics" && (
                    <AnalyticsPanel
                      accentColor={currentModeConfig.accent}
                      textAccentColor={textAccentColor}
                      analytics={analytics}
                      tasks={tasks}
                      exams={exams}
                      studyPlan={studyPlan}
                      scheduleBlocks={scheduleBlocks}
                      flashcardDecks={flashcardDecks}
                      momentum={momentum}
                      onBuyStreakFreeze={handleBuyStreakFreeze}
                    />
                  )}
                </>
              )}
            </div>
          </main>
        </div>
      </div>

      {/* AI Assistant Slide-Over Drawer (never competes with main workspace layout) */}
      <AICoachSidebar
        open={aiPanelOpen}
        onClose={() => setAiPanelOpen(false)}
        userId={session.userId}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        activeMode={activeMode}
        activeSection={activeSection}
        selectedDay={selectedDay}
        themePreference={themePreference}
        muted={soundSettings.muted}
        focusRunning={focusRunning}
        strictLockedNow={shieldStatus.strictLockedNow}
        tasks={tasks}
        classes={schoolClasses}
        exams={exams}
        studyPlan={studyPlan}
        scheduleBlocks={scheduleBlocks}
        alarms={alarms}
        reminders={reminders}
        flashcards={flashcards}
        shieldSites={focusShield.sites}
        yearEvents={yearEvents}
        goals={goals}
        brainDump={brainDump}
        momentum={momentum}
        focusMinutesToday={getFocusMinutesToday(analytics)}
        shieldActive={shieldStatus.active}
        cardsDue={countDueCards(flashcardDecks)}
        externalPromptRequest={aiPromptRequest}
        canUndoChanges={Boolean(aiUndoSnapshot)}
        onApplyProposedChanges={handleApplyProposedChanges}
        onUndoLastChanges={handleUndoAiChanges}
        onSaveToNotes={(text) => {
          updateWorkspace((prev) => ({
            ...prev,
            brainDump: prev.brainDump.trim()
              ? `${prev.brainDump.trim()}\n\n${text.trim()}`
              : text.trim(),
          }));
          pushAlert("Saved to Notes", "Appended AI response to your Brain Dump.", "test");
        }}
        onStartQuickFocus={(mins) => handleStartFocusFromPalette(mins)}
        onOpenTestStudio={handleOpenTestStudio}
        isSignedInMember={isSignedInMember}
        roleProfile={roleProfile}
        savedPrompts={savedPrompts}
        onSavePrompt={handleSavePrompt}
        onDeletePrompt={handleDeletePrompt}
        onUpdateAIPerks={handleUpdateAIPerks}
        onSignInToUnlock={() => {
          stopAlarmLoop();
          onSignOut();
        }}
        roleWorkspaceContext={{
          topThree: workerHub.topThree,
          meetingActions: workerHub.meetingActions.slice(0, 15),
          sopSummary: (() => {
            const sop =
              workerHub.sopChecklists.find((s) => s.id === workerHub.activeSopId) ||
              workerHub.sopChecklists[0];
            if (!sop) return undefined;
            const done = sop.items.filter((i) => i.done).length;
            return `${sop.title}: ${done}/${sop.items.length} done`;
          })(),
        }}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        activeMode={activeMode}
        muted={soundSettings.muted}
        onSelectMode={(mode) => updateWorkspace((prev) => ({ ...prev, activeMode: mode }))}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec === "focus") {
            updateWorkspace((prev) => ({ ...prev, activeMode: "focus" }));
          }
        }}
        onQuickAddTask={(title) => handleAddTask(title, "Normal", currentModeConfig.defaultTag)}
        onQuickAddMagicTask={(payload) =>
          handleAddTask(
            payload.title,
            payload.priority,
            payload.tag || currentModeConfig.defaultTag,
            payload.mode
          )
        }
        onQuickAddExam={(ex) => {
          updateWorkspace((prev) => ({
            ...prev,
            exams: [
              ...prev.exams,
              {
                id: generateId(),
                subject: ex.subject,
                examTitle: ex.examTitle,
                date: ex.date,
                time: ex.time,
                location: "",
                priorityTopics: [],
                alertEnabled: true,
              },
            ],
          }));
          pushAlert("Exam Added", `${ex.subject} scheduled for ${ex.date}.`, "schedule");
        }}
        onQuickReminder={handleQuickReminder}
        onStartFocusSprint={handleStartFocusFromPalette}
        onToggleMute={() =>
          handleSetSoundSettings({ ...soundSettings, muted: !soundSettings.muted })
        }
        onOpenSoundSettings={() => setSoundModalOpen(true)}
        onOpenExportSchedule={() => setExportModalOpen(true)}
        onOpenShieldExtension={() => setExtensionModalOpen(true)}
        onOpenWindowsDownload={() => setWindowsModalOpen(true)}
        onOpenTestStudio={() => handleOpenTestStudio({ initialTab: "create" })}
        onOpenRoleSetup={() => setRoleSetupOpen(true)}
        onTestAlert={handleTestAlert}
        onAskAiCoach={handleAskAiFromPalette}
      />

      <ExtensionExporterModal
        open={extensionModalOpen}
        onClose={() => setExtensionModalOpen(false)}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        sites={focusShield.sites}
      />

      <SoundSettingsModal
        open={soundModalOpen}
        onClose={() => setSoundModalOpen(false)}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        settings={soundSettings}
        onChange={handleSetSoundSettings}
        workspace={workspace}
        pwa={pwa}
        onOpenWindowsGuide={() => setWindowsModalOpen(true)}
        backupExtras={{
          flashcardDecks,
          momentum,
          analytics,
          yearEvents,
          goals,
          savedTests,
        }}
        onRestoreWorkspace={(next, extras) => {
          setWorkspace(next);
          if (extras?.flashcardDecks) {
            flashcardDecksDirtyRef.current = true;
            setFlashcardDecks(extras.flashcardDecks);
          }
          if (extras?.momentum) {
            setMomentum(extras.momentum);
          }
          if (extras?.analytics) {
            setAnalytics(extras.analytics);
          }
          if (extras?.yearEvents) {
            yearEventsDirtyRef.current = true;
            setYearEvents(extras.yearEvents);
          }
          if (extras?.goals) {
            goalsDirtyRef.current = true;
            setGoals(extras.goals);
          }
          if (extras?.savedTests) {
            setSavedTests(extras.savedTests);
          }
          pushAlert(
            "Workspace Restored",
            `Loaded ${next.tasks.length} tasks, ${next.schoolClasses.length} classes, ${next.exams.length} exams${
              extras?.flashcardDecks ? `, ${extras.flashcardDecks.length} flashcard decks` : ""
            }.`,
            "test"
          );
        }}
      />

      <ScheduleExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        userName={session.displayName}
        classes={schoolClasses}
        blocks={scheduleBlocks}
        exams={exams}
      />

      <RingingAlarmModal
        alarm={ringingAlarm}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        onSnooze={handleSnoozeAlarm}
        onDismiss={handleDismissAlarm}
      />

      <AlertBannerList
        alerts={alerts}
        onDismiss={(id) => setAlerts((prev) => prev.filter((a) => a.id !== id))}
        resolvedTheme={resolvedTheme}
      />

      <MemberPerksModal
        open={perksModalOpen}
        onClose={() => setPerksModalOpen(false)}
        session={session}
        momentum={momentum}
        memberAccentId={memberAccentId}
        onSelectAccent={handleSelectMemberAccent}
        onClaimWelcomeBonus={handleClaimWelcomeBonus}
        onGoToSignIn={() => {
          stopAlarmLoop();
          onSignOut();
        }}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        resolvedTheme={resolvedTheme}
      />

      <PWAInstallBanner
        pwa={pwa}
        accentColor={currentModeConfig.accent}
        onOpenWindowsDownload={() => setWindowsModalOpen(true)}
      />
      <PWAUpdateToast
        updateReady={swUpdate.updateReady}
        onReload={swUpdate.applyUpdate}
        accentColor={currentModeConfig.accent}
      />
      <OfflineIndicator isOnline={isOnline} />
      <OfflineReadyToast
        show={offlineReady.showOfflineReady}
        onDismiss={offlineReady.dismissOfflineReady}
      />
      <IOSInstallGuideModal open={iosInstallOpen} onClose={() => setIosInstallOpen(false)} />
      <WindowsDownloadModal
        open={windowsModalOpen}
        onClose={() => setWindowsModalOpen(false)}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        pwa={pwa}
      />
      <AITestStudioModal
        open={testStudioOpen}
        onClose={() => setTestStudioOpen(false)}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        userName={session.displayName}
        classes={schoolClasses}
        exams={exams}
        flashcardDecks={flashcardDecks}
        legacyFlashcards={flashcards}
        brainDump={brainDump}
        savedTests={savedTests}
        onSaveTest={handleSaveTest}
        onDeleteTest={handleDeleteTest}
        onAddMissedToFlashcards={handleAddMissedToFlashcards}
        initialConfig={testStudioConfig}
      />
      <StartMyDayModal
        open={startMyDayOpen}
        onClose={() => setStartMyDayOpen(false)}
        accentColor={currentModeConfig.accent}
        textAccentColor={textAccentColor}
        tasks={tasks}
        defaultFocusMinutes={activeRoleVersion.defaultFocusMinutes}
        initialTopThree={workerHub.topThree.map((i) => i.text)}
        onMoveTaskToToday={(taskId) => {
          const today = getTodayIso();
          updateWorkspace((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, dueDate: today, priority: "High" } : t
            ),
          }));
        }}
        onDropTask={(taskId) => handleDeleteTask(taskId)}
        onSaveTopThree={(titles) => {
          const today = getTodayIso();
          setWorkerHub((prev) => ({
            ...prev,
            topThreeDate: today,
            topThree: [0, 1, 2].map((idx) => ({
              id: prev.topThree[idx]?.id || `t3-${idx + 1}`,
              text: titles[idx] || "",
              done: false,
            })),
          }));
          // Also ensure non-empty Top 3 items exist in the user's open tasks
          titles
            .filter(Boolean)
            .forEach((title) => {
              const exists = tasks.some(
                (t) => !t.done && t.title.trim().toLowerCase() === title.toLowerCase()
              );
              if (!exists) {
                handleAddTask(title, "High", "Top 3");
              }
            });
        }}
        onLaunchFocusSprint={(mins) => {
          setActiveSection("focus");
          handleStartFocusFromPalette(mins);
        }}
      />
      <RoleOnboardingGate
        open={!roleProfile.onboardingCompleted || roleSetupOpen}
        isFirstLaunch={!roleProfile.onboardingCompleted}
        isSignedInMember={isSignedInMember}
        currentProfile={roleProfile}
        resolvedTheme={resolvedTheme}
        onApply={handleApplyRoleProfile}
        onClose={roleProfile.onboardingCompleted ? () => setRoleSetupOpen(false) : undefined}
        onSignInToUnlock={() => {
          stopAlarmLoop();
          onSignOut();
        }}
        pwa={pwa}
        onOpenWindowsGuide={() => setWindowsModalOpen(true)}
      />
    </div>
  );
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<ActiveSession | null>(() => getActiveSession());
  const [needsEmailLinkConfirm, setNeedsEmailLinkConfirm] = useState(false);
  const [emailLinkError, setEmailLinkError] = useState<string | null>(null);
  const {
    preference: themePreference,
    setPreference: setThemePreference,
    resolvedTheme,
    systemLabel: systemThemeLabel,
  } = useThemePreference();

  useEffect(() => {
    const canonicalUrl = window.location.origin + window.location.pathname;
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = canonicalUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement("meta");
      ogUrl.setAttribute("property", "og:url");
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalUrl;
  }, []);

  // Automatically complete passwordless Gmail verification link sign-in
  useEffect(() => {
    if (!isSignInWithEmailLink(auth, window.location.href)) return;
    let savedEmail: string | null = null;
    try {
      savedEmail = window.localStorage.getItem(EMAIL_SIGNIN_STORAGE_KEY);
    } catch {
      savedEmail = null;
    }
    if (!savedEmail) {
      setNeedsEmailLinkConfirm(true);
      return;
    }
    (async () => {
      try {
        await signInWithEmailLink(auth, savedEmail!, window.location.href);
        try {
          window.localStorage.removeItem(EMAIL_SIGNIN_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (err) {
        setNeedsEmailLinkConfirm(true);
        setEmailLinkError(
          err instanceof Error
            ? err.message
            : "Verification link expired or invalid. Please request a fresh email link."
        );
      }
    })();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const isGoogle = firebaseUser.providerData.some(
          (p) => p.providerId === "google.com"
        );
        const nextSession: ActiveSession = {
          userId: firebaseUser.uid,
          email: firebaseUser.email || "",
          displayName:
            firebaseUser.displayName ||
            (firebaseUser.email ? firebaseUser.email.split("@")[0] : "Student"),
          isGuest: false,
          authProvider: isGoogle ? "google" : "email",
          emailVerified: firebaseUser.emailVerified,
        };
        saveActiveSession(null); // Clear guest marker when signed into Firebase
        setSession(nextSession);
      } else {
        const localGuest = getActiveSession();
        setSession(localGuest && localGuest.isGuest ? localGuest : null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 flex items-center justify-center">
        <div className="inline-flex items-center gap-2.5 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400" />
          <span>Loading CommandPlan...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <AuthScreen
        onGuestContinue={(guestSession) => setSession(guestSession)}
        themePreference={themePreference}
        onChangeTheme={setThemePreference}
        systemThemeLabel={systemThemeLabel}
        needsEmailLinkConfirm={needsEmailLinkConfirm}
        emailLinkError={emailLinkError}
        onClearEmailLinkPrompt={() => {
          setNeedsEmailLinkConfirm(false);
          setEmailLinkError(null);
        }}
      />
    );
  }

  return (
    <CommandPlanWorkspace
      key={`${session.userId}-${session.emailVerified}`}
      session={session}
      themePreference={themePreference}
      onChangeTheme={setThemePreference}
      resolvedTheme={resolvedTheme}
      systemThemeLabel={systemThemeLabel}
      onRefreshVerification={async () => {
        if (auth.currentUser) {
          await auth.currentUser.reload();
          const refreshed = auth.currentUser;
          setSession({
            userId: refreshed.uid,
            email: refreshed.email || "",
            displayName:
              refreshed.displayName ||
              (refreshed.email ? refreshed.email.split("@")[0] : "Student"),
            isGuest: false,
            authProvider: refreshed.providerData.some((p) => p.providerId === "google.com")
              ? "google"
              : "email",
            emailVerified: refreshed.emailVerified,
          });
        }
      }}
      onSignOut={async () => {
        saveActiveSession(null);
        if (!session.isGuest && auth.currentUser) {
          await signOut(auth);
        }
        setSession(null);
      }}
    />
  );
}
