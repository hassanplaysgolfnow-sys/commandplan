import {
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  FileText,
  GraduationCap,
  ImagePlus,
  Layers,
  Loader2,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ExamItem,
  Flashcard,
  FlashcardDeck,
  GeneratedTest,
  PhotoAttachment,
  SchoolClass,
  TestDifficulty,
  TestQuestion,
  TestQuestionType,
  TestSourceType,
} from "../types";
import { parseAiErrorResponse } from "../utils/aiErrors";
import {
  dataUrlToBase64,
  extractClipboardImageFiles,
  fileToPhotoAttachment,
} from "../utils/photoStorage";
import {
  downloadTextFile,
  formatTestAsMarkdown,
  formatTestAsText,
  sanitizeFileSlug,
} from "../utils/testFormatter";
import { generateId } from "../utils/time";
import { PhotoPreviewStrip } from "./PhotoAttachmentUI";
import { PrintableExamPaper } from "./PrintableExamPaper";

export interface TestStudioInitialConfig {
  sourceType?: TestSourceType;
  subject?: string;
  deckId?: string;
  examId?: string;
  sourceText?: string;
  openTest?: GeneratedTest;
  initialTab?: "create" | "take" | "print" | "library";
}

interface TestStudioPanelProps {
  accentColor: string;
  textAccentColor: string;
  userName?: string;
  classes: SchoolClass[];
  exams: ExamItem[];
  flashcardDecks: FlashcardDeck[];
  legacyFlashcards?: Flashcard[];
  brainDump: string;
  savedTests: GeneratedTest[];
  onSaveTest: (test: GeneratedTest) => void;
  onDeleteTest: (testId: string) => void;
  onAddMissedToFlashcards?: (
    subject: string,
    cards: Array<{ front: string; back: string }>
  ) => void;
  initialConfig?: TestStudioInitialConfig | null;
  compactHeader?: boolean;
}

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const PRESETS = [
  { id: "quick", label: "Quick Quiz", count: 5, minutes: 8 },
  { id: "standard", label: "Standard Quiz", count: 10, minutes: 15 },
  { id: "chapter", label: "Chapter Test", count: 15, minutes: 25 },
  { id: "exam", label: "Specialized Exam", count: 20, minutes: 40 },
] as const;

const TYPE_OPTIONS: Array<{ id: TestQuestionType; label: string }> = [
  { id: "mcq", label: "Multiple Choice" },
  { id: "true_false", label: "True / False" },
  { id: "fill_blank", label: "Fill in the Blank" },
  { id: "short_answer", label: "Short Answer" },
];

const DIFFICULTY_OPTIONS: Array<{ id: TestDifficulty; label: string }> = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
  { id: "exam", label: "Exam-Level" },
];

