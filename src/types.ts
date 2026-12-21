export type ModeId = "daily" | "school" | "fitness" | "projects" | "focus";

export type DayOfWeek = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

export const DAYS_OF_WEEK: DayOfWeek[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type ThemePreference = "system" | "dark" | "light";

export type NavSection =
  | "dashboard"
  | "checklist"
  | "notes"
  | "schedule"
  | "calendar"
  | "goals"
  | "school"
  | "alarms"
  | "focus"
  | "analytics"
  | "shield";

export type ShieldScope = "focus-only" | "study-hours" | "always";

export interface BlockedSiteItem {
  id: string;
  domain: string;
  enabled: boolean;
  scope: ShieldScope;
  isDefault?: boolean;
  addedAt: number;
}

export interface BlockedAppItem {
  id: string;
  processName: string;
  label: string;
  enabled: boolean;
}

export interface FocusShieldStats {
  activeMinutes: number;
  sitesBlockedCount: number;
  streakDays: number;
  lastActiveDate: string | null;
  distractionAlertsCount?: number;
}

export interface FocusShieldState {
  sites: BlockedSiteItem[];
  strictLock: boolean;
  stats: FocusShieldStats;
  blockedApps?: BlockedAppItem[];
  tabGuardEnabled?: boolean;
  autoFullscreenOnSprint?: boolean;
}

export interface ModeConfig {
  id: ModeId;
  label: string;
  subtitle: string;
  accent: string;
  lightAccent: string;
  defaultTag: string;
}

export const MODES: ModeConfig[] = [
  {
    id: "daily",
    label: "Daily Reset",
    subtitle: "General daily habits & non-negotiables",
    accent: "#38bdf8",
    lightAccent: "#0284c7",
    defaultTag: "Daily",
  },
  {
    id: "school",
    label: "School & Study",
    subtitle: "Homework, class schedules, exam countdowns & AI study planner",
    accent: "#a855f7",
    lightAccent: "#7e22ce",
    defaultTag: "Study",
  },
  {
    id: "fitness",
    label: "Fitness & Health",
    subtitle: "Workouts, nutrition & recovery",
    accent: "#22c55e",
    lightAccent: "#15803d",
    defaultTag: "Health",
  },
  {
    id: "projects",
    label: "Projects & Build",
    subtitle: "Coding & personal projects",
    accent: "#f59e0b",
    lightAccent: "#b45309",
    defaultTag: "Build",
  },
  {
    id: "focus",
    label: "Focus Sprint",
    subtitle: "Distraction-free sprint timer & deep work",
    accent: "#f43f5e",
    lightAccent: "#be123c",
    defaultTag: "Sprint",
  },
];

export type BuiltInSoundId =
  | "soft-chime"
  | "digital-beep"
  | "urgent-alarm"
  | "zen-bell"
  | "upbeat-arpeggio";

export const BUILT_IN_SOUNDS: Array<{ id: BuiltInSoundId; name: string; description: string }> = [
  { id: "soft-chime", name: "Soft Chime", description: "Warm harmonic triad chime" },
  { id: "digital-beep", name: "Digital Beep", description: "Crisp dual-tone digital pulse" },
  { id: "urgent-alarm", name: "Urgent Alarm", description: "High-clarity alternating alert" },
  { id: "zen-bell", name: "Zen Bell", description: "Deep resonant meditation bell" },
  { id: "upbeat-arpeggio", name: "Upbeat Arpeggio", description: "Bright rising four-note melody" },
];

export interface CustomAudioMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface SoundSettings {
  muted: boolean;
  volume: number; // 0.0 to 1.0
  reminderSoundId: string; // BuiltInSoundId or custom:<id>
  alarmSoundId: string;    // BuiltInSoundId or custom:<id>
  focusSoundId: string;    // BuiltInSoundId or custom:<id>
  customTracks: CustomAudioMeta[];
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  muted: false,
  volume: 0.8,
  reminderSoundId: "soft-chime",
  alarmSoundId: "urgent-alarm",
  focusSoundId: "upbeat-arpeggio",
  customTracks: [],
};

export interface UserAccount {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: number;
}

export interface ActiveSession {
  userId: string;
  email: string;
  displayName: string;
  isGuest: boolean;
  authProvider: "google" | "email" | "guest";
  emailVerified: boolean;
}

export type TaskStatus = "todo" | "doing" | "done";

export interface TaskItem {
  id: string;
  mode: ModeId;
  title: string;
  done: boolean;
  status?: TaskStatus;
  dueDate?: string; // YYYY-MM-DD optional
  priority: "High" | "Normal";
  tag: string;
  createdAt: number;
}

export interface SchoolClass {
  id: string;
  day: DayOfWeek;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  subject: string;
  roomOrNotes: string;
  alertBeforeMinutes: number | null;
}

export interface ExamItem {
  id: string;
  subject: string;
  examTitle: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM or ""
  location: string;
  priorityTopics: string[];
  alertEnabled: boolean;
}

export interface StudyPlanItem {
  id: string;
  subject: string;
  title: string;
  priority: "High" | "Normal";
  targetDate: string; // YYYY-MM-DD
  done: boolean;
}

export interface ScheduleBlock {
  id: string;
  day: DayOfWeek;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  title: string;
  color: string;
  notifyOnStart: boolean;
  source: "manual" | "ai-study";
}

export interface AlarmItem {
  id: string;
  time: string; // HH:MM
  label: string;
  days: DayOfWeek[];
  enabled: boolean;
  soundId?: string; // BuiltInSoundId or custom:<id>
}

export interface ReminderItem {
  id: string;
  targetTime: string; // HH:MM
  targetDate: string; // YYYY-MM-DD
  targetTimestamp?: number; // Epoch ms for drift-free background tab triggering
  label: string;
  triggered: boolean;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
}

export interface AlertBanner {
  id: string;
  title: string;
  message: string;
  accent: string;
  kind: "alarm" | "reminder" | "focus" | "schedule" | "test";
  timestamp: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export type TestQuestionType = "mcq" | "true_false" | "fill_blank" | "short_answer";
export type TestDifficulty = "easy" | "medium" | "hard" | "exam";
export type TestSourceType = "reviews" | "exam" | "notes" | "custom";

export interface TestQuestion {
  id: string;
  type: TestQuestionType;
  section: string;
  question: string;
  options: string[];
  correctIndex: number; // 0..N for mcq/true_false, -1 otherwise
  answerText: string;
  explanation: string;
  points: number;
}

export interface GeneratedTest {
  id: string;
  title: string;
  subject: string;
  instructions: string;
  suggestedMinutes: number;
  totalPoints: number;
  difficulty: TestDifficulty;
  sourceType: TestSourceType;
  questions: TestQuestion[];
  createdAt: number;
  lastScore?: {
    earned: number;
    total: number;
    percent: number;
    takenAt: number;
  };
}

export type AIProposalOp = "add" | "edit" | "delete" | "control";

export type AIProposalEntity =
  | "task"
  | "block"
  | "class"
  | "exam"
  | "studyItem"
  | "alarm"
  | "reminder"
  | "brainDump"
  | "flashcard"
  | "shieldSite"
  | "yearEvent"
  | "goal"
  | "appControl";

export interface AICitationSource {
  title?: string;
  url: string;
}

export interface ProposedChange {
  id: string;
  op: AIProposalOp;
  entity: AIProposalEntity;
  targetId?: string;
  summary: string;
  detail?: string;
  blockedReason?: string;
  payload: Record<string, unknown>;
}

export type PhotoAttachmentScope = "task" | "brain-dump" | "ai-chat" | "schedule-import";

export interface PhotoAttachment {
  id: string;
  userId: string;
  scope: PhotoAttachmentScope;
  ownerId: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  createdAt: number;
}

export type MemberAccentId =
  | "default"
  | "aurora"
  | "coral"
  | "indigo"
  | "emerald"
  | "violet"
  | "amber"
  | "crimson"
  | "cyan"
  | "slate";

export type AIPersona = "teacher" | "prep" | "coach" | "general" | "fitness" | "study";

export type SRSRating = "again" | "good" | "easy";

export interface SRSFlashcard {
  id: string;
  front: string;
  back: string;
  dueAt: number;
  reps: number;
  lastRating?: SRSRating;
  lastReviewedAt?: number;
}

export interface FlashcardDeck {
  id: string;
  subject: string;
  cards: SRSFlashcard[];
  createdAt: number;
}

export interface FocusSessionRecord {
  id: string;
  mode: ModeId;
  minutes: number;
  completedAt: number;
  dateIso: string;
}

export interface TaskCompletionRecord {
  taskId: string;
  mode: ModeId;
  completedAt: number;
  hour: number;
  dateIso: string;
}

export interface FocusAnalyticsState {
  focusSessions: FocusSessionRecord[];
  taskCompletions: TaskCompletionRecord[];
}

export type GoalCategory = "life" | "study" | "fitness" | "career" | "finance" | "creative";

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface GoalItem {
  id: string;
  title: string;
  category: GoalCategory;
  targetDate?: string; // YYYY-MM-DD optional
  notes?: string;
  milestones: GoalMilestone[];
  progress: number; // 0..100
  done: boolean;
  xpReward: number;
  createdAt: number;
}

export interface MomentumState {
  xp: number;
  level: number;
  streakDays: number;
  lastActiveDate: string | null;
  activeDates: string[];
  awardedTaskIds: string[];
  totalTasksCompleted: number;
  totalSprintsCompleted: number;
  welcomeBonusClaimed?: boolean;
  streakFreezeMonth?: string | null;
  streakFreezesUsed?: number;
  streakFreezeTokens?: number;
  awardedGoalKeys?: string[];
}

export type YearEventCategory = "personal" | "academic" | "deadline" | "fitness" | "travel";

export interface YearCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD (start date)
  endDate?: string; // YYYY-MM-DD optional inclusive end date for multi-day spans
  title: string;
  category: YearEventCategory;
  color: string;
  time?: string; // HH:MM optional
  notes?: string;
  repeatsYearly?: boolean;
  createdAt: number;
}

export interface AICoachMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  images?: PhotoAttachment[];
  topPriority?: string;
  studySummary?: string;
  quizQuestions?: QuizQuestion[];
  proposedChanges?: ProposedChange[];
  sources?: AICitationSource[];
  applied?: boolean;
  discarded?: boolean;
  appliedCount?: number;
  isError?: boolean;
}

export interface UserWorkspaceData {
  activeMode: ModeId;
  tasks: TaskItem[];
  schoolClasses: SchoolClass[];
  exams: ExamItem[];
  studyPlan: StudyPlanItem[];
  scheduleBlocks: ScheduleBlock[];
  alarms: AlarmItem[];
  reminders: ReminderItem[];
  brainDump: string;
  flashcards: Flashcard[];
  soundSettings: SoundSettings;
}
