import { AIPersona, ModeId, NavSection } from "../types";

export type RoleId = "student" | "worker";

export type RoleVersionId =
  | "exam-sprinter"
  | "balanced-planner"
  | "deep-focus"
  | "sprint-operator"
  | "shift-ops"
  | "executive-calm";

export type ThemePackId =
  | "role-basic"
  | "obsidian-neon"
  | "nordic-frost"
  | "solar-amber"
  | "emerald-lab"
  | "crimson-focus"
  | "royal-violet";

export type AIPersonaPresetId =
  | "default"
  | "concise"
  | "socratic"
  | "accountability"
  | "mentor";

export interface RoleVersionPreset {
  id: RoleVersionId;
  role: RoleId;
  label: string;
  tagline: string;
  description: string;
  defaultMode: ModeId;
  defaultSection: NavSection;
  defaultFocusMinutes: number;
  checklistHeading: string;
  quickAddTags: string[];
  defaultAiPersona: "teacher" | "coach";
  powerWidgets: string[];
  sampleTasks: string[];
  badge: string;
}

export interface RoleDefinition {
  id: RoleId;
  label: string;
  shortLabel: string;
  workspaceTitle: string;
  description: string;
  aiLabel: string;
  aiPersona: "teacher" | "coach";
  emphasizedSections: NavSection[];
  defaultQuickAddTags: string[];
  basicAccent: string;
  basicLightAccent: string;
  basicSurfaceTint: string;
  basicThemeLabel: string;
  versions: RoleVersionPreset[];
}

export interface ThemePack {
  id: ThemePackId;
  label: string;
  accent: string;
  lightAccent: string;
  surfaceTintDark: string;
  surfaceTintLight: string;
  surfaceGlowDark: string;
  surfaceGlowLight: string;
  borderAccentDark: string;
  borderAccentLight: string;
  description: string;
  memberOnly: boolean;
}

export interface SavedAIPrompt {
  id: string;
  label: string;
  text: string;
  createdAt: number;
}

export interface RoleProfileState {
  onboardingCompleted: boolean;
  role: RoleId;
  version: RoleVersionId;
  themePack: ThemePackId;
  aiExpandedContext: boolean;
  aiPersonaPreset: AIPersonaPresetId;
  updatedAt: number;
}

