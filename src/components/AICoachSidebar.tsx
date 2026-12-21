import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  CalendarRange,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Flame,
  GraduationCap,
  ImagePlus,
  Layers,
  ListChecks,
  Loader2,
  Lock,
  Moon,
  Play,
  Printer,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  StickyNote,
  Target,
  Trash2,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import {
  AICitationSource,
  AICoachMessage,
  AIPersona,
  AlarmItem,
  BlockedSiteItem,
  DayOfWeek,
  ExamItem,
  Flashcard,
  GoalItem,
  ModeId,
  MomentumState,
  NavSection,
  PhotoAttachment,
  ProposedChange,
  ReminderItem,
  ScheduleBlock,
  SchoolClass,
  StudyPlanItem,
  TaskItem,
  ThemePreference,
  YearCalendarEvent,
} from "../types";
import { parseAiErrorResponse } from "../utils/aiErrors";
import {
  dataUrlToBase64,
  extractClipboardImageFiles,
  fileToPhotoAttachment,
  savePhotoAttachment,
} from "../utils/photoStorage";
import { generateId, getTodayIso } from "../utils/time";
import { PhotoPreviewStrip } from "./PhotoAttachmentUI";
import type { TestStudioInitialConfig } from "./TestStudioPanel";
import {
  AI_PERSONA_PRESETS,
  AIPersonaPresetId,
  getRoleVersionPreset,
  RoleProfileState,
  SavedAIPrompt,
} from "../utils/roleProfiles";

interface AICoachSidebarProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  accentColor: string;
  textAccentColor: string;
  activeMode: ModeId;
  activeSection: NavSection;
  selectedDay: DayOfWeek;
  themePreference: ThemePreference;
  muted: boolean;
  focusRunning: boolean;
  strictLockedNow: boolean;
  tasks: TaskItem[];
  classes: SchoolClass[];
  exams: ExamItem[];
  studyPlan: StudyPlanItem[];
  scheduleBlocks: ScheduleBlock[];
  alarms: AlarmItem[];
  reminders: ReminderItem[];
  flashcards: Flashcard[];
  shieldSites: BlockedSiteItem[];
  yearEvents: YearCalendarEvent[];
  goals: GoalItem[];
  brainDump: string;
  momentum: MomentumState;
  focusMinutesToday: number;
  shieldActive: boolean;
  cardsDue: number;
  externalPromptRequest?: { id: string; text: string; persona?: AIPersona } | null;
  canUndoChanges: boolean;
  onApplyProposedChanges: (changes: ProposedChange[]) => number;
  onUndoLastChanges: () => void;
  onSaveToNotes: (text: string) => void;
  onStartQuickFocus: (minutes: number) => void;
  onOpenTestStudio?: (config?: TestStudioInitialConfig) => void;
  isSignedInMember?: boolean;
  roleProfile?: RoleProfileState;
  savedPrompts?: SavedAIPrompt[];
  onSavePrompt?: (text: string) => void;
  onDeletePrompt?: (id: string) => void;
  onUpdateAIPerks?: (patch: {
    aiExpandedContext?: boolean;
    aiPersonaPreset?: AIPersonaPresetId;
  }) => void;
  onSignInToUnlock?: () => void;
  roleWorkspaceContext?: {
    topThree?: Array<{ text: string; done: boolean }>;
    meetingActions?: Array<{ text: string; owner: string; done: boolean }>;
    sopSummary?: string;
  };
}

type CoachAction = "chat" | "auto_schedule" | "study_guide" | "break_down" | "daily_review";
type DrawerPersona = "teacher" | "coach" | "general";

function normalizeDrawerPersona(p?: AIPersona): DrawerPersona {
  if (p === "teacher" || p === "study" || p === "prep") return "teacher";
  if (p === "coach" || p === "fitness") return "coach";
  return "general";
}

const PERSONA_META: Record<
  DrawerPersona,
  { label: string; shortLabel: string; accent: string; welcome: string; placeholder: string }
> = {
  teacher: {
    label: "AI Tutor / Teacher",
    shortLabel: "Tutor",
    accent: "#a855f7",
    welcome:
      "I'm your 1-on-1 AI Tutor / Teacher. Paste a homework screenshot (Ctrl+V) or ask any topic — I'll solve step-by-step with LaTeX math, explain like you're 12, generate 5-question quizzes, or save flashcards straight into your decks.",
    placeholder: "Ask a question, paste homework, or request a quiz...",
  },
  coach: {
    label: "AI Coach",
    shortLabel: "Coach",
    accent: "#f59e0b",
    welcome:
      "I'm your no-fluff AI Coach. I track your completed vs. pending tasks, Top-3, streak, focus minutes, and shield status. Need to fix your day or draft a status update? Hit a quick action below.",
    placeholder: "Tell me what you're avoiding or ask for a game plan...",
  },
  general: {
    label: "General AI",
    shortLabel: "General",
    accent: "#38bdf8",
    welcome:
      "Ask anything (writing, coding, workouts, travel, plans) or tell me to add/edit tasks, goals, schedules, alarms, Focus Shield, or Year Calendar events.",
    placeholder: "Ask anything or control CommandPlan...",
  },
};

