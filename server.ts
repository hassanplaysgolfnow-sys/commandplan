import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_CANDIDATES = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-helium",
] as const;
const retiredModels = new Set<string>();

const VALID_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
type DayName = (typeof VALID_DAYS)[number];

const VALID_MODES = ["daily", "school", "fitness", "projects", "focus"] as const;
const VALID_SECTIONS = [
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
] as const;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in the server environment.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function extractErrorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return "";
  }
}

function getErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === "object" && "status" in err) {
    const s = (err as { status?: unknown }).status;
    if (typeof s === "number") return s;
  }
  return undefined;
}

function isRateLimitError(err: unknown): boolean {
  if (getErrorStatus(err) === 429) return true;
  const msg = extractErrorText(err).toUpperCase();
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("RATE LIMIT") ||
    msg.includes("RATE_LIMIT") ||
    msg.includes("QUOTA")
  );
}

function isServiceUnavailableError(err: unknown): boolean {
  if (getErrorStatus(err) === 503) return true;
  const msg = extractErrorText(err).toUpperCase();
  return msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("OVERLOADED");
}

function isModelNotFoundError(err: unknown): boolean {
  if (getErrorStatus(err) === 404) return true;
  const msg = extractErrorText(err).toUpperCase();
  return msg.includes("404") || msg.includes("NOT_FOUND") || msg.includes("NO LONGER AVAILABLE");
}

function handleGeminiError(err: unknown, res: express.Response) {
  console.error("Gemini API error:", err);
  if (isRateLimitError(err)) {
    res.status(429).json({
      error: "Rate limit hit — wait 30 seconds and retry.",
      retryAfterSec: 30,
    });
    return;
  }
  const message = extractErrorText(err) || "Failed to process AI request.";
  const status =
    message.includes("API_KEY_INVALID") || message.includes("400")
      ? 400
      : message.includes("PERMISSION_DENIED") || message.includes("403")
        ? 403
        : isModelNotFoundError(err)
          ? 404
          : 500;
  res.status(status).json({ error: message });
}

function normalizeDayName(raw: string | undefined, fallback: DayName = "Mon"): DayName {
  const s = (raw || "").trim().toLowerCase();
  if (s.startsWith("mon")) return "Mon";
  if (s.startsWith("tue")) return "Tue";
  if (s.startsWith("wed")) return "Wed";
  if (s.startsWith("thu")) return "Thu";
  if (s.startsWith("fri")) return "Fri";
  if (s.startsWith("sat")) return "Sat";
  if (s.startsWith("sun")) return "Sun";
  return fallback;
}

function timeToMin(hhmm: string | undefined): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

function minToTime(min: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function normalizeHHMM(raw: string | undefined, fallback = "09:00"): string {
  const direct = timeToMin(raw);
  if (direct >= 0) return minToTime(direct);
  const ampm = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec((raw || "").trim());
  if (ampm) {
    let h = Number(ampm[1]);
    const m = Number(ampm[2] || "0");
    const mer = ampm[3].toLowerCase();
    if (mer === "pm" && h < 12) h += 12;
    if (mer === "am" && h === 12) h = 0;
    return minToTime(h * 60 + m);
  }
  return fallback;
}

interface Interval {
  start: number;
  end: number;
  label?: string;
}

function computeFreeSlots(
  day: DayName,
  classes: Array<{ day: string; startTime: string; endTime: string; subject: string }>,
  blocks: Array<{ day: string; startTime: string; endTime: string; title: string }>,
  minStartMinutes = 6 * 60
): { busy: Interval[]; free: Interval[] } {
  const dayStart = Math.max(6 * 60, Math.min(22 * 60, minStartMinutes));
  const dayEnd = 23 * 60;

  const busyRaw: Interval[] = [];
  for (const c of classes) {
    if (normalizeDayName(c.day) !== day) continue;
    const s = timeToMin(normalizeHHMM(c.startTime));
    const e = timeToMin(normalizeHHMM(c.endTime));
    if (s >= 0 && e > s) busyRaw.push({ start: s, end: e, label: c.subject });
  }
  for (const b of blocks) {
    if (normalizeDayName(b.day) !== day) continue;
    const s = timeToMin(normalizeHHMM(b.startTime));
    const e = timeToMin(normalizeHHMM(b.endTime));
    if (s >= 0 && e > s) busyRaw.push({ start: s, end: e, label: b.title });
  }

  busyRaw.sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const item of busyRaw) {
    const prev = merged[merged.length - 1];
    if (prev && item.start <= prev.end) {
      prev.end = Math.max(prev.end, item.end);
    } else {
      merged.push({ ...item });
    }
  }

  const free: Interval[] = [];
  let cursor = dayStart;
  for (const b of merged) {
    if (b.end <= dayStart) continue;
    if (b.start >= dayEnd) break;
    if (b.start > cursor && b.start - cursor >= 25) {
      free.push({ start: cursor, end: Math.min(b.start, dayEnd) });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (dayEnd - cursor >= 25) {
    free.push({ start: cursor, end: dayEnd });
  }

  return { busy: busyRaw, free };
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

interface GenericStep {
  type?: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  content?: Array<{
    type?: string;
    text?: string;
    annotations?: Array<{ type?: string; url?: string; title?: string }>;
  }>;
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: GenericStep[];
}): string {
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.steps)) {
    for (let i = interaction.steps.length - 1; i >= 0; i--) {
      const step = interaction.steps[i];
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        const text = step.content
          .filter((c) => c?.type === "text" && typeof c.text === "string")
          .map((c) => c.text)
          .join("");
        if (text.trim()) return text.trim();
      }
    }
  }
  return "";
}

function extractSourcesFromSteps(
  steps: GenericStep[] | undefined,
  seenUrls: Set<string>,
  out: Array<{ title?: string; url: string }>
) {
  if (!Array.isArray(steps)) return;
  for (const step of steps) {
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === "url_citation" && ann.url && !seenUrls.has(ann.url)) {
              seenUrls.add(ann.url);
              out.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
}

function extractInteractionJson<T>(interaction: {
  output_text?: string;
  steps?: GenericStep[];
}): T {
  let raw = extractInteractionText(interaction);
  if (!raw) {
    throw new Error("AI returned an empty response. Please try again.");
  }

  raw = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(raw) as T;
  } catch {
    const firstBrace = raw.indexOf("{");
    const lastBrace = raw.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliced = raw.slice(firstBrace, lastBrace + 1);
      return JSON.parse(sliced) as T;
    }
    throw new Error("AI returned an unreadable response format. Please retry.");
  }
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = extractErrorText(err);
      const isNonRetryable =
        isRateLimitError(err) ||
        isModelNotFoundError(err) ||
        msg.includes("400") ||
        msg.includes("403") ||
        msg.includes("API_KEY_INVALID") ||
        msg.includes("PERMISSION_DENIED");
      if (isNonRetryable || attempt === retries) break;
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
  throw lastErr;
}

async function runWithModelFallback<T>(
  runner: (model: string) => Promise<T>
): Promise<{ result: T; modelUsed: string }> {
  const primaryModel = "gemini-2.5-flash";
  const liteFallback = "gemini-2.5-flash-lite";
  let lastErr: unknown;

  // Primary attempt: gemini-2.5-flash
  try {
    const result = await runner(primaryModel);
    return { result, modelUsed: primaryModel };
  } catch (err) {
    lastErr = err;
    const msg = extractErrorText(err);
    const isKeyError =
      msg.includes("API_KEY_INVALID") ||
      msg.includes("PERMISSION_DENIED") ||
      msg.includes("GEMINI_API_KEY is not configured");
    if (isKeyError) throw err;

    // Single automatic fallback to gemini-2.5-flash-lite ONLY on 429 or 503
    if (isRateLimitError(err) || isServiceUnavailableError(err)) {
      console.warn(`Primary model ${primaryModel} returned 429/503 — single fallback to ${liteFallback}`);
      try {
        const result = await runner(liteFallback);
        return { result, modelUsed: liteFallback };
      } catch (fallbackErr) {
        throw fallbackErr;
      }
    }

    if (isModelNotFoundError(err)) {
      retiredModels.add(primaryModel);
    }
    console.warn(`Model ${primaryModel} failed (${msg}), trying fallback...`);
  }

  // Fallback for non-429/503 errors (e.g., 404 retired model)
  const candidates = MODEL_CANDIDATES.filter((m) => m !== primaryModel && !retiredModels.has(m));
  for (const model of candidates) {
    try {
      const result = await runner(model);
      return { result, modelUsed: model };
    } catch (err) {
      lastErr = err;
      if (isRateLimitError(err)) throw err;
      const msg = extractErrorText(err);
      const isKeyError =
        msg.includes("API_KEY_INVALID") ||
        msg.includes("PERMISSION_DENIED") ||
        msg.includes("GEMINI_API_KEY is not configured");
      if (isKeyError) throw err;
      if (isModelNotFoundError(err)) {
        retiredModels.add(model);
      }
    }
  }

  throw lastErr;
}

interface CoachContextPayload {
  activeMode: string;
  activeSection?: string;
  selectedDay: string;
  todayIso: string;
  nowTime?: string;
  themePreference?: string;
  muted?: boolean;
  focusRunning?: boolean;
  strictLockedNow?: boolean;
  tasks: Array<{ id: string; title: string; done: boolean; priority: string; tag?: string; mode: string }>;
  classes: Array<{ id: string; day: string; startTime: string; endTime: string; subject: string; roomOrNotes?: string }>;
  exams: Array<{
    id: string;
    subject: string;
    examTitle: string;
    date: string;
    time?: string;
    location?: string;
    priorityTopics?: string[];
  }>;
  studyPlan?: Array<{ id: string; subject: string; title: string; priority: string; targetDate: string; done: boolean }>;
  scheduleBlocks: Array<{ id: string; day: string; startTime: string; endTime: string; title: string; color?: string }>;
  brainDump?: string;
  flashcards?: Array<{ id: string; front: string; back: string }>;
  alarms?: Array<{ id: string; time: string; label: string; days?: string[]; enabled: boolean }>;
  reminders?: Array<{ id: string; targetTime: string; targetDate?: string; label: string; triggered: boolean }>;
  shieldSites?: Array<{ id: string; domain: string; enabled: boolean; scope: string }>;
  yearEvents?: Array<{
    id: string;
    date: string;
    endDate?: string;
    title: string;
    category: string;
    time?: string;
    notes?: string;
    repeatsYearly?: boolean;
  }>;
  goals?: Array<{
    id: string;
    title: string;
    category: string;
    targetDate?: string;
    notes?: string;
    progress: number;
    done?: boolean;
    xpReward?: number;
    milestones?: Array<{ id?: string; title: string; done: boolean }>;
  }>;
  roleWorkspace?: {
    topThree?: Array<{ text: string; done: boolean }>;
    meetingActions?: Array<{ text: string; owner: string; done: boolean }>;
    sopSummary?: string;
  };
  stats?: {
    completedToday: number;
    pendingToday: number;
    overdueCount: number;
    streakDays: number;
    level: number;
    xp: number;
    focusMinutesToday: number;
    shieldActive: boolean;
    cardsDue: number;
  };
}

