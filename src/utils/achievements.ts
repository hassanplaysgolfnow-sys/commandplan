import { MomentumState } from "../types";

export const STREAK_FREEZE_COST_XP = 150;

export interface AchievementBadge {
  id: string;
  label: string;
  description: string;
  unlocked: boolean;
  progressText: string;
  progressPct: number;
}

export function computeAchievements(
  momentum: MomentumState,
  bestExamReadinessPct: number
): AchievementBadge[] {
  const sprints = momentum.totalSprintsCompleted || 0;
  const streak = momentum.streakDays || 0;
  const tasksDone = momentum.totalTasksCompleted || 0;

  return [
    {
      id: "first-sprint",
      label: "First Sprint",
      description: "Complete your first uninterrupted Focus Sprint.",
      unlocked: sprints >= 1,
      progressText: `${Math.min(1, sprints)}/1 sprint`,
      progressPct: Math.min(100, sprints >= 1 ? 100 : 0),
    },
    {
      id: "streak-3",
      label: "3-Day Streak",
      description: "Show up and earn XP three days in a row.",
      unlocked: streak >= 3,
      progressText: `${Math.min(3, streak)}/3 days`,
      progressPct: Math.min(100, Math.round((streak / 3) * 100)),
    },
    {
      id: "streak-7",
      label: "7-Day Streak",
      description: "Build a full week of daily momentum.",
      unlocked: streak >= 7,
      progressText: `${Math.min(7, streak)}/7 days`,
      progressPct: Math.min(100, Math.round((streak / 7) * 100)),
    },
    {
      id: "tasks-10",
      label: "10 Tasks",
      description: "Check off 10 completed tasks.",
      unlocked: tasksDone >= 10,
      progressText: `${Math.min(10, tasksDone)}/10 tasks`,
      progressPct: Math.min(100, Math.round((tasksDone / 10) * 100)),
    },
    {
      id: "tasks-50",
      label: "50 Tasks",
      description: "Execute 50 completed tasks with consistency.",
      unlocked: tasksDone >= 50,
      progressText: `${Math.min(50, tasksDone)}/50 tasks`,
      progressPct: Math.min(100, Math.round((tasksDone / 50) * 100)),
    },
    {
      id: "exam-ready",
      label: "Exam Ready",
      description: "Reach at least 75% readiness on any upcoming exam.",
      unlocked: bestExamReadinessPct >= 75,
      progressText: `${Math.min(100, bestExamReadinessPct)}% / 75%`,
      progressPct: Math.min(100, Math.round((bestExamReadinessPct / 75) * 100)),
    },
  ];
}
