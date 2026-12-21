import { generateId } from "./time";

/* ---------------- WORKER HUB ---------------- */

export interface TopThreeItem {
  id: string;
  text: string;
  done: boolean;
}

export interface MeetingActionItem {
  id: string;
  text: string;
  owner: string;
  done: boolean;
  createdAt: number;
}

export interface SOPChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface SOPChecklist {
  id: string;
  title: string;
  items: SOPChecklistItem[];
}

export interface WorkerHubState {
  topThreeDate: string;
  topThree: TopThreeItem[];
  meetingActions: MeetingActionItem[];
  sopChecklists: SOPChecklist[];
  activeSopId: string;
}

const WORKER_HUB_PREFIX = "cp_worker_hub_v1_";

export function getDefaultWorkerHubState(todayIso: string): WorkerHubState {
  const defaultSopId = "sop-shift-open";
  return {
    topThreeDate: todayIso,
    topThree: [
      { id: "t3-1", text: "", done: false },
      { id: "t3-2", text: "", done: false },
      { id: "t3-3", text: "", done: false },
    ],
    meetingActions: [],
    sopChecklists: [
      {
        id: defaultSopId,
        title: "Daily Shift / Startup SOP",
        items: [
          { id: generateId(), text: "Review inbox & urgent blockers (10m cap)", done: false },
          { id: generateId(), text: "Confirm today's Top-3 non-negotiables", done: false },
          { id: generateId(), text: "Protect first deep work block on calendar", done: false },
          { id: generateId(), text: "Post end-of-day handoff / status note", done: false },
        ],
      },
      {
        id: "sop-weekly-close",
        title: "Weekly Closeout SOP",
        items: [
          { id: generateId(), text: "Clear open meeting action items", done: false },
          { id: generateId(), text: "Review weekly output metrics & wins", done: false },
          { id: generateId(), text: "Block priority sprints for Monday", done: false },
        ],
      },
    ],
    activeSopId: defaultSopId,
  };
}

export function loadWorkerHubState(userId: string, todayIso: string): WorkerHubState {
  try {
    const raw = localStorage.getItem(`${WORKER_HUB_PREFIX}${userId}`);
    if (!raw) return getDefaultWorkerHubState(todayIso);
    const o = JSON.parse(raw) as Partial<WorkerHubState>;
    const defaults = getDefaultWorkerHubState(todayIso);
    const topThree =
      Array.isArray(o.topThree) && o.topThree.length === 3
        ? o.topThree.map((item, idx) => ({
            id: typeof item?.id === "string" ? item.id : `t3-${idx + 1}`,
            text: typeof item?.text === "string" ? item.text : "",
            done: Boolean(item?.done),
          }))
        : defaults.topThree;
    const meetingActions = Array.isArray(o.meetingActions) ? o.meetingActions : [];
    const sopChecklists =
      Array.isArray(o.sopChecklists) && o.sopChecklists.length > 0
        ? o.sopChecklists
        : defaults.sopChecklists;
    const activeSopId =
      typeof o.activeSopId === "string" && sopChecklists.some((s) => s.id === o.activeSopId)
        ? o.activeSopId
        : sopChecklists[0].id;
    // Reset check state only if it's a new day? Keep user text intact so nothing is ever lost.
    return {
      topThreeDate: typeof o.topThreeDate === "string" ? o.topThreeDate : todayIso,
      topThree:
        o.topThreeDate && o.topThreeDate !== todayIso
          ? topThree.map((item) => ({ ...item, done: false }))
          : topThree,
      meetingActions,
      sopChecklists,
      activeSopId,
    };
  } catch {
    return getDefaultWorkerHubState(todayIso);
  }
}

export function saveWorkerHubState(userId: string, state: WorkerHubState): void {
  try {
    localStorage.setItem(`${WORKER_HUB_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