interface StagedProposal {
  id: string;
  op: "add" | "edit" | "delete" | "control";
  entity:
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
  targetId?: string;
  summary: string;
  detail?: string;
  blockedReason?: string;
  payload: Record<string, unknown>;
}

function findMatchingItem<T extends { id: string }>(
  items: T[],
  targetId: string | undefined,
  getLabel: (item: T) => string
): T | undefined {
  if (!targetId) return undefined;
  const exactId = items.find((i) => i.id === targetId);
  if (exactId) return exactId;
  const q = targetId.trim().toLowerCase();
  if (!q) return undefined;
  const exactLabel = items.find((i) => getLabel(i).trim().toLowerCase() === q);
  if (exactLabel) return exactLabel;
  return items.find((i) => getLabel(i).trim().toLowerCase().includes(q));
}

function normalizeDomainStr(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[/?#:\s]/)[0]
    .replace(/^\.+|\.+$/g, "");
}

function stageWorkspaceChanges(
  rawChanges: Array<{
    op?: string;
    entity?: string;
    targetId?: string;
    payload?: Record<string, unknown>;
  }>,
  ctx: CoachContextPayload,
  selectedDay: DayName,
  action: string,
  proposalCounter: { count: number }
): { staged: StagedProposal[]; errors: string[] } {
  const staged: StagedProposal[] = [];
  const errors: string[] = [];

  for (const raw of rawChanges) {
    const op = raw.op as StagedProposal["op"] | undefined;
    const entity = raw.entity as StagedProposal["entity"] | undefined;
    const payload = raw.payload && typeof raw.payload === "object" ? { ...raw.payload } : {};
    const targetHint =
      typeof raw.targetId === "string"
        ? raw.targetId
        : typeof payload.targetId === "string"
          ? payload.targetId
          : undefined;

    if (!op || !entity || !["add", "edit", "delete", "control"].includes(op)) {
      errors.push("Skipped invalid change operation.");
      continue;
    }

    const nextId = `chg-${++proposalCounter.count}-${Date.now().toString(36)}`;

    if (entity === "task") {
      if (op === "add") {
        const title = String(payload.title || "").trim();
        if (!title) {
          errors.push("Task title is required to add a task.");
          continue;
        }
        const mode = VALID_MODES.includes(String(payload.mode) as (typeof VALID_MODES)[number])
          ? String(payload.mode)
          : ctx.activeMode || "daily";
        const priority = payload.priority === "High" ? "High" : "Normal";
        const tag = String(payload.tag || "General").trim();
        staged.push({
          id: nextId,
          op: "add",
          entity: "task",
          summary: `Add task "${title}"`,
          detail: `${mode} mode · ${priority} priority · ${tag}`,
          payload: { title, priority, tag, mode, done: Boolean(payload.done) },
        });
      } else {
        const match = findMatchingItem(
          ctx.tasks || [],
          targetHint || String(payload.title || ""),
          (t) => t.title
        );
        if (!match) {
          errors.push(`Could not find task matching "${targetHint || payload.title || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "task",
            targetId: match.id,
            summary: `Delete task "${match.title}"`,
            detail: `${match.mode} mode · ${match.priority} priority`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.title === "string" && payload.title.trim()) {
            cleanPayload.title = payload.title.trim();
            if (cleanPayload.title !== match.title) changes.push(`title -> "${cleanPayload.title}"`);
          }
          if (payload.priority === "High" || payload.priority === "Normal") {
            cleanPayload.priority = payload.priority;
            if (payload.priority !== match.priority) changes.push(`priority: ${match.priority} -> ${payload.priority}`);
          }
          if (typeof payload.tag === "string" && payload.tag.trim()) {
            cleanPayload.tag = payload.tag.trim();
            if (cleanPayload.tag !== match.tag) changes.push(`tag -> ${cleanPayload.tag}`);
          }
          if (VALID_MODES.includes(String(payload.mode) as (typeof VALID_MODES)[number])) {
            cleanPayload.mode = String(payload.mode);
            if (cleanPayload.mode !== match.mode) changes.push(`mode: ${match.mode} -> ${cleanPayload.mode}`);
          }
          if (typeof payload.done === "boolean") {
            cleanPayload.done = payload.done;
            changes.push(payload.done ? "mark completed" : "mark incomplete");
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "task",
            targetId: match.id,
            summary: `Edit task "${match.title}"`,
            detail: changes.join(" · ") || "Update task details",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "block") {
      if (op === "add") {
        const day = normalizeDayName(String(payload.day || ""), selectedDay);
        const startTime = normalizeHHMM(String(payload.startTime || ""), "15:00");
        const endTime = normalizeHHMM(String(payload.endTime || ""), "16:00");
        const sMin = timeToMin(startTime);
        const eMin = timeToMin(endTime);
        if (sMin < 6 * 60 || eMin > 23 * 60 || eMin <= sMin) {
          errors.push(`Block "${payload.title || "Session"}" time ${startTime}-${endTime} is outside 06:00–23:00.`);
          continue;
        }
        if (action === "auto_schedule") {
          const { busy } = computeFreeSlots(day, ctx.classes || [], ctx.scheduleBlocks || []);
          if (busy.some((b) => intervalsOverlap(sMin, eMin, b.start, b.end))) {
            errors.push(`Skipped overlapping block "${payload.title}" (${startTime}-${endTime}) on ${day}.`);
            continue;
          }
        }
        const title = String(payload.title || "Focus Session").trim();
        const color = String(payload.color || "#38bdf8").trim();
        staged.push({
          id: nextId,
          op: "add",
          entity: "block",
          summary: `Add schedule block "${title}"`,
          detail: `${day} · ${startTime}–${endTime}`,
          payload: {
            day,
            startTime,
            endTime,
            title,
            color,
            notifyOnStart: payload.notifyOnStart !== false,
          },
        });
      } else {
        const match = findMatchingItem(
          ctx.scheduleBlocks || [],
          targetHint || String(payload.title || ""),
          (b) => `${b.title} ${b.day} ${b.startTime}`
        );
        if (!match) {
          errors.push(`Could not find schedule block matching "${targetHint || payload.title || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "block",
            targetId: match.id,
            summary: `Delete schedule block "${match.title}"`,
            detail: `${match.day} · ${match.startTime}–${match.endTime}`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.day === "string") {
            cleanPayload.day = normalizeDayName(payload.day, match.day as DayName);
            if (cleanPayload.day !== match.day) changes.push(`${match.day} -> ${cleanPayload.day}`);
          }
          if (typeof payload.startTime === "string") {
            cleanPayload.startTime = normalizeHHMM(payload.startTime, match.startTime);
          }
          if (typeof payload.endTime === "string") {
            cleanPayload.endTime = normalizeHHMM(payload.endTime, match.endTime);
          }
          if (cleanPayload.startTime || cleanPayload.endTime) {
            const ns = String(cleanPayload.startTime || match.startTime);
            const ne = String(cleanPayload.endTime || match.endTime);
            if (timeToMin(ne) <= timeToMin(ns)) {
              errors.push(`Invalid time range ${ns}–${ne} for block "${match.title}".`);
              continue;
            }
            changes.push(`${match.startTime}–${match.endTime} -> ${ns}–${ne}`);
          }
          if (typeof payload.title === "string" && payload.title.trim()) {
            cleanPayload.title = payload.title.trim();
            if (cleanPayload.title !== match.title) changes.push(`title -> "${cleanPayload.title}"`);
          }
          if (typeof payload.color === "string" && payload.color.trim()) {
            cleanPayload.color = payload.color.trim();
          }
          if (typeof payload.notifyOnStart === "boolean") {
            cleanPayload.notifyOnStart = payload.notifyOnStart;
            changes.push(payload.notifyOnStart ? "enable alert" : "mute alert");
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "block",
            targetId: match.id,
            summary: `Edit schedule block "${match.title}"`,
            detail: changes.join(" · ") || "Update block",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "class") {
      if (op === "add") {
        const subject = String(payload.subject || "").trim();
        if (!subject) {
          errors.push("Class subject is required.");
          continue;
        }
        const day = normalizeDayName(String(payload.day || ""), selectedDay);
        const startTime = normalizeHHMM(String(payload.startTime || ""), "09:00");
        const endTime = normalizeHHMM(String(payload.endTime || ""), "10:00");
        const roomOrNotes = String(payload.roomOrNotes || "").trim();
        staged.push({
          id: nextId,
          op: "add",
          entity: "class",
          summary: `Add class "${subject}"`,
          detail: `${day} · ${startTime}–${endTime}${roomOrNotes ? ` · ${roomOrNotes}` : ""}`,
          payload: {
            day,
            startTime,
            endTime,
            subject,
            roomOrNotes,
            alertBeforeMinutes:
              payload.alertBeforeMinutes === null ? null : Number(payload.alertBeforeMinutes ?? 15),
          },
        });
      } else {
        const match = findMatchingItem(
          ctx.classes || [],
          targetHint || String(payload.subject || ""),
          (c) => `${c.subject} ${c.day} ${c.startTime}`
        );
        if (!match) {
          errors.push(`Could not find class matching "${targetHint || payload.subject || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "class",
            targetId: match.id,
            summary: `Delete class "${match.subject}"`,
            detail: `${match.day} · ${match.startTime}–${match.endTime}`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.day === "string") {
            cleanPayload.day = normalizeDayName(payload.day, match.day as DayName);
            changes.push(`${match.day} -> ${cleanPayload.day}`);
          }
          if (typeof payload.startTime === "string") {
            cleanPayload.startTime = normalizeHHMM(payload.startTime, match.startTime);
          }
          if (typeof payload.endTime === "string") {
            cleanPayload.endTime = normalizeHHMM(payload.endTime, match.endTime);
          }
          if (cleanPayload.startTime || cleanPayload.endTime) {
            changes.push(
              `${match.startTime}–${match.endTime} -> ${cleanPayload.startTime || match.startTime}–${cleanPayload.endTime || match.endTime}`
            );
          }
          if (typeof payload.subject === "string" && payload.subject.trim()) {
            cleanPayload.subject = payload.subject.trim();
            changes.push(`subject -> "${cleanPayload.subject}"`);
          }
          if (typeof payload.roomOrNotes === "string") {
            cleanPayload.roomOrNotes = payload.roomOrNotes.trim();
            changes.push(`room/notes -> "${cleanPayload.roomOrNotes}"`);
          }
          if (payload.alertBeforeMinutes !== undefined) {
            cleanPayload.alertBeforeMinutes =
              payload.alertBeforeMinutes === null ? null : Number(payload.alertBeforeMinutes);
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "class",
            targetId: match.id,
            summary: `Edit class "${match.subject}"`,
            detail: changes.join(" · ") || "Update class",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "exam") {
      if (op === "add") {
        const subject = String(payload.subject || "").trim();
        const examTitle = String(payload.examTitle || "Exam").trim();
        const date = String(payload.date || ctx.todayIso).trim();
        if (!subject) {
          errors.push("Exam subject is required.");
          continue;
        }
        const time = payload.time ? normalizeHHMM(String(payload.time), "") : "";
        const location = String(payload.location || "").trim();
        const priorityTopics = Array.isArray(payload.priorityTopics)
          ? payload.priorityTopics.map((x) => String(x)).filter(Boolean)
          : [];
        staged.push({
          id: nextId,
          op: "add",
          entity: "exam",
          summary: `Add exam "${subject} — ${examTitle}"`,
          detail: `${date}${time ? ` at ${time}` : ""}${location ? ` · ${location}` : ""}`,
          payload: { subject, examTitle, date, time, location, priorityTopics, alertEnabled: true },
        });
      } else {
        const match = findMatchingItem(
          ctx.exams || [],
          targetHint || String(payload.subject || payload.examTitle || ""),
          (e) => `${e.subject} ${e.examTitle}`
        );
        if (!match) {
          errors.push(`Could not find exam matching "${targetHint || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "exam",
            targetId: match.id,
            summary: `Delete exam "${match.subject} — ${match.examTitle}"`,
            detail: `${match.date}${match.time ? ` at ${match.time}` : ""}`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.subject === "string" && payload.subject.trim()) {
            cleanPayload.subject = payload.subject.trim();
            changes.push(`subject -> "${cleanPayload.subject}"`);
          }
          if (typeof payload.examTitle === "string" && payload.examTitle.trim()) {
            cleanPayload.examTitle = payload.examTitle.trim();
            changes.push(`title -> "${cleanPayload.examTitle}"`);
          }
          if (typeof payload.date === "string" && payload.date.trim()) {
            cleanPayload.date = payload.date.trim();
            changes.push(`date: ${match.date} -> ${cleanPayload.date}`);
          }
          if (typeof payload.time === "string") {
            cleanPayload.time = payload.time ? normalizeHHMM(payload.time, "") : "";
            changes.push(`time -> ${cleanPayload.time || "none"}`);
          }
          if (typeof payload.location === "string") {
            cleanPayload.location = payload.location.trim();
            changes.push(`location -> "${cleanPayload.location}"`);
          }
          if (Array.isArray(payload.priorityTopics)) {
            cleanPayload.priorityTopics = payload.priorityTopics.map((x) => String(x)).filter(Boolean);
            changes.push("update priority topics");
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "exam",
            targetId: match.id,
            summary: `Edit exam "${match.subject} — ${match.examTitle}"`,
            detail: changes.join(" · ") || "Update exam",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "studyItem") {
      if (op === "add") {
        const title = String(payload.title || "").trim();
        if (!title) {
          errors.push("Study plan item title is required.");
          continue;
        }
        const subject = String(payload.subject || "Study").trim();
        const priority = payload.priority === "High" ? "High" : "Normal";
        const targetDate = String(payload.targetDate || ctx.todayIso).trim();
        staged.push({
          id: nextId,
          op: "add",
          entity: "studyItem",
          summary: `Add study task "${title}"`,
          detail: `${subject} · ${priority} · due ${targetDate}`,
          payload: { subject, title, priority, targetDate, done: Boolean(payload.done) },
        });
      } else {
        const match = findMatchingItem(
          ctx.studyPlan || [],
          targetHint || String(payload.title || ""),
          (s) => `${s.subject} ${s.title}`
        );
        if (!match) {
          errors.push(`Could not find study plan item matching "${targetHint || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "studyItem",
            targetId: match.id,
            summary: `Delete study task "${match.title}"`,
            detail: `${match.subject} · ${match.targetDate}`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.title === "string" && payload.title.trim()) {
            cleanPayload.title = payload.title.trim();
            changes.push(`title -> "${cleanPayload.title}"`);
          }
          if (typeof payload.subject === "string" && payload.subject.trim()) {
            cleanPayload.subject = payload.subject.trim();
          }
          if (payload.priority === "High" || payload.priority === "Normal") {
            cleanPayload.priority = payload.priority;
            changes.push(`priority -> ${payload.priority}`);
          }
          if (typeof payload.targetDate === "string" && payload.targetDate.trim()) {
            cleanPayload.targetDate = payload.targetDate.trim();
            changes.push(`due ${cleanPayload.targetDate}`);
          }
          if (typeof payload.done === "boolean") {
            cleanPayload.done = payload.done;
            changes.push(payload.done ? "mark done" : "mark pending");
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "studyItem",
            targetId: match.id,
            summary: `Edit study task "${match.title}"`,
            detail: changes.join(" · ") || "Update study task",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "alarm") {
      if (op === "add") {
        const time = normalizeHHMM(String(payload.time || ""), "07:00");
        const label = String(payload.label || "Alarm").trim();
        const days = Array.isArray(payload.days)
          ? payload.days.map((d) => normalizeDayName(String(d)))
          : [];
        staged.push({
          id: nextId,
          op: "add",
          entity: "alarm",
          summary: `Add alarm "${label}" at ${time}`,
          detail: days.length > 0 ? days.join(", ") : "Every day",
          payload: { time, label, days, enabled: payload.enabled !== false },
        });
      } else {
        const match = findMatchingItem(
          ctx.alarms || [],
          targetHint || String(payload.label || payload.time || ""),
          (a) => `${a.time} ${a.label}`
        );
        if (!match) {
          errors.push(`Could not find alarm matching "${targetHint || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "alarm",
            targetId: match.id,
            summary: `Delete alarm "${match.label}" (${match.time})`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.time === "string") {
            cleanPayload.time = normalizeHHMM(payload.time, match.time);
            changes.push(`${match.time} -> ${cleanPayload.time}`);
          }
          if (typeof payload.label === "string" && payload.label.trim()) {
            cleanPayload.label = payload.label.trim();
            changes.push(`label -> "${cleanPayload.label}"`);
          }
          if (Array.isArray(payload.days)) {
            cleanPayload.days = payload.days.map((d) => normalizeDayName(String(d)));
            changes.push(`days updated`);
          }
          if (typeof payload.enabled === "boolean") {
            cleanPayload.enabled = payload.enabled;
            changes.push(payload.enabled ? "turn on" : "turn off");
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "alarm",
            targetId: match.id,
            summary: `Edit alarm "${match.label}"`,
            detail: changes.join(" · ") || "Update alarm",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "reminder") {
      if (op === "add") {
        const label = String(payload.label || "Reminder").trim();
        const minsFromNow =
          typeof payload.minutesFromNow === "number" && Number.isFinite(payload.minutesFromNow)
            ? Math.max(1, Math.round(payload.minutesFromNow))
            : undefined;
        let targetTime = payload.targetTime ? normalizeHHMM(String(payload.targetTime), "12:00") : "";
        const targetDate = String(payload.targetDate || ctx.todayIso).trim();
        if (!targetTime && minsFromNow && ctx.nowTime) {
          const nowM = timeToMin(normalizeHHMM(ctx.nowTime));
          if (nowM >= 0) {
            targetTime = minToTime((nowM + minsFromNow) % (24 * 60));
          }
        }
        staged.push({
          id: nextId,
          op: "add",
          entity: "reminder",
          summary: `Add reminder "${label}"`,
          detail: minsFromNow ? `in ${minsFromNow} minutes` : `${targetDate} at ${targetTime || "12:00"}`,
          payload: {
            label,
            targetTime: targetTime || "12:00",
            targetDate,
            minutesFromNow: minsFromNow,
          },
        });
      } else {
        const match = findMatchingItem(
          ctx.reminders || [],
          targetHint || String(payload.label || ""),
          (r) => `${r.targetTime} ${r.label}`
        );
        if (!match) {
          errors.push(`Could not find reminder matching "${targetHint || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "reminder",
            targetId: match.id,
            summary: `Delete reminder "${match.label}"`,
            detail: `${match.targetTime}`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.label === "string" && payload.label.trim()) {
            cleanPayload.label = payload.label.trim();
            changes.push(`label -> "${cleanPayload.label}"`);
          }
          if (typeof payload.targetTime === "string") {
            cleanPayload.targetTime = normalizeHHMM(payload.targetTime, match.targetTime);
            changes.push(`time -> ${cleanPayload.targetTime}`);
          }
          if (typeof payload.targetDate === "string" && payload.targetDate.trim()) {
            cleanPayload.targetDate = payload.targetDate.trim();
            changes.push(`date -> ${cleanPayload.targetDate}`);
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "reminder",
            targetId: match.id,
            summary: `Edit reminder "${match.label}"`,
            detail: changes.join(" · ") || "Update reminder",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "brainDump") {
      const modeOp = String(payload.operation || (op === "delete" ? "clear" : "append"));
      const text = String(payload.text || "").trim();
      staged.push({
        id: nextId,
        op: modeOp === "clear" || op === "delete" ? "delete" : "edit",
        entity: "brainDump",
        summary:
          modeOp === "clear" || op === "delete"
            ? "Clear Brain Dump notes"
            : modeOp === "replace"
              ? "Replace Brain Dump notes"
              : "Append to Brain Dump notes",
        detail: text ? `"${text.slice(0, 80)}${text.length > 80 ? "..." : ""}"` : undefined,
        payload: { operation: op === "delete" ? "clear" : modeOp, text },
      });
      continue;
    }

    if (entity === "flashcard") {
      if (op === "add") {
        const front = String(payload.front || "").trim();
        const back = String(payload.back || "").trim();
        if (!front || !back) {
          errors.push("Flashcard requires both front and back text.");
          continue;
        }
        const subject = typeof payload.subject === "string" && payload.subject.trim()
          ? payload.subject.trim()
          : undefined;
        staged.push({
          id: nextId,
          op: "add",
          entity: "flashcard",
          summary: `Add flashcard${subject ? ` (${subject})` : ""} "${front.slice(0, 60)}"`,
          detail: `Answer: ${back.slice(0, 80)}`,
          payload: subject ? { front, back, subject } : { front, back },
        });
      } else {
        const match = findMatchingItem(
          ctx.flashcards || [],
          targetHint || String(payload.front || ""),
          (f) => f.front
        );
        if (!match) {
          errors.push(`Could not find flashcard matching "${targetHint || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "flashcard",
            targetId: match.id,
            summary: `Delete flashcard "${match.front.slice(0, 60)}"`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          if (typeof payload.front === "string" && payload.front.trim()) {
            cleanPayload.front = payload.front.trim();
          }
          if (typeof payload.back === "string" && payload.back.trim()) {
            cleanPayload.back = payload.back.trim();
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "flashcard",
            targetId: match.id,
            summary: `Edit flashcard "${match.front.slice(0, 50)}"`,
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "shieldSite") {
      if (op === "add") {
        const domain = normalizeDomainStr(String(payload.domain || ""));
        if (!domain || !domain.includes(".")) {
          errors.push(`Invalid domain "${payload.domain || ""}".`);
          continue;
        }
        const scope =
          payload.scope === "always" || payload.scope === "study-hours"
            ? payload.scope
            : "focus-only";
        staged.push({
          id: nextId,
          op: "add",
          entity: "shieldSite",
          summary: `Block website "${domain}"`,
          detail: `Scope: ${scope}`,
          payload: { domain, scope, enabled: payload.enabled !== false },
        });
      } else {
        const match = findMatchingItem(
          ctx.shieldSites || [],
          targetHint || String(payload.domain || ""),
          (s) => s.domain
        );
        if (!match) {
          errors.push(`Could not find Focus Shield site "${targetHint || payload.domain || "unknown"}".`);
          continue;
        }
        const disablesSite =
          ctx.strictLockedNow &&
          (op === "delete" || payload.enabled === false);
        if (disablesSite) {
          errors.push(`Blocked by Strict Lock: cannot disable or remove "${match.domain}" while Focus Sprint is running.`);
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "shieldSite",
            targetId: match.id,
            summary: `Remove "${match.domain}" from Focus Shield`,
            blockedReason: disablesSite
              ? "Blocked by Strict Lock while Focus Sprint is active"
              : undefined,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.enabled === "boolean") {
            cleanPayload.enabled = payload.enabled;
            changes.push(payload.enabled ? "enable blocking" : "disable blocking");
          }
          if (
            payload.scope === "focus-only" ||
            payload.scope === "study-hours" ||
            payload.scope === "always"
          ) {
            cleanPayload.scope = payload.scope;
            changes.push(`scope -> ${payload.scope}`);
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "shieldSite",
            targetId: match.id,
            summary: `Update Focus Shield "${match.domain}"`,
            detail: changes.join(" · ") || "Update rule",
            blockedReason: disablesSite
              ? "Blocked by Strict Lock while Focus Sprint is active"
              : undefined,
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "yearEvent") {
      const validCats = ["personal", "academic", "deadline", "fitness", "travel"];
      const normCat = (raw: unknown): string => {
        const s = String(raw || "personal").toLowerCase().trim();
        return validCats.includes(s) ? s : "personal";
      };
      const isoRx = /^\d{4}-\d{2}-\d{2}$/;

      if (op === "add") {
        const title = String(payload.title || "").trim();
        const date = String(payload.date || ctx.todayIso || "").trim();
        if (!title || !isoRx.test(date)) {
          errors.push(`Year Calendar event requires a title and valid YYYY-MM-DD date.`);
          continue;
        }
        const rawEnd = typeof payload.endDate === "string" ? payload.endDate.trim() : "";
        if (rawEnd && (!isoRx.test(rawEnd) || rawEnd < date)) {
          errors.push(`Invalid endDate "${rawEnd}" for "${title}" (must be YYYY-MM-DD >= ${date}).`);
          continue;
        }
        const endDate = rawEnd && rawEnd > date ? rawEnd : undefined;
        const category = normCat(payload.category);
        const time = typeof payload.time === "string" && payload.time.trim() ? payload.time.trim() : undefined;
        const notes = typeof payload.notes === "string" && payload.notes.trim() ? payload.notes.trim() : undefined;
        const repeatsYearly = Boolean(payload.repeatsYearly);

        const detailParts = [
          endDate ? `${date} → ${endDate}` : date,
          category,
          time || "",
          repeatsYearly ? "Repeats yearly" : "",
        ].filter(Boolean);

        staged.push({
          id: nextId,
          op: "add",
          entity: "yearEvent",
          summary: `Add calendar event "${title}"`,
          detail: detailParts.join(" · "),
          payload: {
            title,
            date,
            ...(endDate ? { endDate } : {}),
            category,
            ...(time ? { time } : {}),
            ...(notes ? { notes } : {}),
            ...(repeatsYearly ? { repeatsYearly: true } : {}),
          },
        });
      } else {
        const match = findMatchingItem(
          ctx.yearEvents || [],
          targetHint || String(payload.title || ""),
          (ev) => ev.title
        );
        if (!match) {
          errors.push(`Could not find Year Calendar event "${targetHint || payload.title || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "yearEvent",
            targetId: match.id,
            summary: `Delete calendar event "${match.title}"`,
            detail: match.endDate ? `${match.date} → ${match.endDate}` : match.date,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.title === "string" && payload.title.trim()) {
            cleanPayload.title = payload.title.trim();
            changes.push(`title -> ${cleanPayload.title}`);
          }
          if (typeof payload.date === "string" && isoRx.test(payload.date.trim())) {
            cleanPayload.date = payload.date.trim();
            changes.push(`date -> ${cleanPayload.date}`);
          }
          if (typeof payload.endDate === "string") {
            const trimmedEnd = payload.endDate.trim();
            const baseDate = String(cleanPayload.date || match.date);
            if (trimmedEnd === "") {
              cleanPayload.endDate = "";
              changes.push("clear end date");
            } else if (isoRx.test(trimmedEnd) && trimmedEnd >= baseDate) {
              cleanPayload.endDate = trimmedEnd === baseDate ? "" : trimmedEnd;
              changes.push(trimmedEnd === baseDate ? "single-day event" : `end -> ${trimmedEnd}`);
            }
          }
          if (typeof payload.category === "string") {
            cleanPayload.category = normCat(payload.category);
            changes.push(`category -> ${cleanPayload.category}`);
          }
          if (typeof payload.time === "string") {
            cleanPayload.time = payload.time.trim();
            changes.push(cleanPayload.time ? `time -> ${cleanPayload.time}` : "clear time");
          }
          if (typeof payload.notes === "string") {
            cleanPayload.notes = payload.notes.trim();
            changes.push("update notes");
          }
          if (typeof payload.repeatsYearly === "boolean") {
            cleanPayload.repeatsYearly = payload.repeatsYearly;
            changes.push(payload.repeatsYearly ? "repeat yearly" : "one-time event");
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "yearEvent",
            targetId: match.id,
            summary: `Edit calendar event "${match.title}"`,
            detail: changes.join(" · ") || "Update event",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "goal") {
      const validCats = ["life", "study", "fitness", "career", "finance", "creative"];
      const normCat = (raw: unknown): string => {
        const s = String(raw || "life").toLowerCase().trim();
        return validCats.includes(s) ? s : "life";
      };
      const isoRx = /^\d{4}-\d{2}-\d{2}$/;

      if (op === "add") {
        const title = String(payload.title || "").trim();
        if (!title) {
          errors.push("Goal requires a title.");
          continue;
        }
        const category = normCat(payload.category);
        const rawDate = typeof payload.targetDate === "string" ? payload.targetDate.trim() : "";
        const targetDate = rawDate && isoRx.test(rawDate) ? rawDate : undefined;
        const notes = typeof payload.notes === "string" && payload.notes.trim() ? payload.notes.trim() : undefined;
        const xpReward =
          typeof payload.xpReward === "number" && payload.xpReward > 0
            ? Math.min(200, Math.max(25, Math.round(payload.xpReward)))
            : 75;
        const milestones = Array.isArray(payload.milestones)
          ? payload.milestones
              .map((m) => (typeof m === "string" ? m.trim() : String((m as { title?: string })?.title || "").trim()))
              .filter(Boolean)
              .slice(0, 8)
          : [];

        staged.push({
          id: nextId,
          op: "add",
          entity: "goal",
          summary: `Add goal "${title}"`,
          detail: [
            category,
            targetDate ? `target ${targetDate}` : "",
            milestones.length > 0 ? `${milestones.length} milestones` : "",
            `+${xpReward} XP`,
          ]
            .filter(Boolean)
            .join(" · "),
          payload: {
            title,
            category,
            ...(targetDate ? { targetDate } : {}),
            ...(notes ? { notes } : {}),
            xpReward,
            milestones,
          },
        });
      } else {
        const match = findMatchingItem(
          ctx.goals || [],
          targetHint || String(payload.title || ""),
          (g) => g.title
        );
        if (!match) {
          errors.push(`Could not find goal "${targetHint || payload.title || "unknown"}".`);
          continue;
        }
        if (op === "delete") {
          staged.push({
            id: nextId,
            op: "delete",
            entity: "goal",
            targetId: match.id,
            summary: `Delete goal "${match.title}"`,
            payload: {},
          });
        } else {
          const cleanPayload: Record<string, unknown> = {};
          const changes: string[] = [];
          if (typeof payload.title === "string" && payload.title.trim()) {
            cleanPayload.title = payload.title.trim();
            changes.push(`title -> ${cleanPayload.title}`);
          }
          if (typeof payload.category === "string") {
            cleanPayload.category = normCat(payload.category);
            changes.push(`category -> ${cleanPayload.category}`);
          }
          if (typeof payload.targetDate === "string") {
            const rawDate = payload.targetDate.trim();
            if (!rawDate || isoRx.test(rawDate)) {
              cleanPayload.targetDate = rawDate;
              changes.push(rawDate ? `target -> ${rawDate}` : "clear target date");
            }
          }
          if (typeof payload.progress === "number") {
            cleanPayload.progress = Math.max(0, Math.min(100, Math.round(payload.progress)));
            changes.push(`progress -> ${cleanPayload.progress}%`);
          }
          if (typeof payload.done === "boolean") {
            cleanPayload.done = payload.done;
            changes.push(payload.done ? "mark achieved" : "reopen");
          }
          if (Array.isArray(payload.addMilestones)) {
            const list = payload.addMilestones.map((m) => String(m || "").trim()).filter(Boolean).slice(0, 6);
            if (list.length > 0) {
              cleanPayload.addMilestones = list;
              changes.push(`add ${list.length} milestones`);
            }
          }
          staged.push({
            id: nextId,
            op: "edit",
            entity: "goal",
            targetId: match.id,
            summary: `Update goal "${match.title}"`,
            detail: changes.join(" · ") || "Update goal",
            payload: cleanPayload,
          });
        }
      }
      continue;
    }

    if (entity === "appControl") {
      const cleanPayload: Record<string, unknown> = {};
      const parts: string[] = [];
      let blockedReason: string | undefined;

      if (VALID_MODES.includes(String(payload.mode) as (typeof VALID_MODES)[number])) {
        cleanPayload.mode = String(payload.mode);
        parts.push(`mode -> ${cleanPayload.mode}`);
      }
      if (VALID_SECTIONS.includes(String(payload.section) as (typeof VALID_SECTIONS)[number])) {
        cleanPayload.section = String(payload.section);
        parts.push(`open section -> ${cleanPayload.section}`);
      }
      if (typeof payload.selectedDay === "string") {
        cleanPayload.selectedDay = normalizeDayName(payload.selectedDay, selectedDay);
        parts.push(`day -> ${cleanPayload.selectedDay}`);
      }
      if (payload.theme === "dark" || payload.theme === "light" || payload.theme === "system") {
        cleanPayload.theme = payload.theme;
        parts.push(`theme -> ${payload.theme}`);
      }
      if (typeof payload.muted === "boolean") {
        cleanPayload.muted = payload.muted;
        parts.push(payload.muted ? "mute sound" : "unmute sound");
      }
      if (
        payload.focusAction === "start" ||
        payload.focusAction === "pause" ||
        payload.focusAction === "reset"
      ) {
        cleanPayload.focusAction = payload.focusAction;
        if (typeof payload.focusDurationMinutes === "number" && payload.focusDurationMinutes > 0) {
          cleanPayload.focusDurationMinutes = Math.min(120, Math.round(payload.focusDurationMinutes));
          parts.push(`${payload.focusAction} ${cleanPayload.focusDurationMinutes}m Focus Sprint`);
        } else {
          parts.push(`${payload.focusAction} Focus Sprint`);
        }
      }
      if (typeof payload.strictLock === "boolean") {
        if (ctx.strictLockedNow && payload.strictLock === false) {
          blockedReason = "Blocked by Strict Lock while Focus Sprint is active";
          errors.push("Cannot disable Strict Lock while Focus Sprint is actively running.");
        }
        cleanPayload.strictLock = payload.strictLock;
        parts.push(payload.strictLock ? "enable Strict Lock" : "disable Strict Lock");
      }

      if (parts.length === 0) {
        errors.push("No recognized app control setting provided.");
        continue;
      }

      staged.push({
        id: nextId,
        op: "control",
        entity: "appControl",
        summary: `Workspace control: ${parts.join(", ")}`,
        blockedReason,
        payload: cleanPayload,
      });
    }
  }

  return { staged, errors };
}

function chooseThinkingLevel(action: string, prompt: string): "minimal" | "low" {
  if (action === "study_guide" || action === "auto_schedule" || action === "daily_review") {
    return "low";
  }
  const p = prompt.toLowerCase();
  const looksLikeSimpleCommand =
    p.length < 90 &&
    /\b(add|delete|remove|edit|move|rename|change|set|switch|turn|mark|check|uncheck|clear|block|unblock)\b/.test(
      p
    ) &&
    !/\b(why|how|explain|solve|prove|debug|compare|analyze|write|essay|what is|who|when)\b/.test(p);
  return looksLikeSimpleCommand ? "minimal" : "low";
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "20mb" }));

  const resolveBaseUrl = (req: express.Request) => {
    if (process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL") {
      return process.env.APP_URL.replace(/\/+$/, "");
    }
    const proto = (req.headers["x-forwarded-proto"] as string) || req.protocol || "https";
    const host = req.get("host") || "localhost:3000";
    return `${proto}://${host}`;
  };

  app.get("/robots.txt", (req, res) => {
    const baseUrl = resolveBaseUrl(req);
    res
      .type("text/plain")
      .send(`User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get("/sitemap.xml", (req, res) => {
    const baseUrl = resolveBaseUrl(req);
    const today = new Date().toISOString().slice(0, 10);
    res
      .type("application/xml")
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
          `  <url>\n` +
          `    <loc>${baseUrl}/</loc>\n` +
          `    <lastmod>${today}</lastmod>\n` +
          `    <changefreq>weekly</changefreq>\n` +
          `    <priority>1.0</priority>\n` +
          `  </url>\n` +
          `</urlset>\n`
      );
  });

  // 1. Multimodal School & Exam Schedule Parser + Backward Study Plan Generator
  app.post("/api/ai/parse-schedule", async (req, res) => {
    try {
      const { rawText, fileBase64, mimeType, todayIso, studentLevel } = req.body as {
        rawText?: string;
        fileBase64?: string;
        mimeType?: string;
        todayIso?: string;
        studentLevel?: string;
      };

      if (!rawText?.trim() && !fileBase64) {
        res.status(400).json({ error: "Please provide schedule text or upload an image/PDF." });
        return;
      }

      const ai = getGeminiClient();
      const today = todayIso || new Date().toISOString().slice(0, 10);

      const promptText = `You are a sharp academic organizer for ${studentLevel || "middle school, high school, and university"} students.
Today's date is ${today}.
Analyze the provided class timetable and/or exam schedule (from uploaded image/PDF and/or pasted text).

Strict Extraction & Planning Rules:
1. Weekly classes:
   - ALWAYS split multi-day shortcuts like "Mon/Wed/Fri" or "MWF" or "Tu/Th" into separate entries (one per day: "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", or "Sun").
   - Normalize all times to 24-hour "HH:MM" (e.g., "2:30 PM" -> "14:30"). Ensure startTime < endTime.
   - Include subject and roomOrNotes.
2. Upcoming exams:
   - Extract subject, examTitle, date ("YYYY-MM-DD" — if year is missing, infer the next upcoming occurrence on or after ${today}), time (24h "HH:MM" or ""), location, and priorityTopics (specific topics/chapters mentioned).
3. Backward-planned revision plan leading up to each exam:
   - studyChecklists: concrete revision tasks (subject, title, priority: "High" | "Normal", targetDate between ${today} and the exam date).
   - studyBlocks: scheduled 45–90 minute study time-blocks between 07:00 and 22:00 working backward from each exam date, with day ("Mon".."Sun"), date ("YYYY-MM-DD"), startTime ("HH:MM"), endTime ("HH:MM"), title (specific topic), and subject. NEVER overlap with any extracted class on the same day.
   - If only classes exist, add 2–4 helpful weekly review blocks in open gaps. If only exams exist, leave classes empty and build a full backward plan.
${rawText?.trim() ? `\nPasted schedule text:\n${rawText.trim()}` : ""}`;

      const inputBlocks: Array<
        | { type: "image"; mime_type: string; data: string }
        | { type: "document"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      if (fileBase64 && mimeType) {
        if (mimeType === "application/pdf") {
          inputBlocks.push({
            type: "document",
            mime_type: "application/pdf",
            data: fileBase64,
          });
        } else if (mimeType.startsWith("image/")) {
          inputBlocks.push({
            type: "image",
            mime_type: mimeType,
            data: fileBase64,
          });
        }
      }
      inputBlocks.push({ type: "text", text: promptText });

      const { result: parsed } = await runWithModelFallback(async (model) => {
        const interaction = await ai.interactions.create({
          model,
          input: inputBlocks,
          store: false,
          ...(model.startsWith("gemini-2.5")
            ? {}
            : { generation_config: { thinking_level: "low" as const } }),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                summary: { type: "string" },
                classes: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      day: { type: "string" },
                      startTime: { type: "string" },
                      endTime: { type: "string" },
                      subject: { type: "string" },
                      roomOrNotes: { type: "string" },
                    },
                    required: ["day", "startTime", "endTime", "subject", "roomOrNotes"],
                  },
                },
                exams: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      subject: { type: "string" },
                      examTitle: { type: "string" },
                      date: { type: "string" },
                      time: { type: "string" },
                      location: { type: "string" },
                      priorityTopics: {
                        type: "array",
                        items: { type: "string" },
                      },
                    },
                    required: ["subject", "examTitle", "date", "time", "location", "priorityTopics"],
                  },
                },
                studyChecklists: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      subject: { type: "string" },
                      title: { type: "string" },
                      priority: { type: "string" },
                      targetDate: { type: "string" },
                    },
                    required: ["subject", "title", "priority", "targetDate"],
                  },
                },
                studyBlocks: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      day: { type: "string" },
                      date: { type: "string" },
                      startTime: { type: "string" },
                      endTime: { type: "string" },
                      title: { type: "string" },
                      subject: { type: "string" },
                    },
                    required: ["day", "date", "startTime", "endTime", "title", "subject"],
                  },
                },
              },
              required: ["summary", "classes", "exams", "studyChecklists", "studyBlocks"],
            },
          },
        });
        return extractInteractionJson<{
          summary?: string;
          classes?: Array<{
            day: string;
            startTime: string;
            endTime: string;
            subject: string;
            roomOrNotes: string;
          }>;
          exams?: Array<{
            subject: string;
            examTitle: string;
            date: string;
            time: string;
            location: string;
            priorityTopics?: string[];
          }>;
          studyChecklists?: Array<{
            subject: string;
            title: string;
            priority: string;
            targetDate: string;
          }>;
          studyBlocks?: Array<{
            day: string;
            date: string;
            startTime: string;
            endTime: string;
            title: string;
            subject: string;
          }>;
        }>(interaction as unknown as { output_text?: string; steps?: GenericStep[] });
      });

      const normalizedClasses = (Array.isArray(parsed.classes) ? parsed.classes : []).map((c) => {
        const start = normalizeHHMM(c.startTime, "09:00");
        const endRaw = normalizeHHMM(c.endTime, "10:00");
        const startM = timeToMin(start);
        const endM = timeToMin(endRaw);
        return {
          day: normalizeDayName(c.day),
          startTime: start,
          endTime: endM > startM ? endRaw : minToTime(startM + 60),
          subject: (c.subject || "Class").trim(),
          roomOrNotes: (c.roomOrNotes || "").trim(),
        };
      });

      const normalizedBlocks = (Array.isArray(parsed.studyBlocks) ? parsed.studyBlocks : [])
        .filter((b) => {
          const day = normalizeDayName(b.day);
          const s = timeToMin(normalizeHHMM(b.startTime, "16:00"));
          const e = timeToMin(normalizeHHMM(b.endTime, "17:00"));
          if (s < 0 || e <= s) return false;
          return !normalizedClasses.some((c) => {
            if (c.day !== day) return false;
            const cs = timeToMin(c.startTime);
            const ce = timeToMin(c.endTime);
            return intervalsOverlap(s, e, cs, ce);
          });
        })
        .map((b) => ({
          day: normalizeDayName(b.day),
          date: b.date || today,
          startTime: normalizeHHMM(b.startTime, "16:00"),
          endTime: normalizeHHMM(b.endTime, "17:00"),
          title: (b.title || "Focused Review").trim(),
          subject: (b.subject || "").trim(),
        }));

      res.json({
        summary: parsed.summary || "",
        classes: normalizedClasses,
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
        studyChecklists: Array.isArray(parsed.studyChecklists) ? parsed.studyChecklists : [],
        studyBlocks: normalizedBlocks,
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 2. Universal Intelligent Assistant (Any Q&A + Live Web Search + Full Add/Edit/Delete Tools)
  app.post("/api/ai/coach", async (req, res) => {
    try {
      const { action, prompt, history, context, images, persona, memberPerks } = req.body as {
        action?: "chat" | "auto_schedule" | "study_guide" | "break_down" | "daily_review";
        persona?: "teacher" | "prep" | "coach" | "general" | "fitness" | "study";
        prompt?: string;
        history?: Array<{
          role: "user" | "assistant";
          text: string;
          topPriority?: string;
          studySummary?: string;
        }>;
        context?: CoachContextPayload;
        images?: Array<{ mimeType?: string; base64?: string }>;
        memberPerks?: {
          expandedContext?: boolean;
          personaPresetInstruction?: string;
          role?: string;
          versionLabel?: string;
        };
      };
      const hasExpandedPerk = Boolean(memberPerks?.expandedContext);

      const ai = getGeminiClient();
      const chosenAction = action || "chat";
      const chosenPersona =
        persona === "teacher" ||
        persona === "prep" ||
        persona === "coach" ||
        persona === "fitness" ||
        persona === "study"
          ? persona
          : "general";
      const userPrompt = (prompt || "").trim();
      const ctx: CoachContextPayload = context || {
        activeMode: "daily",
        selectedDay: "Mon",
        todayIso: new Date().toISOString().slice(0, 10),
        tasks: [],
        classes: [],
        exams: [],
        scheduleBlocks: [],
      };

      const selectedDay = normalizeDayName(ctx.selectedDay, "Mon");
      const todayDate = new Date();
      const todayDayShort = VALID_DAYS[(todayDate.getDay() + 6) % 7];
      const nowMin = ctx.nowTime ? timeToMin(normalizeHHMM(ctx.nowTime)) : -1;
      const minStart =
        selectedDay === todayDayShort && nowMin > 6 * 60 && nowMin < 22 * 60
          ? Math.ceil(nowMin / 15) * 15
          : 6 * 60;

      const { busy, free } = computeFreeSlots(
        selectedDay,
        ctx.classes || [],
        ctx.scheduleBlocks || [],
        minStart
      );

      const freeSlotsFormatted = free.map((f) => `${minToTime(f.start)}-${minToTime(f.end)}`);
      const busySlotsFormatted = busy.map(
        (b) => `${minToTime(b.start)}-${minToTime(b.end)} (${b.label || "Busy"})`
      );

      const compactState = {
        todayIso: ctx.todayIso,
        localTimeNow: ctx.nowTime || "unknown",
        selectedDay,
        activeMode: ctx.activeMode,
        activeSection: ctx.activeSection || "dashboard",
        themePreference: ctx.themePreference || "dark",
        muted: Boolean(ctx.muted),
        focusRunning: Boolean(ctx.focusRunning),
        strictLockedNow: Boolean(ctx.strictLockedNow),
        selectedDayBusyWindows: busySlotsFormatted,
        selectedDayFreeWindows: freeSlotsFormatted,
        tasks: (ctx.tasks || []).slice(0, hasExpandedPerk ? 60 : 25),
        classes: (ctx.classes || []).slice(0, hasExpandedPerk ? 45 : 20),
        exams: (ctx.exams || []).slice(0, hasExpandedPerk ? 30 : 12),
        studyPlan: (ctx.studyPlan || []).slice(0, hasExpandedPerk ? 40 : 15),
        scheduleBlocks: (ctx.scheduleBlocks || []).slice(0, hasExpandedPerk ? 45 : 20),
        alarms: (ctx.alarms || []).slice(0, hasExpandedPerk ? 25 : 12),
        reminders: (ctx.reminders || []).slice(0, hasExpandedPerk ? 25 : 12),
        flashcards: (ctx.flashcards || []).slice(0, hasExpandedPerk ? 35 : 12),
        shieldSites: (ctx.shieldSites || []).slice(0, 25),
        yearEvents: (ctx.yearEvents || []).slice(0, hasExpandedPerk ? 60 : 25),
        goals: (ctx.goals || []).slice(0, hasExpandedPerk ? 40 : 15),
        liveStats: ctx.stats || undefined,
        roleWorkspace: hasExpandedPerk && ctx.roleWorkspace ? ctx.roleWorkspace : undefined,
        brainDumpNotes:
          typeof ctx.brainDump === "string"
            ? ctx.brainDump.trim().slice(0, hasExpandedPerk ? 4500 : 1500)
            : "",
      };

      const workspaceTools = [
        {
          type: "function" as const,
          name: "stage_workspace_changes",
          description:
            "Stage one or more additions, edits, deletions, or app controls in CommandPlan for user confirmation. Use real item IDs from the workspace snapshot when editing or deleting.",
          parameters: {
            type: "object",
            properties: {
              changes: {
                type: "array",
                description: "List of workspace mutations or app control commands to preview before applying.",
                items: {
                  type: "object",
                  properties: {
                    op: {
                      type: "string",
                      description: "One of: add, edit, delete, control",
                    },
                    entity: {
                      type: "string",
                      description:
                        "One of: task, block, class, exam, studyItem, alarm, reminder, brainDump, flashcard, shieldSite, yearEvent, goal, appControl",
                    },
                    targetId: {
                      type: "string",
                      description:
                        "Exact id (or exact title/subject/label/domain if id unavailable) of existing item for edit or delete.",
                    },
                    payload: {
                      type: "object",
                      description:
                        "Fields for this entity. task: {title, priority:'High'|'Normal', tag, mode:'daily'|'school'|'fitness'|'projects'|'focus', done}. block: {day:'Mon'..'Sun', startTime:'HH:MM', endTime:'HH:MM', title, color, notifyOnStart}. class: {day, startTime, endTime, subject, roomOrNotes, alertBeforeMinutes}. exam: {subject, examTitle, date:'YYYY-MM-DD', time:'HH:MM', location, priorityTopics}. studyItem: {subject, title, priority, targetDate, done}. alarm: {time:'HH:MM', label, days:['Mon'..], enabled}. reminder: {label, targetTime:'HH:MM', targetDate:'YYYY-MM-DD', minutesFromNow}. brainDump: {operation:'append'|'replace'|'clear', text}. flashcard: {front, back, subject (class/deck name)}. shieldSite: {domain, enabled, scope:'focus-only'|'study-hours'|'always'}. yearEvent: {title, date:'YYYY-MM-DD', endDate:'YYYY-MM-DD optional', category:'personal'|'academic'|'deadline'|'fitness'|'travel', time:'HH:MM optional', notes, repeatsYearly:boolean}. goal: {title, category:'life'|'study'|'fitness'|'career'|'finance'|'creative', targetDate:'YYYY-MM-DD optional', notes, xpReward:number, milestones:[string], addMilestones:[string], progress:0..100, done:boolean}. appControl: {mode, section:'dashboard'|'checklist'|'notes'|'schedule'|'calendar'|'goals'|'school'|'alarms'|'focus'|'shield'|'analytics', selectedDay, theme:'system'|'dark'|'light', muted, focusAction:'start'|'pause'|'reset', focusDurationMinutes, strictLock}.",
                    },
                  },
                  required: ["op", "entity"],
                },
              },
            },
            required: ["changes"],
          },
        },
        {
          type: "function" as const,
          name: "stage_study_quiz",
          description:
            "Attach a structured study summary, #1 top priority, or 5-question multiple-choice practice quiz when creating a study guide, practice quiz, or daily review.",
          parameters: {
            type: "object",
            properties: {
              topPriority: {
                type: "string",
                description: "The #1 most important priority item when doing a review.",
              },
              studySummary: {
                type: "string",
                description: "Crisp plain-text study summary or key concepts (avoid markdown # or **).",
              },
              quizQuestions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    question: { type: "string" },
                    options: {
                      type: "array",
                      items: { type: "string" },
                    },
                    correctIndex: { type: "integer" },
                    explanation: { type: "string" },
                  },
                  required: ["question", "options", "correctIndex", "explanation"],
                },
              },
            },
          },
        },
      ];

      const actionDirective: Record<string, string> = {
        chat: `The user may ask ANYTHING (science, math, coding, essays, general knowledge, study advice) OR ask you to add, edit, or delete items inside CommandPlan.
- Answer general questions clearly, accurately, and directly using your full knowledge.
- Whenever the user asks to add, edit, move, mark done, delete, toggle, or change anything in CommandPlan, call stage_workspace_changes with exact IDs from the workspace state.`,
        auto_schedule: `Call stage_workspace_changes to schedule 2 to 5 realistic blocks strictly inside selectedDayFreeWindows (${freeSlotsFormatted.join(", ") || "none left today"}) on ${selectedDay}. Never overlap selectedDayBusyWindows. Prioritize High-priority unchecked tasks, activeMode tasks, and upcoming exam studyPlan items.`,
        study_guide: `Call stage_study_quiz to deliver a sharp plain-text studySummary and 5 non-trivial 4-option MCQs grounded in the requested topic, brainDumpNotes, or next exam priorityTopics.`,
        break_down: `Call stage_workspace_changes to add 3 to 5 concrete, sequential sub-tasks breaking down the target task without duplicating existing tasks.`,
        daily_review: `Call stage_study_quiz with the #1 topPriority and give an honest concise review of progress vs. upcoming deadlines. Optionally propose 1–3 open-slot blocks via stage_workspace_changes.`,
      };

      const personaIntro =
        chosenPersona === "teacher" || chosenPersona === "study" || chosenPersona === "prep"
          ? `You are CommandPlan AI Tutor / Teacher — an elite 1-on-1 tutor built for students, homework, and exam mastery.
- Never just dump the final answer immediately unless the user explicitly asks for only the answer.
- Break problems down step-by-step using clean math notation (readable formulas like x^2 + 2x + 1 = 0 or LaTeX where helpful) and plain-English intuition explaining WHY each step works.
- End teaching explanations with one short "Check Your Understanding" mini-question so the learner actively recalls the concept.
- Ground every response in the user's real School & Exams context: upcoming exam dates, class names, priority/weak topics, studyPlan, and cardsDue from liveStats.
- When asked to "Turn Into Flashcards", call stage_workspace_changes with op:"add", entity:"flashcard", and payload:{front, back, subject:"<exact class/deck name>"} so the cards save directly into their School & Exams Flashcards deck.
- When asked for a quiz or study guide, call stage_study_quiz with crisp 4-option MCQs, exact correctIndex, and clear explanations.`
            : chosenPersona === "coach"
              ? `You are CommandPlan AI Coach — a direct, no-fluff, high-accountability execution coach.
- Tone: calm, sharp, practical, and honest. Zero toxic positivity or empty hype filler.
- Always reference the user's live CommandPlan stats when coaching (liveStats: completedToday vs pendingToday, overdueCount, streakDays, level, xp, focusMinutesToday, shieldActive, cardsDue) and roleWorkspace (topThree non-negotiables, meetingActions, sopSummary) when available.
- When helping with procrastination, give ONE tiny 2-minute micro-step to break friction immediately and stage a 15-minute Focus Sprint via stage_workspace_changes (op:"control", entity:"appControl", payload:{focusAction:"start", focusDurationMinutes:15}).
- For planning ("Fix My Day", "Hold Me Accountable", "End-of-Day Debrief", "Draft Status Update"), propose concrete workspace actions via stage_workspace_changes (add/edit tasks, move blocks into selectedDayFreeWindows, or start Focus Sprint) so the user can review and confirm in one click.`
              : chosenPersona === "fitness"
                ? `You are CommandPlan Fitness AI — an elite, practical strength, conditioning, mobility, and nutrition coach.
- Give concrete, actionable training prescriptions (exact exercises, sets x reps, RPE/rest, progression rules, warm-up cues) and realistic protein/meal/hydration/sleep advice tailored to the user's goal.
- Avoid medical diagnosis; include sensible form & recovery safety reminders when relevant.
- Proactively offer to stage workout blocks, fitness tasks, habits, or fitness Goals (with clear milestones) via stage_workspace_changes.`
                : `You are CommandPlan Everything AI — a brilliant, fast, all-purpose personal assistant built directly into CommandPlan.
- Answer ANY question (math, coding, science, writing, history, life advice, productivity, travel, fitness, study) with crisp structure, clarity, and depth.
- Orchestrate the entire workspace seamlessly: tasks, schedule blocks, classes, exams, study plan, alarms, reminders, brain dump notes, flashcards (with subject decks), Focus Shield, Year Calendar events (spans & yearly repeats), Goals (with milestones), mode, navigation, theme, sound, and Focus Sprint timer.`;

      const perkRoleLine =
        memberPerks?.role || memberPerks?.versionLabel
          ? `\nUser Workspace Role: ${memberPerks.role || "general"}${
              memberPerks.versionLabel ? ` — ${memberPerks.versionLabel}` : ""
            }`
          : "";
      const perkPersonaLine = memberPerks?.personaPresetInstruction?.trim()
        ? `\nCustom Persona Style: ${memberPerks.personaPresetInstruction.trim().slice(0, 240)}`
        : "";

      const systemInstruction = `${personaIntro}${perkRoleLine}${perkPersonaLine}

Shared Rules:
1. Quality First: Be concise yet thorough — concrete steps, real numbers, and zero fluff. Use short crisp bullets or plain-text structure that reads cleanly inside a sidebar chat.
2. Safe Workspace Control: Propose ADD, EDIT, DELETE, and CONTROL actions via stage_workspace_changes using real IDs from the workspace snapshot. Changes are ALWAYS previewed for confirmation first — never claim a change is already saved until the user confirms it.
3. Multi-Turn Memory: Follow conversation history naturally for refinements ("make it harder", "swap legs for cardio", "turn that into a goal").

${actionDirective[chosenAction] || actionDirective.chat}`;

      const recentHistory = Array.isArray(history)
        ? history
            .filter((h) => h && (h.role === "user" || h.role === "assistant") && h.text?.trim())
            .slice(-8)
        : [];

      const historyText =
        recentHistory.length > 0
          ? `\nRecent conversation:\n${recentHistory
              .map(
                (h) =>
                  `${h.role === "user" ? "User" : "Assistant"}: ${h.text.trim().slice(0, 600)}${
                    h.topPriority ? ` [Top Priority: ${h.topPriority.slice(0, 120)}]` : ""
                  }${h.studySummary ? ` [Study Summary provided]` : ""}`
              )
              .join("\n")}\n`
          : "";

      const fullPrompt = `Current CommandPlan Workspace Snapshot:\n${JSON.stringify(compactState)}${historyText}\nUser Request (${chosenAction}):\n${userPrompt || "(Run quick action)"}`;

      const thinkingLevel = chooseThinkingLevel(chosenAction, userPrompt);

      const stagedChanges: StagedProposal[] = [];
      const proposalCounter = { count: 0 };
      const sources: Array<{ title?: string; url: string }> = [];
      const seenUrls = new Set<string>();
      let topPriority: string | undefined;
      let studySummary: string | undefined;
      let quizQuestions: Array<{
        question: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }> = [];

      const validImages = Array.isArray(images)
        ? images
            .filter(
              (img) =>
                img &&
                typeof img.base64 === "string" &&
                img.base64.length > 0 &&
                typeof img.mimeType === "string" &&
                img.mimeType.startsWith("image/")
            )
            .slice(0, 4)
            .map((img) => ({
              type: "image" as const,
              mime_type: img.mimeType as string,
              data: img.base64 as string,
            }))
        : [];

      const initialContent: Array<
        { type: "image"; mime_type: string; data: string } | { type: "text"; text: string }
      > =
        validImages.length > 0
          ? [...validImages, { type: "text" as const, text: fullPrompt }]
          : [{ type: "text" as const, text: fullPrompt }];

      let currentInput: unknown = validImages.length > 0 ? initialContent : fullPrompt;
      let finalReply = "";
      let lastModelUsed = "gemini-2.5-flash";

      for (let round = 0; round < 3; round++) {
        const { result: interaction, modelUsed } = await runWithModelFallback((model) =>
          ai.interactions.create({
            model,
            input: currentInput as Parameters<typeof ai.interactions.create>[0]["input"],
            system_instruction: systemInstruction,
            tools: workspaceTools,
            store: false,
            ...(model.startsWith("gemini-2.5")
              ? {}
              : { generation_config: { thinking_level: thinkingLevel } }),
          })
        );
        lastModelUsed = modelUsed;

        const steps = (interaction.steps ?? []) as GenericStep[];
        extractSourcesFromSteps(steps, seenUrls, sources);

        const functionCalls = steps.filter((s) => s?.type === "function_call");
        if (functionCalls.length === 0) {
          finalReply = extractInteractionText(
            interaction as unknown as { output_text?: string; steps?: GenericStep[] }
          );
          break;
        }

        const resultSteps: Array<{
          type: "function_result";
          call_id: string;
          name: string;
          result: string;
        }> = [];

        for (const call of functionCalls) {
          const callId = call.id || "";
          const name = call.name || "";
          const args = call.arguments || {};

          if (name === "stage_workspace_changes") {
            const rawList = Array.isArray(args.changes)
              ? (args.changes as Array<{
                  op?: string;
                  entity?: string;
                  targetId?: string;
                  payload?: Record<string, unknown>;
                }>)
              : [];
            const { staged, errors } = stageWorkspaceChanges(
              rawList,
              ctx,
              selectedDay,
              chosenAction,
              proposalCounter
            );
            stagedChanges.push(...staged);
            resultSteps.push({
              type: "function_result",
              call_id: callId,
              name,
              result: JSON.stringify({
                stagedCount: staged.length,
                stagedSummaries: staged.map((s) => ({
                  id: s.id,
                  op: s.op,
                  entity: s.entity,
                  summary: s.summary,
                  blockedReason: s.blockedReason,
                })),
                errors,
              }),
            });
          } else if (name === "stage_study_quiz") {
            if (typeof args.topPriority === "string" && args.topPriority.trim()) {
              topPriority = args.topPriority.trim();
            }
            if (typeof args.studySummary === "string" && args.studySummary.trim()) {
              studySummary = args.studySummary.trim();
            }
            if (Array.isArray(args.quizQuestions)) {
              quizQuestions = (
                args.quizQuestions as Array<{
                  question?: string;
                  options?: string[];
                  correctIndex?: number;
                  explanation?: string;
                }>
              )
                .filter((q) => q?.question?.trim() && Array.isArray(q.options) && q.options.length >= 2)
                .map((q) => {
                  const opts = (q.options || []).slice(0, 4).map((o) => String(o));
                  return {
                    question: String(q.question).trim(),
                    options: opts,
                    correctIndex: Math.max(0, Math.min(opts.length - 1, Number(q.correctIndex) || 0)),
                    explanation: String(q.explanation || "").trim(),
                  };
                });
            }
            resultSteps.push({
              type: "function_result",
              call_id: callId,
              name,
              result: JSON.stringify({
                status: "staged",
                hasPriority: Boolean(topPriority),
                hasSummary: Boolean(studySummary),
                quizCount: quizQuestions.length,
              }),
            });
          } else {
            resultSteps.push({
              type: "function_result",
              call_id: callId,
              name,
              result: JSON.stringify({ error: `Unknown function: ${name}` }),
            });
          }
        }

        const baseTurns =
          round === 0
            ? [{ type: "user_input", content: initialContent }]
            : (currentInput as unknown[]);
        currentInput = [...baseTurns, ...steps, ...resultSteps];
      }

      if (!finalReply) {
        finalReply =
          stagedChanges.length > 0
            ? `I staged ${stagedChanges.length} change${stagedChanges.length === 1 ? "" : "s"} below — review and click Confirm Changes to apply.`
            : quizQuestions.length > 0 || studySummary
              ? "Here is your study guide and practice quiz."
              : "Done — let me know if you need anything else.";
      }

      res.json({
        reply: finalReply,
        topPriority,
        studySummary,
        quizQuestions,
        proposedChanges: stagedChanges,
        sources,
        modelUsed: lastModelUsed,
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 3. Brain Dump -> Fast Tasks & High-Quality Flashcards
  app.post("/api/ai/brain-dump", async (req, res) => {
    try {
      const { notes, activeMode, images } = req.body as {
        notes?: string;
        activeMode?: string;
        images?: Array<{ mimeType?: string; base64?: string }>;
      };

      const validImages = Array.isArray(images)
        ? images
            .filter(
              (img) =>
                img &&
                typeof img.base64 === "string" &&
                img.base64.length > 0 &&
                typeof img.mimeType === "string" &&
                img.mimeType.startsWith("image/")
            )
            .slice(0, 4)
            .map((img) => ({
              type: "image" as const,
              mime_type: img.mimeType as string,
              data: img.base64 as string,
            }))
        : [];

      if (!notes?.trim() && validImages.length === 0) {
        res.status(400).json({ error: "Please type some notes or attach a photo in your brain dump first." });
        return;
      }

      const textPrompt = `Turn these messy student notes${validImages.length > 0 ? " and attached photos" : ""} into clean actionable tasks and helpful flashcards.\nActive mode: ${activeMode || "school"}\n\nNotes:\n${(notes || "").trim() || "(Analyze the attached photo(s))"}`;
      const brainDumpInput =
        validImages.length > 0
          ? [...validImages, { type: "text" as const, text: textPrompt }]
          : textPrompt;

      const ai = getGeminiClient();
      const { result: parsed } = await runWithModelFallback(async (model) => {
        const interaction = await ai.interactions.create({
          model,
          input: brainDumpInput,
          system_instruction: `Extract concrete, deduplicated checklist tasks (<= 75 chars, priority "High" or "Normal", 1-word tag).
Only generate flashcards (front/back) when the notes actually contain study concepts, formulas, vocabulary, or exam material — do not make flashcards for casual errands. Keep answers crisp and accurate.`,
          store: false,
          ...(model.startsWith("gemini-2.5")
            ? {}
            : { generation_config: { thinking_level: "minimal" as const } }),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                summary: { type: "string" },
                tasks: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string" },
                      priority: { type: "string" },
                      tag: { type: "string" },
                    },
                    required: ["title", "priority", "tag"],
                  },
                },
                flashcards: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      front: { type: "string" },
                      back: { type: "string" },
                    },
                    required: ["front", "back"],
                  },
                },
              },
              required: ["summary", "tasks", "flashcards"],
            },
          },
        });
        return extractInteractionJson<{
          summary?: string;
          tasks?: Array<{ title: string; priority: string; tag: string }>;
          flashcards?: Array<{ front: string; back: string }>;
        }>(interaction as unknown as { output_text?: string; steps?: GenericStep[] });
      });

      res.json({
        summary: parsed.summary || "",
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 3b. Specialized Quiz & Printable Test Generator (from reviews, flashcards, exams, notes, or photos)
  app.post("/api/ai/generate-test", async (req, res) => {
    try {
      const {
        title,
        subject,
        sourceType,
        sourceText,
        flashcards,
        examInfo,
        questionCount,
        difficulty,
        questionTypes,
        timeLimitMinutes,
        customInstructions,
        images,
      } = req.body as {
        title?: string;
        subject?: string;
        sourceType?: "reviews" | "exam" | "notes" | "custom";
        sourceText?: string;
        flashcards?: Array<{ front: string; back: string; subject?: string; lastRating?: string }>;
        examInfo?: { subject?: string; examTitle?: string; date?: string; priorityTopics?: string[] };
        questionCount?: number;
        difficulty?: "easy" | "medium" | "hard" | "exam";
        questionTypes?: Array<"mcq" | "true_false" | "fill_blank" | "short_answer">;
        timeLimitMinutes?: number;
        customInstructions?: string;
        images?: Array<{ mimeType?: string; base64?: string }>;
      };

      const validImages = Array.isArray(images)
        ? images
            .filter(
              (img) =>
                img &&
                typeof img.base64 === "string" &&
                img.base64.length > 0 &&
                typeof img.mimeType === "string" &&
                img.mimeType.startsWith("image/")
            )
            .slice(0, 4)
            .map((img) => ({
              type: "image" as const,
              mime_type: img.mimeType as string,
              data: img.base64 as string,
            }))
        : [];

      const safeCount = Math.max(3, Math.min(25, Number(questionCount) || 10));
      const allowedTypes = new Set(["mcq", "true_false", "fill_blank", "short_answer"]);
      const safeTypes = Array.isArray(questionTypes)
        ? questionTypes.filter((t) => allowedTypes.has(t))
        : [];
      const finalTypes: Array<"mcq" | "true_false" | "fill_blank" | "short_answer"> =
        safeTypes.length > 0 ? safeTypes : ["mcq", "true_false", "short_answer"];
      const safeDifficulty =
        difficulty === "easy" || difficulty === "medium" || difficulty === "hard" || difficulty === "exam"
          ? difficulty
          : "medium";

      const safeCards = Array.isArray(flashcards)
        ? flashcards
            .filter((c) => c && typeof c.front === "string" && typeof c.back === "string")
            .slice(0, 40)
        : [];

      if (
        safeCards.length === 0 &&
        !sourceText?.trim() &&
        !examInfo?.subject?.trim() &&
        validImages.length === 0
      ) {
        res.status(400).json({
          error: "Please pick a review deck, select an exam, paste study notes, or attach a photo.",
        });
        return;
      }

      const contextParts: string[] = [];
      if (subject?.trim()) contextParts.push(`Subject: ${subject.trim()}`);
      if (title?.trim()) contextParts.push(`Requested Title: ${title.trim()}`);
      contextParts.push(`Source Type: ${sourceType || "custom"}`);
      contextParts.push(`Difficulty Level: ${safeDifficulty}`);
      contextParts.push(`Target Question Count: ${safeCount}`);
      contextParts.push(`Allowed Question Types: ${finalTypes.join(", ")}`);
      if (timeLimitMinutes && Number(timeLimitMinutes) > 0) {
        contextParts.push(`Suggested Time Limit: ${Number(timeLimitMinutes)} minutes`);
      }

      if (examInfo && examInfo.subject) {
        const topics = Array.isArray(examInfo.priorityTopics) && examInfo.priorityTopics.length > 0
          ? examInfo.priorityTopics.join(", ")
          : "core syllabus topics";
        contextParts.push(
          `\nExam Details:\n- Subject: ${examInfo.subject}\n- Exam: ${examInfo.examTitle || "Exam"}\n- Date: ${examInfo.date || "Upcoming"}\n- Priority Topics: ${topics}`
        );
      }

      if (safeCards.length > 0) {
        const formattedCards = safeCards
          .map(
            (c, idx) =>
              `${idx + 1}. [${c.subject || subject || "Deck"}${c.lastRating === "again" ? " • NEEDS REVIEW" : ""}] Q: ${c.front} | A: ${c.back}`
          )
          .join("\n");
        contextParts.push(`\nReview Flashcards (${safeCards.length} cards):\n${formattedCards}`);
      }

      if (sourceText?.trim()) {
        contextParts.push(`\nStudy Notes / Review Material:\n${sourceText.trim().slice(0, 12000)}`);
      }

      if (customInstructions?.trim()) {
        contextParts.push(`\nSpecial Instructions from Student:\n${customInstructions.trim()}`);
      }

      const textPrompt = `Generate a high-quality, print-ready specialized test/quiz strictly grounded in the material below${validImages.length > 0 ? " and the attached photo(s)" : ""}.\n\n${contextParts.join("\n")}`;

      const inputPayload =
        validImages.length > 0
          ? [...validImages, { type: "text" as const, text: textPrompt }]
          : textPrompt;

      const ai = getGeminiClient();
      const { result: parsed, modelUsed } = await runWithModelFallback(async (model) => {
        const interaction = await ai.interactions.create({
          model,
          input: inputPayload,
          system_instruction: `You are an expert curriculum writer and exam designer creating accurate, print-ready quizzes and specialized tests.
Rules:
1. Generate EXACTLY ${safeCount} well-crafted questions distributed thoughtfully across ONLY these allowed question types: ${finalTypes.join(", ")}.
2. Prioritize cards marked "NEEDS REVIEW" and exam priority topics when provided.
3. For type "mcq": provide 4 distinct, plausible options (no "A) " prefixes — plain text choices), set correctIndex (0..3), and set answerText to the exact text of the correct option.
4. For type "true_false": set options to ["True", "False"], correctIndex (0 for True, 1 for False), and answerText to "True" or "False".
5. For type "fill_blank": include a clear "________" blank inside the prompt, set options to [], correctIndex to -1, and answerText to the exact concise word/phrase that fills the blank.
6. For type "short_answer": write a clear focused prompt, set options to [], correctIndex to -1, and answerText to a crisp model answer / grading rubric key points.
7. Assign fair point values (e.g. mcq/true_false: 1–2 pts, fill_blank: 2 pts, short_answer: 3–5 pts) and clear, concise explanations teaching WHY the answer is correct.
8. Include a short "section" label per question (e.g., "Part A: Multiple Choice", "Part B: True / False", "Part C: Fill in the Blank", "Part D: Short Answer") and group questions cleanly by type so it prints like a real exam paper.
9. Keep language crisp, fair, and academically accurate. Avoid ambiguous phrasing.`,
          store: false,
          ...(model.startsWith("gemini-2.5")
            ? {}
            : { generation_config: { thinking_level: "minimal" as const } }),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                title: { type: "string" },
                subject: { type: "string" },
                instructions: { type: "string" },
                suggestedMinutes: { type: "number" },
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      type: { type: "string" },
                      section: { type: "string" },
                      question: { type: "string" },
                      options: { type: "array", items: { type: "string" } },
                      correctIndex: { type: "number" },
                      answerText: { type: "string" },
                      explanation: { type: "string" },
                      points: { type: "number" },
                    },
                    required: [
                      "type",
                      "section",
                      "question",
                      "options",
                      "correctIndex",
                      "answerText",
                      "explanation",
                      "points",
                    ],
                  },
                },
              },
              required: ["title", "subject", "instructions", "suggestedMinutes", "questions"],
            },
          },
        });

        return extractInteractionJson<{
          title?: string;
          subject?: string;
          instructions?: string;
          suggestedMinutes?: number;
          questions?: Array<{
            type?: string;
            section?: string;
            question?: string;
            options?: string[];
            correctIndex?: number;
            answerText?: string;
            explanation?: string;
            points?: number;
          }>;
        }>(interaction as unknown as { output_text?: string; steps?: GenericStep[] });
      });

      const normalizedQuestions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .filter((q) => q && typeof q.question === "string" && q.question.trim().length > 0)
        .map((q, idx) => {
          const rawType = (q.type || "mcq").toLowerCase();
          const type: "mcq" | "true_false" | "fill_blank" | "short_answer" =
            rawType === "true_false" || rawType === "true-false"
              ? "true_false"
              : rawType === "fill_blank" || rawType === "fill-in-blank"
                ? "fill_blank"
                : rawType === "short_answer" || rawType === "short-answer"
                  ? "short_answer"
                  : "mcq";
          const options =
            type === "true_false"
              ? ["True", "False"]
              : type === "mcq" && Array.isArray(q.options) && q.options.length >= 2
                ? q.options.map((o) => String(o).trim()).slice(0, 5)
                : [];
          const correctIndex =
            type === "mcq" || type === "true_false"
              ? Math.max(0, Math.min(options.length - 1, Math.round(Number(q.correctIndex) || 0)))
              : -1;
          const answerText =
            (q.answerText || "").trim() ||
            (correctIndex >= 0 && options[correctIndex] ? options[correctIndex] : "");
          const points = Math.max(1, Math.min(20, Math.round(Number(q.points) || (type === "short_answer" ? 3 : 1))));
          const section =
            (q.section || "").trim() ||
            (type === "mcq"
              ? "Part A: Multiple Choice"
              : type === "true_false"
                ? "Part B: True / False"
                : type === "fill_blank"
                  ? "Part C: Fill in the Blank"
                  : "Part D: Short Answer");

          return {
            id: `q-${Date.now()}-${idx}`,
            type,
            section,
            question: q.question!.trim(),
            options,
            correctIndex,
            answerText,
            explanation: (q.explanation || "").trim(),
            points,
          };
        });

      const totalPoints = normalizedQuestions.reduce((sum, q) => sum + q.points, 0);

      res.json({
        title: (parsed.title || title || `${subject || "Study"} Practice Test`).trim(),
        subject: (parsed.subject || subject || examInfo?.subject || "General Study").trim(),
        instructions: (
          parsed.instructions ||
          "Read each question carefully. Answer directly in the spaces provided."
        ).trim(),
        suggestedMinutes:
          timeLimitMinutes && Number(timeLimitMinutes) > 0
            ? Number(timeLimitMinutes)
            : Math.max(5, Math.round(Number(parsed.suggestedMinutes) || safeCount * 1.5)),
        totalPoints,
        difficulty: safeDifficulty,
        sourceType: sourceType || "custom",
        questions: normalizedQuestions,
        modelUsed,
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 4. Quick AI Connection & Latency Health Check
  app.post("/api/ai/test", async (_req, res) => {
    const t0 = Date.now();
    try {
      const ai = getGeminiClient();
      const { result: interaction, modelUsed } = await runWithModelFallback((model) =>
        ai.interactions.create({
          model,
          input: "Reply with the exact word Ready.",
          store: false,
          ...(model.startsWith("gemini-2.5")
            ? {}
            : { generation_config: { thinking_level: "minimal" as const } }),
        })
      );
      const reply = extractInteractionText(
        interaction as unknown as { output_text?: string; steps?: GenericStep[] }
      );
      res.json({
        ok: true,
        model: modelUsed,
        latencyMs: Date.now() - t0,
        reply: reply || "Ready",
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CommandPlan server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