export const AI_PERSONA_PRESETS: Array<{
  id: AIPersonaPresetId;
  label: string;
  instruction: string;
}> = [
  { id: "default", label: "Balanced", instruction: "" },
  {
    id: "concise",
    label: "Concise Bullets",
    instruction: "Reply in ultra-concise bullet points only — zero intro fluff.",
  },
  {
    id: "socratic",
    label: "Socratic Guide",
    instruction: "Teach primarily through guiding questions so the user discovers each step.",
  },
  {
    id: "accountability",
    label: "Direct Coach",
    instruction: "Be blunt, tactical, and focused on immediate next actions and deadlines.",
  },
  {
    id: "mentor",
    label: "Calm Mentor",
    instruction: "Use a supportive, measured tone that prioritizes clarity and sustainable pacing.",
  },
];

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: "student",
    label: "Student",
    shortLabel: "Student",
    workspaceTitle: "Study Command",
    description: "Exam readiness, flashcards, homework priority, Focus Shield, and AI Tutor / Teacher.",
    aiLabel: "AI Tutor / Teacher",
    aiPersona: "teacher",
    emphasizedSections: ["school", "focus", "shield", "checklist", "schedule"],
    defaultQuickAddTags: ["Homework", "Exam Prep", "Reading", "Lab", "Quiz"],
    basicAccent: "#38bdf8",
    basicLightAccent: "#0284c7",
    basicSurfaceTint: "transparent",
    basicThemeLabel: "Basic Sky (Guest Default)",
    versions: [
      {
        id: "exam-sprinter",
        role: "student",
        label: "Exam Sprinter",
        tagline: "Countdowns, Exam Readiness % & Flashcards Due queue",
        description: "Centers exam countdowns, Exam Readiness %, due flashcards, and timed practice tests.",
        defaultMode: "school",
        defaultSection: "dashboard",
        defaultFocusMinutes: 45,
        checklistHeading: "Homework & Exam Targets",
        quickAddTags: ["Exam Prep", "Flashcards", "Past Paper", "Homework"],
        defaultAiPersona: "teacher",
        powerWidgets: ["Exam Countdowns", "Exam Readiness %", "Flashcards Due Queue", "Focus Sprint", "Timetable Ctrl+V"],
        sampleTasks: [
          "Review 20 due Biology flashcards",
          "Complete Chapter 5 practice quiz",
          "Highlight weak formulas for Midterm",
        ],
        badge: "45m sprints",
      },
      {
        id: "balanced-planner",
        role: "student",
        label: "Balanced Planner",
        tagline: "Classes, homework priorities & daily schedule",
        description: "Balances class schedule, homework priorities, study sprints, and calm daily resets.",
        defaultMode: "school",
        defaultSection: "dashboard",
        defaultFocusMinutes: 25,
        checklistHeading: "Homework Priority",
        quickAddTags: ["Homework", "Lecture", "Reading", "Study"],
        defaultAiPersona: "teacher",
        powerWidgets: ["Class Timetable", "Homework Priority", "Daily Schedule", "Focus Sprint", "Exam Readiness %"],
        sampleTasks: [
          "Finish Calculus problem set",
          "Sync weekly class timetable",
          "30-min evening reset & reading",
        ],
        badge: "25m sprints",
      },
      {
        id: "deep-focus",
        role: "student",
        label: "Deep Focus",
        tagline: "Focus Sprints, ambient mixer, Focus Shield & streaks/XP",
        description: "Built around shielded 50-minute sprints, ambient soundscapes, and streak momentum.",
        defaultMode: "focus",
        defaultSection: "dashboard",
        defaultFocusMinutes: 50,
        checklistHeading: "Deep Study Queue",
        quickAddTags: ["Deep Study", "Proofs", "Essay", "Problem Set"],
        defaultAiPersona: "teacher",
        powerWidgets: ["Focus Sprints", "Ambient Mixer", "Focus Shield", "Streaks & XP", "Homework Priority"],
        sampleTasks: [
          "50m shielded essay drafting",
          "Solve 6 past-paper proofs",
          "Zero-distraction notes summary",
        ],
        badge: "50m sprints",
      },
    ],
  },
  {
    id: "worker",
    label: "Worker",
    shortLabel: "Worker",
    workspaceTitle: "Execution Desk",
    description: "Optional workspace for Top-3 non-negotiables, deep work blocks, SOPs, and AI Coach.",
    aiLabel: "AI Coach",
    aiPersona: "coach",
    emphasizedSections: ["schedule", "focus", "analytics", "checklist"],
    defaultQuickAddTags: ["Deep Work", "Meeting", "SOP", "Status", "Blocker"],
    basicAccent: "#818cf8",
    basicLightAccent: "#4338ca",
    basicSurfaceTint: "transparent",
    basicThemeLabel: "Basic Indigo (Guest Default)",
    versions: [
      {
        id: "sprint-operator",
        role: "worker",
        label: "Sprint Operator",
        tagline: "High-output shipping & deep work blocks",
        description: "Built around daily Top-3 priorities, time-blocking, and weekly output.",
        defaultMode: "focus",
        defaultSection: "dashboard",
        defaultFocusMinutes: 45,
        checklistHeading: "Active Sprint Tasks",
        quickAddTags: ["Deep Work", "Ship", "Blocker", "PR Review"],
        defaultAiPersona: "coach",
        powerWidgets: ["Top-3 Non-Negotiables", "Deep Work Blocks", "Meeting Actions", "SOP Checklists", "Weekly Output"],
        sampleTasks: [
          "Ship client proposal draft",
          "Clear 3 blocker tickets",
          "Run 45m deep execution block",
        ],
        badge: "45m sprints",
      },
      {
        id: "shift-ops",
        role: "worker",
        label: "Shift & Ops",
        tagline: "Recurring SOPs, shift handoffs & routines",
        description: "Tracks operational checklists, meeting follow-ups, and clean handoffs.",
        defaultMode: "daily",
        defaultSection: "dashboard",
        defaultFocusMinutes: 25,
        checklistHeading: "Shift & Ops Queue",
        quickAddTags: ["SOP", "Handoff", "Audit", "Shift"],
        defaultAiPersona: "coach",
        powerWidgets: ["SOP Checklists", "Top-3 Non-Negotiables", "Meeting Actions", "Deep Work Blocks", "Weekly Output"],
        sampleTasks: [
          "Complete opening ops audit",
          "Log afternoon handoff notes",
          "Confirm tomorrow's shift times",
        ],
        badge: "25m sprints",
      },
      {
        id: "executive-calm",
        role: "worker",
        label: "Executive Calm",
        tagline: "Strategic Top-3, status updates & quiet focus",
        description: "Low-noise overview anchored on outcomes, protected focus, and debriefs.",
        defaultMode: "projects",
        defaultSection: "dashboard",
        defaultFocusMinutes: 30,
        checklistHeading: "Executive Priorities",
        quickAddTags: ["Strategy", "Status", "Decision", "Meeting"],
        defaultAiPersona: "coach",
        powerWidgets: ["Top-3 Non-Negotiables", "Weekly Output", "Meeting Actions", "Deep Work Blocks", "SOP Checklists"],
        sampleTasks: [
          "Review Q1 milestone progress",
          "Draft stakeholder status update",
          "Protect 1h focus block tomorrow",
        ],
        badge: "30m sprints",
      },
    ],
  },
];

