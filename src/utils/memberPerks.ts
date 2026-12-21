import { MemberAccentId, MomentumState } from "../types";

export const MEMBER_XP_MULTIPLIER = 1.25;
export const MEMBER_WELCOME_XP = 100;

export interface MemberAccentTheme {
  id: MemberAccentId;
  label: string;
  accent: string;
  lightAccent: string;
  description: string;
}

export const MEMBER_ACCENT_THEMES: MemberAccentTheme[] = [
  {
    id: "default",
    label: "Mode Default",
    accent: "#38bdf8",
    lightAccent: "#0284c7",
    description: "Follows each active mode's signature color",
  },
  {
    id: "aurora",
    label: "Aurora Teal",
    accent: "#2dd4bf",
    lightAccent: "#0f766e",
    description: "Crisp ocean-teal glow across every tab",
  },
  {
    id: "coral",
    label: "Solar Coral",
    accent: "#fb7185",
    lightAccent: "#be123c",
    description: "Warm high-contrast sunset coral accent",
  },
  {
    id: "indigo",
    label: "Royal Indigo",
    accent: "#818cf8",
    lightAccent: "#4338ca",
    description: "Deep midnight studio indigo highlight",
  },
  {
    id: "emerald",
    label: "Emerald Mint",
    accent: "#34d399",
    lightAccent: "#047857",
    description: "Fresh vitality green for fitness and streaks",
  },
  {
    id: "violet",
    label: "Electric Violet",
    accent: "#c084fc",
    lightAccent: "#7e22ce",
    description: "Bold ultraviolet focus highlight for deep study",
  },
  {
    id: "amber",
    label: "Amber Gold",
    accent: "#fbbf24",
    lightAccent: "#b45309",
    description: "Warm sunlit gold accent for achievement mode",
  },
  {
    id: "crimson",
    label: "Crimson Pulse",
    accent: "#f87171",
    lightAccent: "#b91c1c",
    description: "High-energy red built for sprint discipline",
  },
  {
    id: "cyan",
    label: "Cyber Cyan",
    accent: "#22d3ee",
    lightAccent: "#0e7490",
    description: "Sharp electric cyan for clean night sessions",
  },
  {
    id: "slate",
    label: "Arctic Silver",
    accent: "#cbd5e1",
    lightAccent: "#334155",
    description: "Minimal monochrome platinum aesthetic",
  },
];

const VALID_ACCENT_IDS = new Set<string>(MEMBER_ACCENT_THEMES.map((t) => t.id));
const ACCENT_STORAGE_PREFIX = "cp_member_accent_v1_";

export function loadMemberAccentId(userId: string): MemberAccentId {
  try {
    const raw = localStorage.getItem(`${ACCENT_STORAGE_PREFIX}${userId}`);
    if (raw && VALID_ACCENT_IDS.has(raw)) return raw as MemberAccentId;
    return "default";
  } catch {
    return "default";
  }
}

export function saveMemberAccentId(userId: string, accentId: MemberAccentId): void {
  try {
    localStorage.setItem(`${ACCENT_STORAGE_PREFIX}${userId}`, accentId);
  } catch {
    // Ignore storage errors
  }
}

export function getMemberAccentTheme(accentId: MemberAccentId): MemberAccentTheme | null {
  if (accentId === "default") return null;
  return MEMBER_ACCENT_THEMES.find((t) => t.id === accentId) || null;
}

export function getCurrentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function hasMonthlyStreakFreezeAvailable(
  momentum: MomentumState,
  isSignedInMember: boolean,
  now = new Date()
): boolean {
  if (!isSignedInMember) return false;
  return momentum.streakFreezeMonth !== getCurrentMonthKey(now);
}