function makeWelcome(persona: DrawerPersona): AICoachMessage {
  return {
    id: `welcome-${persona}`,
    role: "assistant",
    text: PERSONA_META[persona].welcome,
  };
}

function getLocalNowHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function getOpLabel(op: ProposedChange["op"]): { text: string; className: string } {
  if (op === "add") {
    return { text: "+ Add", className: "text-emerald-600 dark:text-emerald-400" };
  }
  if (op === "edit") {
    return { text: "~ Edit", className: "text-amber-600 dark:text-amber-400" };
  }
  if (op === "delete") {
    return { text: "- Delete", className: "text-rose-600 dark:text-rose-400" };
  }
  return { text: "Control", className: "text-sky-600 dark:text-sky-400" };
}

export const AICoachSidebar: React.FC<AICoachSidebarProps> = ({
  open,
  onClose,
  userId,
  accentColor,
  textAccentColor,
  activeMode,
  activeSection,
  selectedDay,
  themePreference,
  muted,
  focusRunning,
  strictLockedNow,
  tasks,
  classes,
  exams,
  studyPlan,
  scheduleBlocks,
  alarms,
  reminders,
  flashcards,
  shieldSites,
  yearEvents,
  goals,
  brainDump,
  momentum,
  focusMinutesToday,
  shieldActive,
  cardsDue,
  externalPromptRequest,
  canUndoChanges,
  onApplyProposedChanges,
  onUndoLastChanges,
  onSaveToNotes,
  onStartQuickFocus,
  onOpenTestStudio,
  isSignedInMember = false,
  roleProfile,
  savedPrompts = [],
  onSavePrompt,
  onDeletePrompt,
  onUpdateAIPerks,
  onSignInToUnlock,
  roleWorkspaceContext,
}) => {
  const defaultRolePersona: DrawerPersona = roleProfile
    ? getRoleVersionPreset(roleProfile.role, roleProfile.version).defaultAiPersona
    : "teacher";
  const [persona, setPersona] = useState<DrawerPersona>(defaultRolePersona);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [threads, setThreads] = useState<Record<DrawerPersona, AICoachMessage[]>>({
    teacher: [makeWelcome("teacher")],
    coach: [makeWelcome("coach")],
    general: [makeWelcome("general")],
  });
  const lastRoleRef = useRef<string | undefined>(roleProfile?.role);
  useEffect(() => {
    if (roleProfile?.role && roleProfile.role !== lastRoleRef.current) {
      lastRoleRef.current = roleProfile.role;
      setPersona(getRoleVersionPreset(roleProfile.role, roleProfile.version).defaultAiPersona);
    }
  }, [roleProfile?.role, roleProfile?.version]);
  const messages = threads[persona];
  const setMessages = (
    updater: AICoachMessage[] | ((prev: AICoachMessage[]) => AICoachMessage[]),
    targetPersona?: DrawerPersona
  ) => {
    const key = targetPersona || persona;
    setThreads((prev) => ({
      ...prev,
      [key]: typeof updater === "function" ? updater(prev[key]) : updater,
    }));
  };
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [selectedChangeIds, setSelectedChangeIds] = useState<Record<string, boolean>>({});
  const [lastAppliedMsgId, setLastAppliedMsgId] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<{ action: CoachAction; prompt: string } | null>(
    null
  );
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [pendingImages, setPendingImages] = useState<PhotoAttachment[]>([]);
  const [draggingOver, setDraggingOver] = useState(false);
  const [rateLimitSecsLeft, setRateLimitSecsLeft] = useState(0);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [savedNoteMsgId, setSavedNoteMsgId] = useState<string | null>(null);
  const [msgMetaById, setMsgMetaById] = useState<
    Record<string, { modelUsed?: string; offerSprint?: boolean }>
  >({});

  useEffect(() => {
    if (rateLimitSecsLeft <= 0) return;
    const t = window.setTimeout(() => {
      setRateLimitSecsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [rateLimitSecsLeft]);

  const handledExternalIdRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const abortReasonRef = useRef<"manual" | "timeout" | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const messagesRef = useRef<AICoachMessage[]>(messages);
  messagesRef.current = messages;

  const attachFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/")).slice(0, 4);
    if (imgs.length === 0) return;
    const msgId = generateId();
    const converted = await Promise.all(
      imgs.map((file) => fileToPhotoAttachment(file, userId, "ai-chat", msgId))
    );
    setPendingImages((prev) => [...prev, ...converted].slice(0, 4));
  };

  const callCoach = async (
    action: CoachAction,
    userPrompt: string,
    options?: {
      skipUserBubble?: boolean;
      retryImages?: PhotoAttachment[];
      targetPersona?: DrawerPersona;
      offerSprint?: boolean;
    }
  ) => {
    const activePersona = options?.targetPersona || persona;
    const trimmed = userPrompt.trim();
    const imagesToSend =
      options?.retryImages !== undefined ? options.retryImages : pendingImages;

    if (!trimmed && imagesToSend.length === 0 && action === "chat") return;

    const displayPrompt =
      trimmed ||
      (action === "chat" && imagesToSend.length > 0
        ? "Analyze the attached image(s) and help me with it."
        : action === "auto_schedule"
          ? `Auto-schedule my ${selectedDay} using my unchecked tasks, classes, and upcoming exams.`
          : action === "daily_review"
            ? "Review my progress today and pick my #1 priority."
            : action === "study_guide"
              ? "Build a study guide and 5-question practice quiz."
              : "Break down my biggest task into 3–5 clear steps.");

    abortReasonRef.current = "manual";
    abortControllerRef.current?.abort();
    abortReasonRef.current = null;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = window.setTimeout(() => {
      abortReasonRef.current = "timeout";
      controller.abort();
    }, 20000);

    setLastRequest({ action, prompt: displayPrompt });
    setRateLimitSecsLeft(0);

    const historySnapshot = threads[activePersona]
      .filter((m) => !m.id.startsWith("welcome") && !m.isError)
      .slice(-8)
      .map((m) => ({
        role: m.role,
        text: m.text,
        topPriority: m.topPriority,
        studySummary: m.studySummary ? m.studySummary.slice(0, 600) : undefined,
      }));

    if (!options?.skipUserBubble) {
      const userMsg: AICoachMessage = {
        id: generateId(),
        role: "user",
        text: displayPrompt,
        images: imagesToSend.length > 0 ? imagesToSend : undefined,
      };
      setMessages((prev) => [...prev, userMsg], activePersona);
      setInput("");
      if (imagesToSend.length > 0) {
        setPendingImages([]);
        imagesToSend.forEach((img) => {
          void savePhotoAttachment({ ...img, ownerId: userMsg.id });
        });
      }
    } else {
      setMessages(
        (prev) => (prev[prev.length - 1]?.isError ? prev.slice(0, -1) : prev),
        activePersona
      );
    }

    setLoading(true);

    try {
      const response = await fetch("/api/ai/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          action,
          persona: activePersona,
          prompt: displayPrompt,
          history: historySnapshot,
          ...(isSignedInMember && roleProfile
            ? {
                memberPerks: {
                  expandedContext: roleProfile.aiExpandedContext,
                  personaPresetInstruction:
                    AI_PERSONA_PRESETS.find((p) => p.id === roleProfile.aiPersonaPreset)
                      ?.instruction || "",
                  role: roleProfile.role,
                  versionLabel: getRoleVersionPreset(roleProfile.role, roleProfile.version).label,
                },
              }
            : {}),
          images:
            imagesToSend.length > 0
              ? imagesToSend.map((img) => ({
                  mimeType: img.mimeType,
                  base64: dataUrlToBase64(img.dataUrl),
                }))
              : undefined,
          context: {
            activeMode,
            activeSection,
            selectedDay,
            todayIso: getTodayIso(),
            nowTime: getLocalNowHHMM(),
            themePreference,
            muted,
            focusRunning,
            strictLockedNow,
            tasks: tasks.map((t) => ({
              id: t.id,
              title: t.title,
              done: t.done,
              priority: t.priority,
              tag: t.tag,
              mode: t.mode,
            })),
            classes: classes.map((c) => ({
              id: c.id,
              day: c.day,
              startTime: c.startTime,
              endTime: c.endTime,
              subject: c.subject,
              roomOrNotes: c.roomOrNotes,
            })),
            exams: exams.map((e) => ({
              id: e.id,
              subject: e.subject,
              examTitle: e.examTitle,
              date: e.date,
              time: e.time,
              location: e.location,
              priorityTopics: e.priorityTopics,
            })),
            studyPlan: studyPlan.map((s) => ({
              id: s.id,
              subject: s.subject,
              title: s.title,
              priority: s.priority,
              targetDate: s.targetDate,
              done: s.done,
            })),
            scheduleBlocks: scheduleBlocks.map((b) => ({
              id: b.id,
              day: b.day,
              startTime: b.startTime,
              endTime: b.endTime,
              title: b.title,
              color: b.color,
            })),
            alarms: alarms.map((a) => ({
              id: a.id,
              time: a.time,
              label: a.label,
              days: a.days,
              enabled: a.enabled,
            })),
            reminders: reminders.map((r) => ({
              id: r.id,
              targetTime: r.targetTime,
              targetDate: r.targetDate,
              label: r.label,
              triggered: r.triggered,
            })),
            flashcards: flashcards.map((f) => ({
              id: f.id,
              front: f.front,
              back: f.back,
            })),
            shieldSites: shieldSites.map((s) => ({
              id: s.id,
              domain: s.domain,
              enabled: s.enabled,
              scope: s.scope,
            })),
            yearEvents: yearEvents.map((ev) => ({
              id: ev.id,
              date: ev.date,
              endDate: ev.endDate,
              title: ev.title,
              category: ev.category,
              time: ev.time,
              notes: ev.notes,
              repeatsYearly: ev.repeatsYearly,
            })),
            goals: goals.map((g) => ({
              id: g.id,
              title: g.title,
              category: g.category,
              targetDate: g.targetDate,
              notes: g.notes,
              progress: g.progress,
              done: g.done,
              xpReward: g.xpReward,
              milestones: g.milestones,
            })),
            stats: {
              completedToday: tasks.filter((t) => t.done).length,
              pendingToday: tasks.filter((t) => !t.done).length,
              overdueCount: tasks.filter((t) => !t.done && t.priority === "High").length,
              streakDays: momentum.streakDays,
              level: Math.floor(momentum.xp / 200) + 1,
              xp: momentum.xp,
              focusMinutesToday,
              shieldActive,
              cardsDue,
            },
            ...(isSignedInMember && roleProfile?.aiExpandedContext && roleWorkspaceContext
              ? { roleWorkspace: roleWorkspaceContext }
              : {}),
            brainDump,
          },
        }),
      });

      if (response.status === 429) {
        let retryAfter = 30;
        try {
          const payload = (await response.json()) as { retryAfterSec?: number; error?: string };
          if (typeof payload.retryAfterSec === "number" && payload.retryAfterSec > 0) {
            retryAfter = Math.round(payload.retryAfterSec);
          }
        } catch {
          // keep default 30s
        }
        setRateLimitSecsLeft(retryAfter);
        throw new Error(`Rate limit hit — wait ${retryAfter} seconds and retry.`);
      }

      if (!response.ok) {
        const msg = await parseAiErrorResponse(response, "AI Assistant request failed.");
        if (msg.toLowerCase().includes("rate limit")) {
          setRateLimitSecsLeft(30);
        }
        throw new Error(msg);
      }
      const data = await response.json();

      const proposedChanges: ProposedChange[] = Array.isArray(data.proposedChanges)
        ? data.proposedChanges
        : [];
      const sources: AICitationSource[] = Array.isArray(data.sources) ? data.sources : [];

      if (proposedChanges.length > 0) {
        setSelectedChangeIds((prev) => {
          const next = { ...prev };
          proposedChanges.forEach((chg) => {
            next[chg.id] = !chg.blockedReason;
          });
          return next;
        });
      }

      const msgId = generateId();
      const assistantMsg: AICoachMessage = {
        id: msgId,
        role: "assistant",
        text: data.reply || "Done — let me know if you need anything else.",
        topPriority: data.topPriority || undefined,
        studySummary: data.studySummary || undefined,
        quizQuestions: Array.isArray(data.quizQuestions) ? data.quizQuestions : [],
        proposedChanges,
        sources,
        applied: false,
        discarded: false,
      };

      const isProcrastinating =
        Boolean(options?.offerSprint) ||
        /procrastinat|avoiding|can't start|stuck starting/i.test(displayPrompt);
      setMsgMetaById((prev) => ({
        ...prev,
        [msgId]: {
          modelUsed: typeof data.modelUsed === "string" ? data.modelUsed : undefined,
          offerSprint: activePersona === "coach" && isProcrastinating,
        },
      }));

      setMessages((prev) => [...prev, assistantMsg], activePersona);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        if (abortReasonRef.current !== "timeout") {
          return;
        }
      }
      const errMessage =
        abortReasonRef.current === "timeout"
          ? "Request timed out after 20 seconds. Please click Retry."
          : err instanceof Error
            ? err.message
            : "Could not reach AI Assistant right now.";
      setMessages(
        (prev) => [
          ...prev,
          {
            id: generateId(),
            role: "assistant",
            text: errMessage,
            isError: true,
          },
        ],
        activePersona
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        abortReasonRef.current = null;
      }
      setLoading(false);
    }
  };

  const callCoachRef = useRef(callCoach);
  callCoachRef.current = callCoach;

  useEffect(() => {
    if (
      open &&
      externalPromptRequest &&
      externalPromptRequest.text.trim() &&
      handledExternalIdRef.current !== externalPromptRequest.id
    ) {
      handledExternalIdRef.current = externalPromptRequest.id;
      const targetPersona = normalizeDrawerPersona(externalPromptRequest.persona);
      setPersona(targetPersona);
      void callCoachRef.current("chat", externalPromptRequest.text, { targetPersona });
    }
  }, [open, externalPromptRequest]);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages, loading]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleStop = () => {
    abortReasonRef.current = "manual";
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
  };

  const handleClearChat = () => {
    abortReasonRef.current = "manual";
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setMessages([makeWelcome(persona)], persona);
    setQuizAnswers({});
    setSelectedChangeIds({});
    setLastAppliedMsgId(null);
    setLastRequest(null);
    setConnectionStatus(null);
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setConnectionStatus(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/ai/test", {
        method: "POST",
        signal: controller.signal,
      });
      if (!response.ok) {
        const msg = await parseAiErrorResponse(response, "Connection test failed.");
        throw new Error(msg);
      }
      const data = await response.json();
      setConnectionStatus({
        ok: true,
        text: `Connected (${data.model} · ${data.latencyMs}ms)`,
      });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "AbortError"
          ? "Connection test timed out after 15 seconds."
          : err instanceof Error
            ? err.message
            : "Could not reach AI service.";
      setConnectionStatus({
        ok: false,
        text: msg,
      });
    } finally {
      window.clearTimeout(timeoutId);
      setTestingConnection(false);
    }
  };

  const handleConfirmChanges = (msg: AICoachMessage) => {
    const chosen = (msg.proposedChanges || []).filter(
      (c) => !c.blockedReason && selectedChangeIds[c.id]
    );
    if (chosen.length === 0) return;
    const count = onApplyProposedChanges(chosen);
    setLastAppliedMsgId(msg.id);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, applied: true, appliedCount: count } : m))
    );
  };

  const handleDiscardChanges = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, discarded: true } : m))
    );
  };

  const handleQuickAction = (
    action: "auto_schedule" | "study_guide" | "break_down" | "daily_review"
  ) => {
    if (action === "study_guide" && !input.trim()) {
      const sortedExams = [...exams].sort((a, b) => a.date.localeCompare(b.date));
      const nextExam = sortedExams[0];
      if (nextExam) {
        const topicsText =
          nextExam.priorityTopics.length > 0
            ? ` covering: ${nextExam.priorityTopics.join(", ")}`
            : "";
        void callCoach(
          "study_guide",
          `Create a concise study guide and 5-question practice quiz for ${nextExam.subject} (${nextExam.examTitle})${topicsText}.`
        );
      } else if (brainDump.trim()) {
        void callCoach(
          "study_guide",
          "Create a concise study guide and 5-question practice quiz based on my Brain Dump notes."
        );
      } else {
        void callCoach(
          "study_guide",
          "Create a concise study guide and 5-question practice quiz tailored to my active tasks and classes."
        );
      }
      return;
    }

    if (action === "break_down" && !input.trim()) {
      const firstOpen =
        tasks.find((t) => !t.done && t.mode === activeMode && t.priority === "High") ||
        tasks.find((t) => !t.done && t.mode === activeMode) ||
        tasks.find((t) => !t.done);
      void callCoach(
        "break_down",
        firstOpen
          ? `Break down this task into 3-5 actionable checklist steps: "${firstOpen.title}"`
          : "Break down my current study workload into 4 actionable checklist steps."
      );
      return;
    }

    void callCoach(action, input);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CommandPlan AI Assistant drawer"
      className="fixed inset-0 z-40 flex justify-end no-print"
    >
      <div
        className="fixed inset-0 bg-slate-950/30 dark:bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside
        aria-label="CommandPlan AI Assistant"
        onPaste={(e) => {
          const pasted = extractClipboardImageFiles(e.clipboardData);
          if (pasted.length > 0) {
            e.preventDefault();
            void attachFiles(pasted);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!draggingOver) setDraggingOver(true);
        }}
        onDragLeave={() => setDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingOver(false);
          const dropped = extractClipboardImageFiles(e.dataTransfer);
          if (dropped.length > 0) {
            void attachFiles(dropped);
          }
        }}
        className={`relative w-full max-w-[440px] h-full bg-white dark:bg-[#0d1320] border-l border-slate-200 dark:border-white/[0.08] shadow-2xl flex flex-col animate-drawer-in transition-colors ${
          draggingOver ? "ring-2 ring-inset ring-sky-400" : ""
        }`}
      >
      <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {persona === "teacher" ? (
            <GraduationCap className="w-4 h-4 shrink-0" style={{ color: PERSONA_META.teacher.accent }} />
          ) : persona === "coach" ? (
            <Flame className="w-4 h-4 shrink-0" style={{ color: PERSONA_META.coach.accent }} />
          ) : (
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
          )}
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {PERSONA_META[persona].label}
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={testingConnection || loading}
            onClick={() => void handleTestConnection()}
            title="Test AI Connection"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {testingConnection ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Zap className="w-3 h-3" style={{ color: textAccentColor }} />
            )}
            <span>Test AI</span>
          </button>
          {messages.length > 1 && (
            <button
              type="button"
              onClick={handleClearChat}
              title="Reset conversation"
              aria-label="Reset conversation"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {connectionStatus && (
        <div
          className={`px-4 py-2 border-b text-[11px] flex items-center justify-between gap-2 ${
            connectionStatus.ok
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300"
          }`}
        >
          <span className="truncate">{connectionStatus.text}</span>
          <button
            type="button"
            onClick={() => setConnectionStatus(null)}
            aria-label="Dismiss connection status"
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {rateLimitSecsLeft > 0 && (
        <div className="px-4 py-2.5 border-b border-amber-300/60 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="leading-snug">
              Rate limit hit — wait {rateLimitSecsLeft}s and retry.
            </span>
          </div>
          {lastRequest && (
            <button
              type="button"
              disabled
              className="px-2 py-0.5 rounded bg-amber-200/70 dark:bg-amber-500/20 font-mono-tabular text-[11px] font-medium opacity-80 shrink-0"
            >
              {rateLimitSecsLeft}s
            </button>
          )}
        </div>
      )}

      {/* Powerhouse Mode Switcher: [Tutor] | [Coach] | [General] */}
      <div className="px-3 pt-2.5 pb-2 border-b border-slate-200 dark:border-white/[0.06] bg-slate-50/70 dark:bg-[#090d16]/75">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#111827] border border-slate-200 dark:border-white/[0.06]">
          {(["teacher", "coach", "general"] as DrawerPersona[]).map((p) => {
            const meta = PERSONA_META[p];
            const active = persona === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPersona(p)}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap ${
                  active
                    ? "text-slate-950 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
                style={active ? { backgroundColor: meta.accent } : undefined}
              >
                {p === "teacher" ? (
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                ) : p === "coach" ? (
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Guest vs Signed-In AI Perks Strip */}
        {!isSignedInMember ? (
          <div className="mt-2 px-2.5 py-2 rounded-lg bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 truncate">
              <Lock className="w-3 h-3 shrink-0" />
              <span className="truncate">AI Perks locked · Standard AI</span>
            </span>
            {onSignInToUnlock && (
              <button
                type="button"
                onClick={onSignInToUnlock}
                className="font-semibold shrink-0 hover:underline"
                style={{ color: textAccentColor }}
              >
                Sign In to Unlock
              </button>
            )}
          </div>
        ) : (
          roleProfile && (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={roleProfile.aiExpandedContext}
                    onChange={(e) =>
                      onUpdateAIPerks?.({ aiExpandedContext: e.target.checked })
                    }
                  />
                  <span>Expanded context</span>
                </label>

                <select
                  aria-label="Custom AI Persona Preset"
                  value={roleProfile.aiPersonaPreset}
                  onChange={(e) =>
                    onUpdateAIPerks?.({
                      aiPersonaPreset: e.target.value as AIPersonaPresetId,
                    })
                  }
                  className="px-2 py-0.5 text-[11px] rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200"
                >
                  {AI_PERSONA_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>

                {onSavePrompt && input.trim().length > 2 && (
                  <button
                    type="button"
                    onClick={() => onSavePrompt(input.trim())}
                    title="Save current prompt"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
                  >
                    <Bookmark className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                )}
              </div>

              {savedPrompts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {savedPrompts.slice(0, 6).map((sp) => (
                    <span
                      key={sp.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.08] text-[10px] text-slate-700 dark:text-slate-200 max-w-full"
                    >
                      <button
                        type="button"
                        onClick={() => setInput(sp.text)}
                        className="truncate max-w-[120px] hover:underline"
                        title={sp.text}
                      >
                        {sp.label}
                      </button>
                      {onDeletePrompt && (
                        <button
                          type="button"
                          onClick={() => onDeletePrompt(sp.id)}
                          aria-label={`Remove saved prompt ${sp.label}`}
                          className="text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* Mode-Tailored Quick Actions */}
      <div className="p-3 border-b border-slate-200 dark:border-white/[0.06] flex flex-wrap gap-1.5 bg-slate-50/50 dark:bg-[#090d16]/50">
        {persona === "teacher" ? (
          <>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() =>
                void callCoach(
                  "chat",
                  input.trim()
                    ? `Explain this like I'm 12 with a clear analogy, plain English, and one quick Check Your Understanding question at the end: ${input.trim()}`
                    : "Pick the hardest topic from my upcoming exams or notes and explain it like I'm 12 with a clear analogy and a quick Check Your Understanding question."
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <GraduationCap className="w-3 h-3 shrink-0 text-violet-400" />
              <span>Explain Like I&apos;m 12</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() =>
                void callCoach(
                  "chat",
                  input.trim()
                    ? `Solve this step-by-step without dumping just the final answer. Use clear math notation, explain why each step works, and end with a short Check Your Understanding question: ${input.trim()}`
                    : "Walk me step-by-step through the attached problem (or a practice problem from my next exam) and explain why each step works."
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <ListChecks className="w-3 h-3 shrink-0 text-violet-400" />
              <span>Step-by-Step Solve</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() => handleQuickAction("study_guide")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <BookOpen className="w-3 h-3 shrink-0 text-violet-400" />
              <span>Generate 5-Question Quiz</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() => {
                const defaultDeck =
                  [...exams].sort((a, b) => a.date.localeCompare(b.date))[0]?.subject ||
                  classes[0]?.subject ||
                  "General Study";
                void callCoach(
                  "chat",
                  input.trim()
                    ? `Turn this topic into 5 high-yield Front/Back flashcards and stage them with stage_workspace_changes (op:"add", entity:"flashcard", payload:{front, back, subject:"${defaultDeck}"}): ${input.trim()}`
                    : `Create 5 high-yield active-recall flashcards for ${defaultDeck} (grounded in my exams/notes) and stage them with stage_workspace_changes (op:"add", entity:"flashcard", payload:{front, back, subject:"${defaultDeck}"}).`
                );
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <Layers className="w-3 h-3 shrink-0 text-violet-400" />
              <span>Turn Into Flashcards</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() => {
                const nextExam = [...exams].sort((a, b) => a.date.localeCompare(b.date))[0];
                void callCoach(
                  "chat",
                  nextExam
                    ? `Build a realistic day-by-day Exam Cram Plan leading up to ${nextExam.subject} (${nextExam.examTitle}) on ${nextExam.date}. Stage key study blocks in my free slots.`
                    : "Build a concise day-by-day Exam Cram Plan based on my classes, tasks, and notes, and stage study blocks in my free slots."
                );
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <CalendarRange className="w-3 h-3 shrink-0 text-violet-400" />
              <span>Build Exam Cram Plan</span>
            </button>
            {onOpenTestStudio && (
              <button
                type="button"
                onClick={() =>
                  onOpenTestStudio({
                    sourceType: exams.length > 0 ? "exam" : brainDump.trim() ? "notes" : "reviews",
                    examId: [...exams].sort((a, b) => a.date.localeCompare(b.date))[0]?.id,
                    sourceText: input.trim() || brainDump,
                    initialTab: "create",
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors"
              >
                <ClipboardList className="w-3 h-3 shrink-0 text-violet-400" />
                <span>Printable Test / Quiz</span>
              </button>
            )}
          </>
        ) : persona === "coach" ? (
          <>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() =>
                void callCoach(
                  "auto_schedule",
                  "Fix My Day right now: re-prioritize my pending tasks into a realistic time-blocked plan inside today's remaining free windows. Stage the schedule blocks for me to confirm."
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <CalendarRange className="w-3 h-3 shrink-0 text-amber-400" />
              <span>Fix My Day</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() =>
                void callCoach(
                  "chat",
                  "I'm procrastinating right now. Give me ONE tiny 2-minute micro-step to break friction immediately on my highest-priority pending task, and stage a 15-minute Focus Sprint start.",
                  { offerSprint: true }
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <Zap className="w-3 h-3 shrink-0 text-amber-400" />
              <span>I&apos;m Procrastinating</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() =>
                void callCoach(
                  "daily_review",
                  "Run a sharp End-of-Day Debrief using my live stats: highlight wins, call out bottlenecks honestly, and pick my #1 priority for tomorrow."
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <Moon className="w-3 h-3 shrink-0 text-amber-400" />
              <span>End-of-Day Debrief</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() =>
                void callCoach(
                  "chat",
                  "Hold me accountable based on my overdue/high-priority pending tasks, focus minutes today, streak, and shield status. Give me a blunt, practical next move."
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <Target className="w-3 h-3 shrink-0 text-amber-400" />
              <span>Hold Me Accountable</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() => handleQuickAction("auto_schedule")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <CalendarRange className="w-3 h-3 shrink-0" style={{ color: textAccentColor }} />
              <span>Auto-Schedule Day</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() => handleQuickAction("break_down")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <ListChecks className="w-3 h-3 shrink-0" style={{ color: textAccentColor }} />
              <span>Break Down Task</span>
            </button>
            <button
              type="button"
              disabled={loading || rateLimitSecsLeft > 0}
              onClick={() => handleQuickAction("daily_review")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors disabled:opacity-50"
            >
              <Target className="w-3 h-3 shrink-0" style={{ color: textAccentColor }} />
              <span>Daily Review</span>
            </button>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, idx) => {
          const changes = msg.proposedChanges || [];
          const selectedCount = changes.filter(
            (c) => !c.blockedReason && selectedChangeIds[c.id]
          ).length;
          const isLastError = msg.isError && idx === messages.length - 1 && lastRequest;

          return (
            <div
              key={msg.id}
              className={`rounded-lg p-3.5 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 ml-6"
                  : msg.isError
                    ? "bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 mr-2"
                    : "bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-2"
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.text}</p>

              {msg.images && msg.images.length > 0 && (
                <div className="mt-2.5">
                  <PhotoPreviewStrip
                    photos={msg.images}
                    accentColor={accentColor}
                    compact
                  />
                </div>
              )}

              {isLastError && (
                <button
                  type="button"
                  disabled={loading || rateLimitSecsLeft > 0}
                  onClick={() =>
                    void callCoach(lastRequest.action, lastRequest.prompt, { skipUserBubble: true })
                  }
                  className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-500 transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{rateLimitSecsLeft > 0 ? `Retry in ${rateLimitSecsLeft}s` : "Retry"}</span>
                </button>
              )}

              {msg.role === "assistant" && !msg.isError && msgMetaById[msg.id]?.offerSprint && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onStartQuickFocus(15);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Launch 15-min Focus Sprint</span>
                  </button>
                </div>
              )}

              {msg.role === "assistant" && !msg.isError && !msg.id.startsWith("welcome") && (
                <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(msg.text);
                        setCopiedMsgId(msg.id);
                        window.setTimeout(() => setCopiedMsgId((prev) => (prev === msg.id ? null : prev)), 1800);
                      }}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      {copiedMsgId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSaveToNotes(msg.text);
                        setSavedNoteMsgId(msg.id);
                        window.setTimeout(() => setSavedNoteMsgId((prev) => (prev === msg.id ? null : prev)), 2000);
                      }}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      {savedNoteMsgId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400">Saved to Notes</span>
                        </>
                      ) : (
                        <>
                          <StickyNote className="w-3 h-3" />
                          <span>Save to Notes</span>
                        </>
                      )}
                    </button>
                  </div>
                  {msgMetaById[msg.id]?.modelUsed && (
                    <span className="text-[10px] font-mono-tabular opacity-60">
                      {msgMetaById[msg.id]?.modelUsed?.replace("gemini-", "")}
                    </span>
                  )}
                </div>
              )}

              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Sources
                  </span>
                  <div className="flex flex-col gap-1">
                    {msg.sources.slice(0, 5).map((src, sIdx) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 hover:underline truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" style={{ color: textAccentColor }} />
                        <span className="truncate">
                          {sIdx + 1}. {src.title || src.url}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {msg.topPriority && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800">
                  <span className="font-semibold text-slate-900 dark:text-white">Top Priority: </span>
                  <span className="font-semibold" style={{ color: textAccentColor }}>
                    {msg.topPriority}
                  </span>
                </div>
              )}

              {msg.studySummary && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                  {msg.studySummary}
                </div>
              )}

              {msg.quizQuestions && msg.quizQuestions.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Practice Quiz ({msg.quizQuestions.length} Questions)
                    </p>
                    {onOpenTestStudio && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTestStudio({
                            initialTab: "print",
                            openTest: {
                              id: `chat-quiz-${msg.id}`,
                              title: `${exams[0]?.subject || classes[0]?.subject || "Study"} Practice Quiz`,
                              subject: exams[0]?.subject || classes[0]?.subject || "General Study",
                              instructions:
                                "Choose the best answer for each question. Check the Answer Key page to review explanations.",
                              suggestedMinutes: Math.max(5, Math.round(msg.quizQuestions!.length * 1.5)),
                              totalPoints: msg.quizQuestions!.length,
                              difficulty: "medium",
                              sourceType: "custom",
                              createdAt: Date.now(),
                              questions: msg.quizQuestions!.map((q, idx) => ({
                                id: `${msg.id}-q-${idx}`,
                                type: "mcq",
                                section: "Part A: Multiple Choice",
                                question: q.question,
                                options: Array.isArray(q.options) ? q.options : [],
                                correctIndex: q.correctIndex,
                                answerText: q.options?.[q.correctIndex] || "",
                                explanation: q.explanation || "",
                                points: 1,
                              })),
                            },
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Print / PDF</span>
                      </button>
                    )}
                  </div>
                  {msg.quizQuestions.map((q, qIdx) => {
                    const key = `${msg.id}-${qIdx}`;
                    const picked = quizAnswers[key];
                    const options = Array.isArray(q.options) ? q.options : [];
                    return (
                      <div key={key} className="space-y-1.5">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="space-y-1">
                          {options.map((opt, optIdx) => {
                            const isPicked = picked === optIdx;
                            const isCorrect = q.correctIndex === optIdx;
                            const showResult = picked !== undefined;
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [key]: optIdx }))
                                }
                                className={`w-full text-left px-2.5 py-1.5 rounded border text-xs transition-colors ${
                                  showResult && isCorrect
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200"
                                    : showResult && isPicked && !isCorrect
                                      ? "bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200"
                                      : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500"
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked !== undefined && q.explanation && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {changes.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Proposed Changes ({changes.length})
                    </span>
                    {msg.applied && (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        Applied {msg.appliedCount ?? selectedCount}
                      </span>
                    )}
                    {msg.discarded && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Discarded
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                    {changes.map((chg) => {
                      const opMeta = getOpLabel(chg.op);
                      const checked = !chg.blockedReason && Boolean(selectedChangeIds[chg.id]);
                      const disabled = Boolean(msg.applied || msg.discarded || chg.blockedReason);

                      return (
                        <label
                          key={chg.id}
                          className={`flex items-start gap-2.5 py-2 ${
                            disabled ? "opacity-70" : "cursor-pointer"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() =>
                              setSelectedChangeIds((prev) => ({
                                ...prev,
                                [chg.id]: !prev[chg.id],
                              }))
                            }
                            className="mt-0.5 rounded border-slate-300 dark:border-slate-600 accent-sky-500 shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-baseline gap-1.5 flex-wrap">
                              <span className={`font-semibold text-[11px] shrink-0 ${opMeta.className}`}>
                                {opMeta.text}
                              </span>
                              <span className="text-slate-900 dark:text-slate-100 font-medium break-words">
                                {chg.summary}
                              </span>
                            </div>
                            {chg.detail && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular break-words">
                                {chg.detail}
                              </p>
                            )}
                            {chg.blockedReason && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                                <ShieldAlert className="w-3 h-3 shrink-0" />
                                <span>{chg.blockedReason}</span>
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {!msg.applied && !msg.discarded ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={selectedCount === 0}
                        onClick={() => handleConfirmChanges(msg)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-colors disabled:opacity-40 whitespace-nowrap"
                        style={{ backgroundColor: accentColor }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirm Changes ({selectedCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDiscardChanges(msg.id)}
                        className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                      >
                        Discard
                      </button>
                    </div>
                  ) : (
                    msg.applied &&
                    lastAppliedMsgId === msg.id &&
                    canUndoChanges && (
                      <button
                        type="button"
                        onClick={onUndoLastChanges}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-colors"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>Undo Applied Changes</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-white/[0.06] mr-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce [animation-delay:120ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce [animation-delay:240ms]" />
              </span>
              <span>{persona === "teacher" ? "Preparing explanation..." : persona === "coach" ? "Reviewing your day..." : "Thinking..."}</span>
            </div>
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Stop</span>
            </button>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void callCoach("chat", input);
        }}
        className="p-3 border-t border-slate-200 dark:border-white/[0.08] space-y-2"
      >
        {pendingImages.length > 0 && (
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]">
            <PhotoPreviewStrip
              photos={pendingImages}
              accentColor={accentColor}
              onRemove={(id) =>
                setPendingImages((prev) => prev.filter((img) => img.id !== id))
              }
            />
          </div>
        )}

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) void attachFiles(list);
            e.target.value = "";
          }}
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="Attach photo or paste screenshot (Ctrl+V)"
            aria-label="Attach photo"
            className="p-2 rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={PERSONA_META[persona].placeholder}
            className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-500 dark:focus:border-slate-400"
          />
          <button
            type="submit"
            disabled={loading || (!input.trim() && pendingImages.length === 0)}
            aria-label="Send to AI Assistant"
            className="p-2 rounded-lg text-slate-950 disabled:opacity-40 shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
      </aside>
    </div>
  );
};