export const MEMBER_THEME_PACKS: ThemePack[] = [
  {
    id: "obsidian-neon",
    label: "Obsidian Neon",
    accent: "#22d3ee",
    lightAccent: "#0e7490",
    surfaceTintDark: "rgba(34, 211, 238, 0.08)",
    surfaceTintLight: "rgba(14, 116, 144, 0.055)",
    surfaceGlowDark: "rgba(34, 211, 238, 0.14)",
    surfaceGlowLight: "rgba(14, 116, 144, 0.08)",
    borderAccentDark: "rgba(34, 211, 238, 0.24)",
    borderAccentLight: "rgba(14, 116, 144, 0.24)",
    description: "Crisp electric cyan over deep obsidian glass",
    memberOnly: true,
  },
  {
    id: "nordic-frost",
    label: "Nordic Frost",
    accent: "#7dd3fc",
    lightAccent: "#0369a1",
    surfaceTintDark: "rgba(125, 211, 252, 0.075)",
    surfaceTintLight: "rgba(3, 105, 161, 0.05)",
    surfaceGlowDark: "rgba(186, 230, 253, 0.12)",
    surfaceGlowLight: "rgba(2, 132, 199, 0.07)",
    borderAccentDark: "rgba(125, 211, 252, 0.22)",
    borderAccentLight: "rgba(3, 105, 161, 0.22)",
    description: "Cool glacier ice blues tuned for calm focus",
    memberOnly: true,
  },
  {
    id: "solar-amber",
    label: "Solar Amber",
    accent: "#fbbf24",
    lightAccent: "#b45309",
    surfaceTintDark: "rgba(251, 191, 36, 0.075)",
    surfaceTintLight: "rgba(180, 83, 9, 0.05)",
    surfaceGlowDark: "rgba(245, 158, 11, 0.13)",
    surfaceGlowLight: "rgba(180, 83, 9, 0.07)",
    borderAccentDark: "rgba(251, 191, 36, 0.24)",
    borderAccentLight: "rgba(180, 83, 9, 0.22)",
    description: "Warm sunlit amber crafted for streak momentum",
    memberOnly: true,
  },
  {
    id: "emerald-lab",
    label: "Emerald Lab",
    accent: "#34d399",
    lightAccent: "#047857",
    surfaceTintDark: "rgba(52, 211, 153, 0.075)",
    surfaceTintLight: "rgba(4, 120, 87, 0.05)",
    surfaceGlowDark: "rgba(16, 185, 129, 0.13)",
    surfaceGlowLight: "rgba(4, 120, 87, 0.07)",
    borderAccentDark: "rgba(52, 211, 153, 0.24)",
    borderAccentLight: "rgba(4, 120, 87, 0.22)",
    description: "Precision laboratory emerald with clean contrast",
    memberOnly: true,
  },
  {
    id: "crimson-focus",
    label: "Crimson Focus",
    accent: "#fb7185",
    lightAccent: "#be123c",
    surfaceTintDark: "rgba(251, 113, 133, 0.075)",
    surfaceTintLight: "rgba(190, 18, 60, 0.05)",
    surfaceGlowDark: "rgba(244, 63, 94, 0.13)",
    surfaceGlowLight: "rgba(190, 18, 60, 0.07)",
    borderAccentDark: "rgba(251, 113, 133, 0.24)",
    borderAccentLight: "rgba(190, 18, 60, 0.22)",
    description: "High-urgency crimson accent built for sprint execution",
    memberOnly: true,
  },
  {
    id: "royal-violet",
    label: "Royal Violet",
    accent: "#c084fc",
    lightAccent: "#7e22ce",
    surfaceTintDark: "rgba(192, 132, 252, 0.085)",
    surfaceTintLight: "rgba(126, 34, 206, 0.055)",
    surfaceGlowDark: "rgba(168, 85, 247, 0.14)",
    surfaceGlowLight: "rgba(126, 34, 206, 0.08)",
    borderAccentDark: "rgba(192, 132, 252, 0.25)",
    borderAccentLight: "rgba(126, 34, 206, 0.22)",
    description: "Rich violet studio tint for creative and deep study",
    memberOnly: true,
  },
];