export const TestStudioPanel: React.FC<TestStudioPanelProps> = ({
  accentColor,
  textAccentColor,
  userName = "",
  classes,
  exams,
  flashcardDecks,
  legacyFlashcards = [],
  brainDump,
  savedTests,
  onSaveTest,
  onDeleteTest,
  onAddMissedToFlashcards,
  initialConfig,
  compactHeader = false,
}) => {
  const [tab, setTab] = useState<"create" | "take" | "print" | "library">(
    initialConfig?.initialTab || (initialConfig?.openTest ? "print" : "create")
  );
  const [activeTest, setActiveTest] = useState<GeneratedTest | null>(
    initialConfig?.openTest || savedTests[0] || null
  );

  // Builder state
  const defaultSource: TestSourceType =
    initialConfig?.sourceType ||
    (flashcardDecks.some((d) => d.cards.length > 0)
      ? "reviews"
      : exams.length > 0
        ? "exam"
        : brainDump.trim()
          ? "notes"
          : "custom");
  const [sourceType, setSourceType] = useState<TestSourceType>(defaultSource);
  const [selectedDeckId, setSelectedDeckId] = useState<string>(
    initialConfig?.deckId || flashcardDecks[0]?.id || "all"
  );
  const [prioritizeDueOnly, setPrioritizeDueOnly] = useState(false);
  const [selectedExamId, setSelectedExamId] = useState<string>(
    initialConfig?.examId || exams[0]?.id || ""
  );
  const [notesText, setNotesText] = useState<string>(
    initialConfig?.sourceText || brainDump || ""
  );
  const [customSubject, setCustomSubject] = useState<string>(
    initialConfig?.subject || classes[0]?.subject || exams[0]?.subject || ""
  );
  const [customTitle, setCustomTitle] = useState<string>("");
  const [customInstructions, setCustomInstructions] = useState<string>("");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<TestDifficulty>("medium");
  const [selectedTypes, setSelectedTypes] = useState<TestQuestionType[]>([
    "mcq",
    "true_false",
    "fill_blank",
    "short_answer",
  ]);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(15);
  const [pendingImages, setPendingImages] = useState<PhotoAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Interactive test taker state
  const [choiceAnswers, setChoiceAnswers] = useState<Record<string, number>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [selfGradeCredit, setSelfGradeCredit] = useState<Record<string, boolean>>({});
  const [graded, setGraded] = useState(false);
  const [retakeSubsetIds, setRetakeSubsetIds] = useState<string[] | null>(null);
  const [addedFlashcardsNotice, setAddedFlashcardsNotice] = useState<string | null>(null);
  const [timerActive, setTimerActive] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Print view options
  const [showAnswersInline, setShowAnswersInline] = useState(false);
  const [includeAnswerKeyPage, setIncludeAnswerKeyPage] = useState(true);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [printPortalActive, setPrintPortalActive] = useState(false);

  // Sync incoming initial config when modal opens with context
  useEffect(() => {
    if (!initialConfig) return;
    if (initialConfig.openTest) {
      setActiveTest(initialConfig.openTest);
      resetAttemptState(initialConfig.openTest);
    }
    if (initialConfig.initialTab) setTab(initialConfig.initialTab);
    if (initialConfig.sourceType) setSourceType(initialConfig.sourceType);
    if (initialConfig.deckId) setSelectedDeckId(initialConfig.deckId);
    if (initialConfig.examId) setSelectedExamId(initialConfig.examId);
    if (initialConfig.subject) setCustomSubject(initialConfig.subject);
    if (initialConfig.sourceText !== undefined) setNotesText(initialConfig.sourceText);
  }, [initialConfig]);

  // Countdown timer when taking test
  useEffect(() => {
    if (!timerActive || graded || tab !== "take") return;
    if (secondsLeft <= 0) {
      setTimerActive(false);
      return;
    }
    const t = window.setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [timerActive, secondsLeft, graded, tab]);

  // Clean up body print class after print dialog closes
  useEffect(() => {
    const onAfterPrint = () => {
      document.body.classList.remove("cp-printing-test");
      setPrintPortalActive(false);
    };
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("afterprint", onAfterPrint);
      document.body.classList.remove("cp-printing-test");
    };
  }, []);

  const resetAttemptState = (test: GeneratedTest | null) => {
    setChoiceAnswers({});
    setTextAnswers({});
    setSelfGradeCredit({});
    setGraded(false);
    setRetakeSubsetIds(null);
    setAddedFlashcardsNotice(null);
    setTimerActive(false);
    setSecondsLeft((test?.suggestedMinutes || 15) * 60);
  };

  const toggleQuestionType = (t: TestQuestionType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(t)) {
        if (prev.length === 1) return prev; // Keep at least one selected
        return prev.filter((x) => x !== t);
      }
      return [...prev, t];
    });
  };

  const handleAddFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (imgs.length === 0) return;
    const loaded: PhotoAttachment[] = [];
    for (const file of imgs.slice(0, Math.max(0, 4 - pendingImages.length))) {
      loaded.push(await fileToPhotoAttachment(file, "test-source", "ai-chat", "test"));
    }
    setPendingImages((prev) => [...prev, ...loaded].slice(0, 4));
  };

  const gatheredReviewCards = useMemo(() => {
    const now = Date.now();
    let pool: Array<{ front: string; back: string; subject: string; lastRating?: string; dueAt?: number }> = [];
    if (selectedDeckId === "all") {
      flashcardDecks.forEach((d) => {
        d.cards.forEach((c) => {
          pool.push({
            front: c.front,
            back: c.back,
            subject: d.subject,
            lastRating: c.lastRating,
            dueAt: c.dueAt,
          });
        });
      });
      legacyFlashcards.forEach((c) => {
        pool.push({ front: c.front, back: c.back, subject: "General Notes" });
      });
    } else {
      const deck = flashcardDecks.find((d) => d.id === selectedDeckId);
      if (deck) {
        pool = deck.cards.map((c) => ({
          front: c.front,
          back: c.back,
          subject: deck.subject,
          lastRating: c.lastRating,
          dueAt: c.dueAt,
        }));
      }
    }
    if (prioritizeDueOnly) {
      const due = pool.filter((c) => c.lastRating === "again" || (c.dueAt ?? 0) <= now);
      if (due.length > 0) return due;
    }
    return pool;
  }, [flashcardDecks, legacyFlashcards, selectedDeckId, prioritizeDueOnly]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const chosenExam = exams.find((x) => x.id === selectedExamId);
    const chosenDeck = flashcardDecks.find((d) => d.id === selectedDeckId);

    const payloadSubject =
      customSubject.trim() ||
      (sourceType === "exam" ? chosenExam?.subject : undefined) ||
      (sourceType === "reviews" ? chosenDeck?.subject : undefined) ||
      classes[0]?.subject ||
      "General Study";

    const imagesPayload = pendingImages
      .map((img) => ({
        mimeType: img.mimeType || "image/jpeg",
        base64: dataUrlToBase64(img.dataUrl),
      }))
      .filter((x) => x.base64.length > 0);

    if (sourceType === "reviews" && gatheredReviewCards.length === 0 && !notesText.trim()) {
      setErrorMsg("No review flashcards found in this deck. Switch to Notes/Custom or add cards first.");
      return;
    }
    if (sourceType === "exam" && !chosenExam) {
      setErrorMsg("Select an exam first, or switch to Notes/Custom.");
      return;
    }
    if ((sourceType === "notes" || sourceType === "custom") && !notesText.trim() && imagesPayload.length === 0 && !customSubject.trim()) {
      setErrorMsg("Paste your review notes, enter a topic/subject, or attach a photo.");
      return;
    }

    setLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch("/api/ai/generate-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          title: customTitle.trim() || undefined,
          subject: payloadSubject,
          sourceType,
          sourceText:
            sourceType === "notes" || sourceType === "custom"
              ? notesText.trim() || `Create a test covering key concepts of ${payloadSubject}.`
              : notesText.trim() || undefined,
          flashcards:
            sourceType === "reviews"
              ? gatheredReviewCards.slice(0, 40).map((c) => ({
                  front: c.front,
                  back: c.back,
                  subject: c.subject,
                  lastRating: c.lastRating,
                }))
              : undefined,
          examInfo:
            sourceType === "exam" && chosenExam
              ? {
                  subject: chosenExam.subject,
                  examTitle: chosenExam.examTitle,
                  date: chosenExam.date,
                  priorityTopics: chosenExam.priorityTopics,
                }
              : undefined,
          questionCount,
          difficulty,
          questionTypes: selectedTypes,
          timeLimitMinutes,
          customInstructions: customInstructions.trim() || undefined,
          images: imagesPayload.length > 0 ? imagesPayload : undefined,
        }),
      });

      if (!res.ok) {
        const errMsg = await parseAiErrorResponse(res, "Failed to generate test.");
        setErrorMsg(errMsg);
        return;
      }

      const data = await res.json();
      const newTest: GeneratedTest = {
        id: generateId(),
        title: data.title || `${payloadSubject} Practice Test`,
        subject: data.subject || payloadSubject,
        instructions: data.instructions || "Read each question carefully.",
        suggestedMinutes: data.suggestedMinutes || timeLimitMinutes,
        totalPoints: data.totalPoints || 0,
        difficulty: data.difficulty || difficulty,
        sourceType,
        questions: Array.isArray(data.questions) ? data.questions : [],
        createdAt: Date.now(),
      };

      if (newTest.questions.length === 0) {
        setErrorMsg("The AI returned no questions. Please try again with more context.");
        return;
      }

      onSaveTest(newTest);
      setActiveTest(newTest);
      resetAttemptState(newTest);
      setTab("take");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setErrorMsg("Request timed out after 30s. Try fewer questions or retry.");
      } else {
        setErrorMsg("Could not generate the test. Check connection and try again.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  // Questions currently displayed in Take tab (supports "Retake Missed Only")
  const visibleQuestions: TestQuestion[] = useMemo(() => {
    if (!activeTest) return [];
    if (!retakeSubsetIds) return activeTest.questions;
    const set = new Set(retakeSubsetIds);
    return activeTest.questions.filter((q) => set.has(q.id));
  }, [activeTest, retakeSubsetIds]);

  const isQuestionCorrect = (q: TestQuestion): boolean => {
    if (q.type === "mcq" || q.type === "true_false") {
      return choiceAnswers[q.id] === q.correctIndex;
    }
    if (q.type === "fill_blank") {
      const user = (textAnswers[q.id] || "").trim().toLowerCase();
      const expected = q.answerText.trim().toLowerCase();
      if (!user) return false;
      if (user === expected) return true;
      return Boolean(selfGradeCredit[q.id]);
    }
    return Boolean(selfGradeCredit[q.id]);
  };

  const scoreSummary = useMemo(() => {
    if (!graded || visibleQuestions.length === 0) return null;
    let earned = 0;
    let total = 0;
    const missed: TestQuestion[] = [];
    for (const q of visibleQuestions) {
      total += q.points;
      if (isQuestionCorrect(q)) {
        earned += q.points;
      } else {
        missed.push(q);
      }
    }
    const percent = total > 0 ? Math.round((earned / total) * 100) : 0;
    return { earned, total, percent, missed };
  }, [graded, visibleQuestions, choiceAnswers, textAnswers, selfGradeCredit]);

  const handleSubmitTest = () => {
    if (!activeTest) return;
    setGraded(true);
    setTimerActive(false);

    // Pre-mark exact matches for fill-in-the-blank
    let earned = 0;
    let total = 0;
    for (const q of visibleQuestions) {
      total += q.points;
      if (q.type === "mcq" || q.type === "true_false") {
        if (choiceAnswers[q.id] === q.correctIndex) earned += q.points;
      } else if (q.type === "fill_blank") {
        const user = (textAnswers[q.id] || "").trim().toLowerCase();
        if (user && user === q.answerText.trim().toLowerCase()) earned += q.points;
      }
    }
    const percent = total > 0 ? Math.round((earned / total) * 100) : 0;
    const updated: GeneratedTest = {
      ...activeTest,
      lastScore: { earned, total, percent, takenAt: Date.now() },
    };
    setActiveTest(updated);
    onSaveTest(updated);
  };

  const handlePrint = () => {
    if (!activeTest) return;
    setPrintPortalActive(true);
    document.body.classList.add("cp-printing-test");
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleCopyTest = async () => {
    if (!activeTest) return;
    try {
      await navigator.clipboard.writeText(formatTestAsText(activeTest, includeAnswerKeyPage || showAnswersInline));
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleTurnMissedIntoCards = () => {
    if (!activeTest || !scoreSummary || !onAddMissedToFlashcards) return;
    if (scoreSummary.missed.length === 0) return;
    const cards = scoreSummary.missed.map((q) => {
      const answer =
        q.type === "mcq" && q.correctIndex >= 0
          ? q.options[q.correctIndex] || q.answerText
          : q.answerText;
      return {
        front: q.question,
        back: q.explanation ? `${answer} — ${q.explanation}` : answer,
      };
    });
    onAddMissedToFlashcards(activeTest.subject, cards);
    setAddedFlashcardsNotice(`Saved ${cards.length} missed question${cards.length === 1 ? "" : "s"} to "${activeTest.subject}" flashcards.`);
  };

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-nav */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!compactHeader && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-4 h-4" style={{ color: textAccentColor }} />
              <span>AI Quiz &amp; Printable Test Studio</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Turn flashcards, reviews, notes, or exams into interactive quizzes and print-ready PDFs
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08]">
          {(
            [
              { id: "create", label: "Build Test", icon: Sparkles },
              { id: "take", label: "Take Quiz", icon: GraduationCap, disabled: !activeTest },
              { id: "print", label: "Print / PDF", icon: Printer, disabled: !activeTest },
              { id: "library", label: `Saved (${savedTests.length})`, icon: BookOpen },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const disabled = "disabled" in item && item.disabled;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors disabled:opacity-40 ${
                  active
                    ? "text-slate-950 font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
                style={active ? { backgroundColor: accentColor } : undefined}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* CREATE TAB */}
      {tab === "create" && (
        <form onSubmit={handleGenerate} className="space-y-5">
          {/* Source Selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Source Material
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: "reviews", label: "From Flashcards", sub: `${gatheredReviewCards.length} cards` },
                  { id: "exam", label: "Upcoming Exam", sub: `${exams.length} exams` },
                  { id: "notes", label: "Review Notes", sub: "Brain dump / text" },
                  { id: "custom", label: "Topic / Photo", sub: "Custom test" },
                ] as const
              ).map((opt) => {
                const active = sourceType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceType(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      active
                        ? "bg-slate-900/[0.04] dark:bg-white/[0.07] border-slate-400 dark:border-white/25"
                        : "bg-slate-50/70 dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/15"
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {opt.sub}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Source-specific input */}
          {sourceType === "reviews" && (
            <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Review Deck
                  </label>
                  <select
                    value={selectedDeckId}
                    onChange={(e) => setSelectedDeckId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white"
                  >
                    <option value="all">
                      All Decks ({flashcardDecks.reduce((n, d) => n + d.cards.length, 0) + legacyFlashcards.length} cards)
                    </option>
                    {flashcardDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.subject} ({d.cards.length} cards)
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prioritizeDueOnly}
                    onChange={(e) => setPrioritizeDueOnly(e.target.checked)}
                    className="rounded border-slate-400"
                  />
                  <span>Focus on due &amp; missed (&ldquo;Again&rdquo;) cards first</span>
                </label>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Using <strong>{gatheredReviewCards.length}</strong> review card{gatheredReviewCards.length === 1 ? "" : "s"} to craft varied test questions.
              </p>
            </div>
          )}

          {sourceType === "exam" && (
            <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Target Exam
              </label>
              {exams.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No exams added yet. Add one in the Exams tab or switch to Review Notes / Custom.
                </p>
              ) : (
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.subject} — {ex.examTitle} ({ex.date})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {(sourceType === "notes" || sourceType === "custom") && (
            <div
              className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-3"
              onPaste={(e) => {
                const files = extractClipboardImageFiles(e.clipboardData);
                if (files.length > 0) {
                  e.preventDefault();
                  void handleAddFiles(files);
                }
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  {sourceType === "notes"
                    ? "Review Notes / Study Guide (auto-filled from Brain Dump)"
                    : "Topic, Syllabus, or Paste Worksheet Text (Ctrl+V photo supported)"}
                </label>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <ImagePlus className="w-3 h-3" />
                  <span>Attach Photo</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleAddFiles(Array.from(e.target.files));
                    e.target.value = "";
                  }}
                />
              </div>
              <textarea
                rows={4}
                value={notesText}
                onChange={(e) => setNotesText(e.target.value)}
                placeholder="Paste your class notes, review sheet, key terms, or type a topic like 'AP Biology Unit 3: Cellular Respiration & Enzymes'..."
                className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-y"
              />
              {pendingImages.length > 0 && (
                <PhotoPreviewStrip
                  photos={pendingImages}
                  accentColor={accentColor}
                  onRemove={(id) => setPendingImages((prev) => prev.filter((p) => p.id !== id))}
                />
              )}
            </div>
          )}

          {/* Presets & Test Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Test Format Preset
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRESETS.map((p) => {
                    const active = questionCount === p.count;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setQuestionCount(p.count);
                          setTimeLimitMinutes(p.minutes);
                        }}
                        className={`px-2.5 py-2 rounded-lg border text-left text-[11px] transition-colors ${
                          active
                            ? "border-slate-500 dark:border-white/30 bg-slate-900/[0.05] dark:bg-white/[0.08] font-semibold text-slate-900 dark:text-white"
                            : "border-slate-200 dark:border-white/[0.07] text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/15"
                        }`}
                      >
                        {p.label} <span className="opacity-70">({p.count} Qs · {p.minutes}m)</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Difficulty
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as TestDifficulty)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white"
                  >
                    {DIFFICULTY_OPTIONS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Time Limit (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={timeLimitMinutes}
                    onChange={(e) => setTimeLimitMinutes(Math.max(5, Math.min(180, Number(e.target.value) || 15)))}
                    className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white font-mono-tabular"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Question Types to Include
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {TYPE_OPTIONS.map((t) => {
                    const checked = selectedTypes.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleQuestionType(t.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-[11px] font-medium transition-colors ${
                          checked
                            ? "border-slate-500 dark:border-white/30 bg-slate-900/[0.05] dark:bg-white/[0.08] text-slate-900 dark:text-white"
                            : "border-slate-200 dark:border-white/[0.07] text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                            checked ? "border-transparent text-slate-950" : "border-slate-400"
                          }`}
                          style={checked ? { backgroundColor: accentColor } : undefined}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Subject Label
                  </label>
                  <input
                    type="text"
                    value={customSubject}
                    onChange={(e) => setCustomSubject(e.target.value)}
                    placeholder="e.g. Calculus II"
                    className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Test Title (optional)
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. Midterm Review Test"
                    className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          <input
            type="text"
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            placeholder="Optional focus (e.g., 'include word problems', 'AP-style distractors', 'no trick questions')"
            className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />

          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 hover:opacity-90 disabled:opacity-60 transition-opacity"
              style={{ backgroundColor: accentColor }}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{loading ? "Generating Test..." : "Generate Quiz & Printable Test"}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAKE TEST TAB */}
      {tab === "take" && activeTest && (
        <div className="space-y-4">
          {/* Test Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07]">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                {activeTest.title}
                {retakeSubsetIds && (
                  <span className="ml-2 text-[11px] font-medium text-amber-500">(Missed Only)</span>
                )}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeTest.subject} · {visibleQuestions.length} questions · {activeTest.difficulty.toUpperCase()}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTimerActive((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono-tabular rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatClock(secondsLeft)} {timerActive ? "Pause" : "Start Timer"}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("print")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>
          </div>

          {/* Score Banner */}
          {graded && scoreSummary && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span>
                    Score: {scoreSummary.earned} / {scoreSummary.total} pts ({scoreSummary.percent}%)
                  </span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {scoreSummary.missed.length === 0
                    ? "Perfect run! You nailed every question."
                    : `${scoreSummary.missed.length} question${scoreSummary.missed.length === 1 ? "" : "s"} missed — review answers below or self-grade short answers.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {scoreSummary.missed.length > 0 && onAddMissedToFlashcards && (
                  <button
                    type="button"
                    onClick={handleTurnMissedIntoCards}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.15] bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 hover:bg-slate-50"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Turn Missed into Flashcards</span>
                  </button>
                )}
                {scoreSummary.missed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const ids = scoreSummary.missed.map((m) => m.id);
                      resetAttemptState(activeTest);
                      setRetakeSubsetIds(ids);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-950"
                    style={{ backgroundColor: accentColor }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retake Missed</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => resetAttemptState(activeTest)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200"
                >
                  Retake Full
                </button>
              </div>
            </div>
          )}

          {addedFlashcardsNotice && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              {addedFlashcardsNotice}
            </p>
          )}

          {/* Question List */}
          <div className="space-y-3.5">
            {visibleQuestions.map((q, idx) => {
              const correct = graded && isQuestionCorrect(q);
              return (
                <div
                  key={q.id}
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    graded
                      ? correct
                        ? "border-emerald-500/35 bg-emerald-500/[0.04]"
                        : "border-rose-500/35 bg-rose-500/[0.04]"
                      : "border-slate-200 dark:border-white/[0.07] bg-slate-50/60 dark:bg-white/[0.02]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                      <span className="font-mono-tabular text-slate-400 mr-1.5">{idx + 1}.</span>
                      {q.question}
                    </p>
                    <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                      {q.points} {q.points === 1 ? "pt" : "pts"}
                    </span>
                  </div>

                  {(q.type === "mcq" || q.type === "true_false") && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {q.options.map((opt, optIdx) => {
                        const picked = choiceAnswers[q.id] === optIdx;
                        const isAnswer = q.correctIndex === optIdx;
                        let styleCls =
                          "border-slate-200 dark:border-white/[0.09] bg-white dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25";
                        if (graded && isAnswer) {
                          styleCls =
                            "border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 font-medium";
                        } else if (graded && picked && !isAnswer) {
                          styleCls =
                            "border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200";
                        } else if (picked) {
                          styleCls =
                            "border-slate-900 dark:border-white bg-slate-900/10 dark:bg-white/10 text-slate-900 dark:text-white font-medium";
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={graded}
                            onClick={() =>
                              setChoiceAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center gap-2 ${styleCls}`}
                          >
                            <span className="font-mono-tabular text-[10px] opacity-70 shrink-0">
                              {q.type === "mcq" ? `${LETTERS[optIdx]})` : "•"}
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {q.type === "fill_blank" && (
                    <input
                      type="text"
                      disabled={graded}
                      value={textAnswers[q.id] || ""}
                      onChange={(e) =>
                        setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Type the missing word or phrase..."
                      className="w-full max-w-md px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white"
                    />
                  )}

                  {q.type === "short_answer" && (
                    <textarea
                      rows={3}
                      disabled={graded}
                      value={textAnswers[q.id] || ""}
                      onChange={(e) =>
                        setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Write your answer here..."
                      className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white resize-y"
                    />
                  )}

                  {graded && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] space-y-1.5 text-xs">
                      {(q.type === "fill_blank" || q.type === "short_answer") && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-emerald-700 dark:text-emerald-300">
                            <span className="font-semibold">Model answer: </span>
                            {q.answerText}
                          </p>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={isQuestionCorrect(q)}
                              onChange={(e) =>
                                setSelfGradeCredit((prev) => ({
                                  ...prev,
                                  [q.id]: e.target.checked,
                                }))
                              }
                            />
                            <span>Mark Correct (+{q.points} pts)</span>
                          </label>
                        </div>
                      )}
                      {q.explanation && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!graded && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSubmitTest}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 hover:opacity-90"
                style={{ backgroundColor: accentColor }}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Submit &amp; Grade Quiz</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* PRINT / EXPORT TAB */}
      {tab === "print" && activeTest && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07]">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-200">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAnswersInline}
                  onChange={(e) => setShowAnswersInline(e.target.checked)}
                />
                <span>Teacher Copy (show answers inline)</span>
              </label>
              {!showAnswersInline && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAnswerKeyPage}
                    onChange={(e) => setIncludeAnswerKeyPage(e.target.checked)}
                  />
                  <span>Include separate Answer Key page</span>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-950 hover:opacity-90"
                style={{ backgroundColor: accentColor }}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save as PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    formatTestAsText(activeTest, includeAnswerKeyPage || showAnswersInline),
                    `${sanitizeFileSlug(activeTest.title)}.txt`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.TXT</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    formatTestAsMarkdown(activeTest, includeAnswerKeyPage || showAnswersInline),
                    `${sanitizeFileSlug(activeTest.title)}.md`,
                    "text/markdown;charset=utf-8"
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>.MD</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyTest()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                {copiedNotice ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedNotice ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          {/* Crisp Paper Preview */}
          <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-white/[0.12] shadow-md max-h-[60vh] overflow-y-auto bg-white">
            <PrintableExamPaper
              test={activeTest}
              showAnswersInline={showAnswersInline}
              includeAnswerKeyPage={includeAnswerKeyPage}
              userName={userName}
            />
          </div>

          {/* Print Portal rendered directly under <body> for crisp chrome-free multi-page printing */}
          {printPortalActive &&
            typeof document !== "undefined" &&
            createPortal(
              <div className="cp-test-print-portal">
                <PrintableExamPaper
                  test={activeTest}
                  showAnswersInline={showAnswersInline}
                  includeAnswerKeyPage={includeAnswerKeyPage}
                  userName={userName}
                />
              </div>,
              document.body
            )}
        </div>
      )}

      {/* SAVED TESTS LIBRARY */}
      {tab === "library" && (
        <div className="space-y-3">
          {savedTests.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-white/[0.1] space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No saved tests yet
              </p>
              <p className="text-xs text-slate-500">
                Generate your first quiz from flashcards, review notes, or an upcoming exam.
              </p>
              <button
                type="button"
                onClick={() => setTab("create")}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-950"
                style={{ backgroundColor: accentColor }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Build Test</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/[0.06] rounded-xl border border-slate-200 dark:border-white/[0.07] overflow-hidden">
              {savedTests.map((t) => (
                <li
                  key={t.id}
                  className="p-3.5 bg-white dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {t.subject} · {t.questions.length} Qs · {t.totalPoints} pts · {t.difficulty.toUpperCase()}
                      {t.lastScore && (
                        <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-medium">
                          Last: {t.lastScore.percent}%
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTest(t);
                        resetAttemptState(t);
                        setTab("take");
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                    >
                      Take
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTest(t);
                        setTab("print");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${t.title}`}
                      onClick={() => {
                        onDeleteTest(t.id);
                        if (activeTest?.id === t.id) {
                          setActiveTest(savedTests.find((x) => x.id !== t.id) || null);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

interface AITestStudioModalProps extends TestStudioPanelProps {
  open: boolean;
  onClose: () => void;
}

export const AITestStudioModal: React.FC<AITestStudioModalProps> = ({
  open,
  onClose,
  ...panelProps
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Quiz and Printable Test Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col cp-glass-card rounded-2xl shadow-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden animate-panel-enter">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.07] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5" style={{ color: panelProps.textAccentColor }} />
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                AI Quiz &amp; Printable Test Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Build specialized tests from reviews, flashcards, notes, or exams — take online or print PDF
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Test Studio"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          <TestStudioPanel {...panelProps} compactHeader />
        </div>
      </div>
    </div>
  );
};