// Map legacy theme pack IDs from v1 so existing users keep their chosen color family
const LEGACY_THEME_MAP: Record<string, ThemePackId> = {
  "obsidian-cyan": "obsidian-neon",
  "aurora-teal": "emerald-lab",
  "royal-indigo": "nordic-frost",
  "electric-violet": "royal-violet",
  "solar-coral": "crimson-focus",
  "amber-gold": "solar-amber",
};

const ROLE_STORAGE_V2_PREFIX = "cp_role_profile_v2_";
const ROLE_STORAGE_V1_PREFIX = "cp_role_profile_v1_";
const SAVED_PROMPTS_PREFIX = "cp_saved_ai_prompts_v1_";

const VALID_ROLES = new Set<RoleId>(["student", "worker"]);
const VALID_VERSIONS = new Set<RoleVersionId>(
  ROLE_DEFINITIONS.flatMap((r) => r.versions.map((v) => v.id))
);
const VALID_THEME_PACKS = new Set<ThemePackId>([
  "role-basic",
  ...MEMBER_THEME_PACKS.map((p) => p.id),
]);
const VALID_PERSONA_PRESETS = new Set<AIPersonaPresetId>(
  AI_PERSONA_PRESETS.map((p) => p.id)
);

export function getRoleDefinition(role: RoleId): RoleDefinition {
  return ROLE_DEFINITIONS.find((r) => r.id === role) || ROLE_DEFINITIONS[0];
}

export function getRoleVersionPreset(role: RoleId, version: RoleVersionId): RoleVersionPreset {
  const def = getRoleDefinition(role);
  return def.versions.find((v) => v.id === version) || def.versions[0];
}

export function getThemePack(packId: ThemePackId): ThemePack | null {
  if (packId === "role-basic") return null;
  return MEMBER_THEME_PACKS.find((p) => p.id === packId) || null;
}

export function getDefaultAiPersonaForRole(role: RoleId): AIPersona {
  return getRoleDefinition(role).aiPersona;
}

export function resolveEffectiveRoleTheme(
  profile: RoleProfileState,
  isSignedInMember: boolean
): {
  accent: string;
  lightAccent: string;
  surfaceTintDark: string;
  surfaceTintLight: string;
  surfaceGlowDark: string;
  surfaceGlowLight: string;
  borderAccentDark: string;
  borderAccentLight: string;
  label: string;
} {
  const roleDef = getRoleDefinition(profile.role);
  if (isSignedInMember && profile.themePack !== "role-basic") {
    const pack = getThemePack(profile.themePack);
    if (pack) {
      return {
        accent: pack.accent,
        lightAccent: pack.lightAccent,
        surfaceTintDark: pack.surfaceTintDark,
        surfaceTintLight: pack.surfaceTintLight,
        surfaceGlowDark: pack.surfaceGlowDark,
        surfaceGlowLight: pack.surfaceGlowLight,
        borderAccentDark: pack.borderAccentDark,
        borderAccentLight: pack.borderAccentLight,
        label: pack.label,
      };
    }
  }
  return {
    accent: roleDef.basicAccent,
    lightAccent: roleDef.basicLightAccent,
    surfaceTintDark: "transparent",
    surfaceTintLight: "transparent",
    surfaceGlowDark: "transparent",
    surfaceGlowLight: "transparent",
    borderAccentDark: "rgba(255, 255, 255, 0.08)",
    borderAccentLight: "rgba(15, 23, 42, 0.1)",
    label: roleDef.basicThemeLabel,
  };
}

export function getDefaultRoleProfile(): RoleProfileState {
  return {
    onboardingCompleted: false,
    role: "student",
    version: "balanced-planner",
    themePack: "role-basic",
    aiExpandedContext: true,
    aiPersonaPreset: "default",
    updatedAt: 0,
  };
}

function normalizeThemePack(raw: unknown): ThemePackId {
  if (typeof raw !== "string") return "role-basic";
  if (VALID_THEME_PACKS.has(raw as ThemePackId)) return raw as ThemePackId;
  if (raw in LEGACY_THEME_MAP) return LEGACY_THEME_MAP[raw];
  return "role-basic";
}

export function loadRoleProfile(userId: string): RoleProfileState {
  try {
    const raw =
      localStorage.getItem(`${ROLE_STORAGE_V2_PREFIX}${userId}`) ||
      localStorage.getItem(`${ROLE_STORAGE_V1_PREFIX}${userId}`);
    if (!raw) return getDefaultRoleProfile();
    const o = JSON.parse(raw) as Record<string, unknown>;
    const migratedFromTeacher = o.role === "teacher";
    const role: RoleId =
      typeof o.role === "string" && VALID_ROLES.has(o.role as RoleId)
        ? (o.role as RoleId)
        : "student";
    const roleDef = getRoleDefinition(role);
    const defaultStudentVersion: RoleVersionId =
      role === "student" ? "balanced-planner" : roleDef.versions[0].id;
    const version: RoleVersionId =
      !migratedFromTeacher &&
      typeof o.version === "string" &&
      VALID_VERSIONS.has(o.version as RoleVersionId) &&
      roleDef.versions.some((v) => v.id === o.version)
        ? (o.version as RoleVersionId)
        : defaultStudentVersion;
    const themePack = normalizeThemePack(o.themePack);
    const aiPersonaPreset: AIPersonaPresetId =
      typeof o.aiPersonaPreset === "string" &&
      VALID_PERSONA_PRESETS.has(o.aiPersonaPreset as AIPersonaPresetId)
        ? (o.aiPersonaPreset as AIPersonaPresetId)
        : "default";

    const resolved: RoleProfileState = {
      onboardingCompleted: Boolean(o.onboardingCompleted),
      role,
      version,
      themePack,
      aiExpandedContext: o.aiExpandedContext !== false,
      aiPersonaPreset,
      updatedAt: typeof o.updatedAt === "number" ? o.updatedAt : Date.now(),
    };

    if (migratedFromTeacher) {
      saveRoleProfile(userId, { ...resolved, updatedAt: Date.now() });
    }
    return resolved;
  } catch {
    return getDefaultRoleProfile();
  }
}

export function saveRoleProfile(userId: string, profile: RoleProfileState): void {
  try {
    localStorage.setItem(`${ROLE_STORAGE_V2_PREFIX}${userId}`, JSON.stringify(profile));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export function loadSavedAIPrompts(userId: string): SavedAIPrompt[] {
  try {
    const raw = localStorage.getItem(`${SAVED_PROMPTS_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p): p is SavedAIPrompt =>
          Boolean(p) &&
          typeof p === "object" &&
          typeof (p as SavedAIPrompt).id === "string" &&
          typeof (p as SavedAIPrompt).label === "string" &&
          typeof (p as SavedAIPrompt).text === "string"
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function saveSavedAIPrompts(userId: string, prompts: SavedAIPrompt[]): void {
  try {
    localStorage.setItem(`${SAVED_PROMPTS_PREFIX}${userId}`, JSON.stringify(prompts.slice(0, 20)));
  } catch {
    // Ignore quota errors
  }
}
