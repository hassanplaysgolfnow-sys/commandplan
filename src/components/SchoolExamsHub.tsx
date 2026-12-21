import {
  AlertTriangle,
  BellPlus,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  GraduationCap,
  ImagePlus,
  Loader2,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { buildCalendarIcs, downloadIcsFile } from "../utils/icsExport";
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  ExamItem,
  Flashcard,
  FlashcardDeck,
  GeneratedTest,
  PhotoAttachment,
  ScheduleBlock,
  SchoolClass,
  SRSRating,
  StudyPlanItem,
  TaskItem,
} from "../types";
import { parseAiErrorResponse } from "../utils/aiErrors";
import { countDueCards } from "../utils/flashcardStorage";
import {
  dataUrlToBase64,
  extractClipboardImageFiles,
  fileToPhotoAttachment,
} from "../utils/photoStorage";
import { daysUntilDate, formatTime24To12, generateId, getTodayIso, normalizeDay } from "../utils/time";
import { FlashcardsPanel } from "./FlashcardsPanel";
import { PhotoPreviewStrip } from "./PhotoAttachmentUI";
import { TestStudioPanel } from "./TestStudioPanel";

interface PendingImportState {
  summary: string;
  classes: SchoolClass[];
  exams: ExamItem[];
  studyPlan: StudyPlanItem[];
  studyBlocks: ScheduleBlock[];
}

interface SchoolExamsHubProps {
  accentColor: string;
  textAccentColor: string;
  classes: SchoolClass[];
  exams: ExamItem[];
  studyPlan: StudyPlanItem[];
  schoolTasks: TaskItem[];
  onImportResults: (payload: {
    classes: SchoolClass[];
    exams: ExamItem[];
    studyPlan: StudyPlanItem[];
    studyBlocks: ScheduleBlock[];
  }) => void;
  onAddClass: (cls: SchoolClass) => void;
  onDeleteClass: (id: string) => void;
  onAddExam: (exam: ExamItem) => void;
  onDeleteExam: (id: string) => void;
  onToggleStudyItem: (id: string) => void;
  onDeleteStudyItem: (id: string) => void;
  onAddStudyItem: (item: StudyPlanItem) => void;
  onPushStudyToTasks: (item: StudyPlanItem) => void;
  onCreateClassReminder: (cls: SchoolClass) => void;
  onCreateExamReminder: (exam: ExamItem) => void;
  flashcardDecks?: FlashcardDeck[];
  onSaveFlashcardDeck?: (deck: FlashcardDeck) => void;
  onDeleteFlashcardDeck?: (deckId: string) => void;
  onRateFlashcard?: (deckId: string, cardId: string, rating: SRSRating) => void;
  onAskTeacherForCards?: (subject: string) => void;
  userName?: string;
  legacyFlashcards?: Flashcard[];
  brainDump?: string;
  savedTests?: GeneratedTest[];
  onSaveTest?: (test: GeneratedTest) => void;
  onDeleteTest?: (testId: string) => void;
  onAddMissedToFlashcards?: (
    subject: string,
    cards: Array<{ front: string; back: string }>
  ) => void;
  initialScheduleFile?: File | null;
  onConsumeInitialScheduleFile?: () => void;
}

const SAMPLE_TEXT = `Mon/Wed/Fri 09:00-10:15 AP Biology (Room 204)
Tue/Thu 10:30-12:00 Calculus II (Hall B)
Mon/Wed 13:30-14:45 World History (Room 112)
Upcoming Exams:
AP Biology Midterm - 2026-12-23 at 09:00 (Genetics, Cellular Respiration, Enzymes)
Calculus II Exam - 2026-12-28 at 10:30 (Integration by Parts, Series, Taylor Polynomials)
World History Essay Test - 2027-01-04 at 13:30 (Industrial Revolution, WWI)`;

export const SchoolExamsHub: React.FC<SchoolExamsHubProps> = ({
  accentColor,
  textAccentColor,
  classes,
  exams,
  studyPlan,
  schoolTasks,
  onImportResults,
  onAddClass,
  onDeleteClass,
  onAddExam,
  onDeleteExam,
  onToggleStudyItem,
  onDeleteStudyItem,
  onAddStudyItem,
  onPushStudyToTasks,
  onCreateClassReminder,
  onCreateExamReminder,
  flashcardDecks = [],
  onSaveFlashcardDeck,
  onDeleteFlashcardDeck,
  onRateFlashcard,
  onAskTeacherForCards,
  userName = "",
  legacyFlashcards = [],
  brainDump = "",
  savedTests = [],
  onSaveTest,
  onDeleteTest,
  onAddMissedToFlashcards,
  initialScheduleFile,
  onConsumeInitialScheduleFile,
}) => {
  const [studentLevel, setStudentLevel] = useState<"Middle School" | "High School" | "University">(
    "University"
  );
  const [rawText, setRawText] = useState("");
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    previewPhoto?: PhotoAttachment;
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImportState | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<
    "importer" | "timetable" | "exams" | "studyplan" | "flashcards" | "tests"
  >("importer");
  const dueCardsTotal = countDueCards(flashcardDecks);
  const [dayFilter, setDayFilter] = useState<DayOfWeek | "All">("All");

  const [clsDay, setClsDay] = useState<DayOfWeek>("Mon");
  const [clsStart, setClsStart] = useState("09:00");
  const [clsEnd, setClsEnd] = useState("10:00");
  const [clsSubject, setClsSubject] = useState("");
  const [clsRoom, setClsRoom] = useState("");

  const [exSubject, setExSubject] = useState("");
  const [exTitle, setExTitle] = useState("");
  const [exDate, setExDate] = useState(getTodayIso());
  const [exTime, setExTime] = useState("09:00");
  const [exLocation, setExLocation] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const processScheduleFile = async (file: File) => {
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      setErrorMsg("Please upload or paste an image (PNG, JPG, WebP) or PDF file.");
      return;
    }
    setErrorMsg(null);
    if (file.type.startsWith("image/")) {
      const photo = await fileToPhotoAttachment(
        file,
        "schedule-import",
        "schedule-import",
        "schedule-import"
      );
      setSelectedFile({
        name: photo.name,
        mimeType: photo.mimeType,
        base64: dataUrlToBase64(photo.dataUrl),
        previewPhoto: photo,
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      setSelectedFile({
        name: file.name,
        mimeType: file.type,
        base64,
      });
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!initialScheduleFile) return;
    setActiveSubTab("importer");
    void processScheduleFile(initialScheduleFile);
    onConsumeInitialScheduleFile?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScheduleFile]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processScheduleFile(file);
  };

  const handlePasteSchedule = (e: React.ClipboardEvent) => {
    const files = extractClipboardImageFiles(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    void processScheduleFile(files[0]);
  };

  const handleDropSchedule = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void processScheduleFile(file);
    }
  };

  const handleParseSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() && !selectedFile) {
      setErrorMsg("Upload a timetable/exam screenshot or PDF, or paste your schedule text first.");
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setImportSummary(null);

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    try {
      const response = await fetch("/api/ai/parse-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          rawText: rawText.trim(),
          fileBase64: selectedFile?.base64,
          mimeType: selectedFile?.mimeType,
          todayIso: getTodayIso(),
          studentLevel,
        }),
      });
      if (!response.ok) {
        const msg = await parseAiErrorResponse(response, "Failed to parse schedule.");
        throw new Error(msg);
      }
      const data = await response.json();

      const parsedClasses: SchoolClass[] = (data.classes || []).map(
        (c: {
          day: string;
          startTime: string;
          endTime: string;
          subject: string;
          roomOrNotes: string;
        }) => ({
          id: generateId(),
          day: normalizeDay(c.day),
          startTime: c.startTime || "09:00",
          endTime: c.endTime || "10:00",
          subject: c.subject || "Class",
          roomOrNotes: c.roomOrNotes || "",
          alertBeforeMinutes: 15,
        })
      );

      const parsedExams: ExamItem[] = (data.exams || []).map(
        (ex: {
          subject: string;
          examTitle: string;
          date: string;
          time: string;
          location: string;
          priorityTopics?: string[];
        }) => ({
          id: generateId(),
          subject: ex.subject || "Course",
          examTitle: ex.examTitle || "Exam",
          date: ex.date || getTodayIso(),
          time: ex.time || "",
          location: ex.location || "",
          priorityTopics: Array.isArray(ex.priorityTopics) ? ex.priorityTopics : [],
          alertEnabled: true,
        })
      );

      const parsedStudyPlan: StudyPlanItem[] = (data.studyChecklists || []).map(
        (item: { subject: string; title: string; priority: string; targetDate: string }) => ({
          id: generateId(),
          subject: item.subject || "Study",
          title: item.title || "Review notes",
          priority: item.priority === "High" ? "High" : "Normal",
          targetDate: item.targetDate || getTodayIso(),
          done: false,
        })
      );

      const parsedStudyBlocks: ScheduleBlock[] = (data.studyBlocks || []).map(
        (blk: {
          day: string;
          startTime: string;
          endTime: string;
          title: string;
          subject: string;
        }) => ({
          id: generateId(),
          day: normalizeDay(blk.day),
          startTime: blk.startTime || "16:00",
          endTime: blk.endTime || "17:00",
          title: blk.subject ? `${blk.subject}: ${blk.title}` : blk.title,
          color: "#a855f7",
          notifyOnStart: true,
          source: "ai-study",
        })
      );

      // Show editable Preview Table first before committing
      setPendingImport({
        summary:
          data.summary ||
          `Parsed ${parsedClasses.length} classes, ${parsedExams.length} exams, ${parsedStudyPlan.length} study checklist items, and ${parsedStudyBlocks.length} study blocks.`,
        classes: parsedClasses,
        exams: parsedExams,
        studyPlan: parsedStudyPlan,
        studyBlocks: parsedStudyBlocks,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError" && timedOut) {
        setErrorMsg("Schedule parsing timed out after 15 seconds. Please try again.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Could not parse schedule.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    onImportResults({
      classes: pendingImport.classes,
      exams: pendingImport.exams,
      studyPlan: pendingImport.studyPlan,
      studyBlocks: pendingImport.studyBlocks,
    });
    setImportSummary(
      `Imported ${pendingImport.classes.length} classes, ${pendingImport.exams.length} exams, ${pendingImport.studyPlan.length} study steps, and ${pendingImport.studyBlocks.length} study blocks.`
    );
    const hadExams = pendingImport.exams.length > 0;
    const hadClasses = pendingImport.classes.length > 0;
    setPendingImport(null);
    if (hadExams) {
      setActiveSubTab("exams");
    } else if (hadClasses) {
      setActiveSubTab("timetable");
    }
  };

  const handleManualAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsSubject.trim()) return;
    onAddClass({
      id: generateId(),
      day: clsDay,
      startTime: clsStart,
      endTime: clsEnd,
      subject: clsSubject.trim(),
      roomOrNotes: clsRoom.trim(),
      alertBeforeMinutes: null,
    });
    setClsSubject("");
    setClsRoom("");
  };

  const handleManualAddExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exSubject.trim() || !exDate) return;
    onAddExam({
      id: generateId(),
      subject: exSubject.trim(),
      examTitle: exTitle.trim() || "Exam",
      date: exDate,
      time: exTime,
      location: exLocation.trim(),
      priorityTopics: [],
      alertEnabled: false,
    });
    setExSubject("");
    setExTitle("");
    setExLocation("");
  };

  const sortedExams = [...exams].sort((a, b) => a.date.localeCompare(b.date));
  const filteredClasses = classes
    .filter((c) => dayFilter === "All" || c.day === dayFilter)
    .sort((a, b) => {
      const dayDiff = DAYS_OF_WEEK.indexOf(a.day) - DAYS_OF_WEEK.indexOf(b.day);
      return dayDiff !== 0 ? dayDiff : a.startTime.localeCompare(b.startTime);
    });

  return (
    <section
      aria-label="School & Exams Student Hub"
      className="cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 animate-panel-enter"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] shrink-0">
            <GraduationCap className="w-5 h-5" style={{ color: textAccentColor }} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              School &amp; Exams Student Hub
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Import timetables or exam schedules, verify in preview, and track exam readiness
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="no-print flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const ics = buildCalendarIcs({
                  calendarName: "CommandPlan School & Exams",
                  classes,
                  exams,
                  studyPlan,
                });
                downloadIcsFile("CommandPlan-School-Exams.ics", ics);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/20 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
              <span>Export .ics</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/20 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
              <span>Print / PDF</span>
            </button>
          </div>
          <div className="no-print flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] rounded-lg shrink-0">
            {(
              [
                { id: "importer", label: pendingImport ? "AI Importer (Preview)" : "AI Importer" },
                { id: "timetable", label: `Timetable (${classes.length})` },
                { id: "exams", label: `Exams (${exams.length})` },
                { id: "studyplan", label: `Study Plan (${studyPlan.length})` },
                {
                  id: "flashcards",
                  label: dueCardsTotal > 0 ? `Flashcards (${dueCardsTotal} due)` : "Flashcards",
                },
                {
                  id: "tests",
                  label: savedTests.length > 0 ? `Tests (${savedTests.length})` : "Tests & Quizzes",
                },
              ] as const
            ).map((tab) => {
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "text-slate-950 font-semibold"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                  style={active ? { backgroundColor: accentColor } : undefined}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {importSummary && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-700 dark:text-slate-200 flex items-center justify-between gap-3">
          <span>{importSummary}</span>
          <button
            type="button"
            onClick={() => setImportSummary(null)}
            aria-label="Dismiss summary"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeSubTab === "importer" && (
        <div className="space-y-5" onPaste={handlePasteSchedule}>
          <form onSubmit={handleParseSchedule} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Student level:
                </span>
                <div className="inline-flex p-1 bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] rounded-lg">
                  {(["Middle School", "High School", "University"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setStudentLevel(lvl)}
                      className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        studentLevel === lvl
                          ? "bg-white dark:bg-[#111827] text-slate-900 dark:text-white font-medium shadow-xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRawText(SAMPLE_TEXT)}
                className="text-xs font-medium underline underline-offset-4 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
              >
                Load Sample Timetable &amp; Exams
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDropSchedule}
                className={`lg:col-span-5 flex flex-col justify-between p-4 rounded-lg border border-dashed transition-colors ${
                  dragOver
                    ? "bg-sky-500/10 border-sky-400"
                    : "bg-slate-50 dark:bg-[#090d16]/75 border-slate-300 dark:border-white/[0.14]"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                    <FileUp className="w-4 h-4" style={{ color: textAccentColor }} />
                    <span>Upload or Paste Schedule Screenshot / PDF</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Press <kbd className="px-1 py-0.5 rounded bg-slate-200/80 dark:bg-white/[0.08] font-mono-tabular text-[10px]">Ctrl+V</kbd>, drag &amp; drop, or pick an image or syllabus PDF directly.
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="mt-4">
                  {selectedFile ? (
                    selectedFile.previewPhoto ? (
                      <div className="space-y-2">
                        <PhotoPreviewStrip
                          photos={[selectedFile.previewPhoto]}
                          accentColor={accentColor}
                          onRemove={() => {
                            setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = "";
                          }}
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {selectedFile.name} · Ready to parse
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-xs">
                        <span className="truncate text-slate-800 dark:text-slate-200">
                          {selectedFile.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = "";
                          }}
                          className="text-slate-400 hover:text-rose-500 shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <ImagePlus className="w-4 h-4" style={{ color: textAccentColor }} />
                      <span>Choose Image or PDF (or Ctrl+V)</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col">
                <label
                  htmlFor="schedule-raw-text"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Or paste raw class times, exam text, or Ctrl+V a timetable screenshot
                </label>
                <textarea
                  id="schedule-raw-text"
                  rows={5}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste class days/times (e.g. Mon/Wed 9:00-10:15 Chemistry Room 302) or press Ctrl+V with a copied timetable screenshot..."
                  className="w-full flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-[#090d16]/75 border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/25 resize-y"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium" role="alert">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap shrink-0 disabled:opacity-60"
                style={{ backgroundColor: accentColor }}
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{loading ? "Analyzing Schedule..." : "Parse & Preview Import"}</span>
              </button>
            </div>
          </form>

          {/* Editable Preview Table before final import */}
          {pendingImport && (
            <div className="pt-5 border-t border-slate-200 dark:border-white/[0.08] space-y-5 animate-panel-enter">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Review &amp; Edit Parsed Schedule Before Importing
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {pendingImport.summary}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPendingImport(null)}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Discard Preview
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmImport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap"
                    style={{ backgroundColor: accentColor }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      Confirm &amp; Import (
                      {pendingImport.classes.length +
                        pendingImport.exams.length +
                        pendingImport.studyPlan.length +
                        pendingImport.studyBlocks.length}{" "}
                      items)
                    </span>
                  </button>
                </div>
              </div>

              {pendingImport.classes.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Parsed Weekly Classes ({pendingImport.classes.length})
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-white/[0.08] rounded-lg">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 dark:bg-[#090d16] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                        <tr>
                          <th className="py-2 px-3 font-medium">Day</th>
                          <th className="py-2 px-3 font-medium">Start</th>
                          <th className="py-2 px-3 font-medium">End</th>
                          <th className="py-2 px-3 font-medium">Subject</th>
                          <th className="py-2 px-3 font-medium">Room / Notes</th>
                          <th className="py-2 px-2 text-right font-medium">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                        {pendingImport.classes.map((cls) => (
                          <tr key={cls.id} className="bg-white dark:bg-[#111827]">
                            <td className="p-2">
                              <select
                                value={cls.day}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          classes: prev.classes.map((c) =>
                                            c.id === cls.id
                                              ? { ...c, day: e.target.value as DayOfWeek }
                                              : c
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              >
                                {DAYS_OF_WEEK.map((d) => (
                                  <option key={d} value={d}>
                                    {d}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-2">
                              <input
                                type="time"
                                value={cls.startTime}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          classes: prev.classes.map((c) =>
                                            c.id === cls.id ? { ...c, startTime: e.target.value } : c
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-1 font-mono-tabular rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="time"
                                value={cls.endTime}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          classes: prev.classes.map((c) =>
                                            c.id === cls.id ? { ...c, endTime: e.target.value } : c
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-1 font-mono-tabular rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={cls.subject}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          classes: prev.classes.map((c) =>
                                            c.id === cls.id ? { ...c, subject: e.target.value } : c
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="w-full min-w-[130px] px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={cls.roomOrNotes}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          classes: prev.classes.map((c) =>
                                            c.id === cls.id ? { ...c, roomOrNotes: e.target.value } : c
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="w-full min-w-[110px] px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? { ...prev, classes: prev.classes.filter((c) => c.id !== cls.id) }
                                      : null
                                  )
                                }
                                aria-label={`Remove ${cls.subject}`}
                                className="p-1 text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {pendingImport.exams.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Parsed Upcoming Exams ({pendingImport.exams.length})
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-white/[0.08] rounded-lg">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 dark:bg-[#090d16] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                        <tr>
                          <th className="py-2 px-3 font-medium">Subject</th>
                          <th className="py-2 px-3 font-medium">Exam Title</th>
                          <th className="py-2 px-3 font-medium">Date</th>
                          <th className="py-2 px-3 font-medium">Time</th>
                          <th className="py-2 px-3 font-medium">Location</th>
                          <th className="py-2 px-2 text-right font-medium">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                        {pendingImport.exams.map((ex) => (
                          <tr key={ex.id} className="bg-white dark:bg-[#111827]">
                            <td className="p-2">
                              <input
                                type="text"
                                value={ex.subject}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          exams: prev.exams.map((item) =>
                                            item.id === ex.id ? { ...item, subject: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="w-full min-w-[110px] px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={ex.examTitle}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          exams: prev.exams.map((item) =>
                                            item.id === ex.id ? { ...item, examTitle: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="w-full min-w-[130px] px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="date"
                                value={ex.date}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          exams: prev.exams.map((item) =>
                                            item.id === ex.id ? { ...item, date: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-1 font-mono-tabular rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="time"
                                value={ex.time}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          exams: prev.exams.map((item) =>
                                            item.id === ex.id ? { ...item, time: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-1 font-mono-tabular rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={ex.location}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          exams: prev.exams.map((item) =>
                                            item.id === ex.id ? { ...item, location: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="w-full min-w-[90px] px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? { ...prev, exams: prev.exams.filter((item) => item.id !== ex.id) }
                                      : null
                                  )
                                }
                                aria-label={`Remove ${ex.examTitle}`}
                                className="p-1 text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {pendingImport.studyPlan.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Generated Study Steps ({pendingImport.studyPlan.length}) &amp; {pendingImport.studyBlocks.length} Study Blocks
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-white/[0.08] rounded-lg">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 dark:bg-[#090d16] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                        <tr>
                          <th className="py-2 px-3 font-medium">Subject</th>
                          <th className="py-2 px-3 font-medium">Revision Task</th>
                          <th className="py-2 px-3 font-medium">Target Date</th>
                          <th className="py-2 px-3 font-medium">Priority</th>
                          <th className="py-2 px-2 text-right font-medium">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                        {pendingImport.studyPlan.map((sp) => (
                          <tr key={sp.id} className="bg-white dark:bg-[#111827]">
                            <td className="p-2">
                              <input
                                type="text"
                                value={sp.subject}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          studyPlan: prev.studyPlan.map((item) =>
                                            item.id === sp.id ? { ...item, subject: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="w-full min-w-[100px] px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={sp.title}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          studyPlan: prev.studyPlan.map((item) =>
                                            item.id === sp.id ? { ...item, title: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="w-full min-w-[200px] px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="date"
                                value={sp.targetDate}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          studyPlan: prev.studyPlan.map((item) =>
                                            item.id === sp.id ? { ...item, targetDate: e.target.value } : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-1 font-mono-tabular rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              />
                            </td>
                            <td className="p-2">
                              <select
                                value={sp.priority}
                                onChange={(e) =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          studyPlan: prev.studyPlan.map((item) =>
                                            item.id === sp.id
                                              ? {
                                                  ...item,
                                                  priority: e.target.value === "High" ? "High" : "Normal",
                                                }
                                              : item
                                          ),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100"
                              >
                                <option value="Normal">Normal</option>
                                <option value="High">High</option>
                              </select>
                            </td>
                            <td className="p-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingImport((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          studyPlan: prev.studyPlan.filter((item) => item.id !== sp.id),
                                        }
                                      : null
                                  )
                                }
                                aria-label={`Remove ${sp.title}`}
                                className="p-1 text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeSubTab === "timetable" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] rounded-lg">
              {(["All", ...DAYS_OF_WEEK] as const).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setDayFilter(day)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    dayFilter === day
                      ? "bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleManualAddClass} className="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <select
              value={clsDay}
              onChange={(e) => setClsDay(e.target.value as DayOfWeek)}
              className="col-span-1 sm:col-span-2 px-2.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100"
            >
              {DAYS_OF_WEEK.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="time"
              value={clsStart}
              onChange={(e) => setClsStart(e.target.value)}
              className="col-span-1 sm:col-span-2 px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100"
            />
            <input
              type="time"
              value={clsEnd}
              onChange={(e) => setClsEnd(e.target.value)}
              className="col-span-1 sm:col-span-2 px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={clsSubject}
              onChange={(e) => setClsSubject(e.target.value)}
              placeholder="Subject name"
              className="col-span-1 sm:col-span-3 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <input
              type="text"
              value={clsRoom}
              onChange={(e) => setClsRoom(e.target.value)}
              placeholder="Room / Notes"
              className="col-span-1 sm:col-span-2 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="col-span-1 sm:col-span-1 inline-flex items-center justify-center px-3 py-2 text-xs font-semibold rounded-lg text-slate-950"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          {filteredClasses.length === 0 ? (
            <div className="py-7 text-center border-t border-slate-200 dark:border-white/[0.08] space-y-2.5">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No classes added yet. Scan a timetable screenshot or add your first class above.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab("importer")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>Open AI Timetable Importer</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/[0.06] border-t border-slate-200 dark:border-white/[0.08]">
              {filteredClasses.map((cls) => (
                <div key={cls.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {cls.subject}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 font-mono-tabular mt-0.5">
                      <span>{cls.day}</span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {formatTime24To12(cls.startTime)} – {formatTime24To12(cls.endTime)}
                      </span>
                      {cls.roomOrNotes && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-sans">{cls.roomOrNotes}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCreateClassReminder(cls)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                    >
                      <BellPlus className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                      <span>Remind 15m before</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClass(cls.id)}
                      aria-label={`Delete ${cls.subject}`}
                      className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === "exams" && (
        <div className="space-y-4">
          <form onSubmit={handleManualAddExam} className="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={exSubject}
              onChange={(e) => setExSubject(e.target.value)}
              placeholder="Subject (e.g. Chemistry)"
              className="col-span-1 sm:col-span-3 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <input
              type="text"
              value={exTitle}
              onChange={(e) => setExTitle(e.target.value)}
              placeholder="Exam title (e.g. Midterm)"
              className="col-span-1 sm:col-span-3 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <input
              type="date"
              value={exDate}
              onChange={(e) => setExDate(e.target.value)}
              className="col-span-1 sm:col-span-2 px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100"
            />
            <input
              type="time"
              value={exTime}
              onChange={(e) => setExTime(e.target.value)}
              className="col-span-1 sm:col-span-2 px-2.5 py-2 text-xs font-mono-tabular rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={exLocation}
              onChange={(e) => setExLocation(e.target.value)}
              placeholder="Room"
              className="col-span-1 sm:col-span-1 px-2.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="col-span-1 sm:col-span-1 inline-flex items-center justify-center px-3 py-2 text-xs font-semibold rounded-lg text-slate-950"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          {sortedExams.length === 0 ? (
            <div className="py-7 text-center border-t border-slate-200 dark:border-white/[0.08] space-y-2.5">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No exams tracked yet. Import your exam schedule or add an upcoming exam date above.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab("importer")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>Import Exam Schedule</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/[0.06] border-t border-slate-200 dark:border-white/[0.08]">
              {sortedExams.map((exam) => {
                const daysLeft = daysUntilDate(exam.date);
                const urgency =
                  daysLeft < 0
                    ? {
                        label: "Passed",
                        daysLabel: "Completed",
                        cls: "text-slate-500 dark:text-slate-400",
                        barColor: "#64748b",
                        Icon: CheckCircle2,
                      }
                    : daysLeft <= 3
                      ? {
                          label: "Urgent",
                          daysLabel: daysLeft === 0 ? "Exam Today" : `${daysLeft}d left`,
                          cls: "text-rose-600 dark:text-rose-400 font-semibold",
                          barColor: "#f43f5e",
                          Icon: AlertTriangle,
                        }
                      : daysLeft <= 7
                        ? {
                            label: "Coming Up",
                            daysLabel: `${daysLeft}d left`,
                            cls: "text-amber-600 dark:text-amber-400 font-semibold",
                            barColor: "#f59e0b",
                            Icon: Clock,
                          }
                        : {
                            label: "Safe",
                            daysLabel: `${daysLeft}d left`,
                            cls: "text-emerald-600 dark:text-emerald-400 font-medium",
                            barColor: "#22c55e",
                            Icon: ShieldCheck,
                          };

                const subjectNeedle = exam.subject.trim().toLowerCase();
                const linkedStudyItems = studyPlan.filter((sp) => {
                  const s = sp.subject.trim().toLowerCase();
                  return (
                    subjectNeedle.length > 0 &&
                    (s === subjectNeedle || s.includes(subjectNeedle) || subjectNeedle.includes(s))
                  );
                });
                const linkedChecklistTasks = schoolTasks.filter((t) => {
                  const tag = t.tag.trim().toLowerCase();
                  const title = t.title.trim().toLowerCase();
                  return (
                    subjectNeedle.length > 0 &&
                    (tag.includes(subjectNeedle) || title.includes(subjectNeedle))
                  );
                });

                const totalLinked = linkedStudyItems.length + linkedChecklistTasks.length;
                const doneLinked =
                  linkedStudyItems.filter((i) => i.done).length +
                  linkedChecklistTasks.filter((t) => t.done).length;
                const readinessPct =
                  totalLinked > 0 ? Math.round((doneLinked / totalLinked) * 100) : 0;
                const UrgencyIcon = urgency.Icon;

                return (
                  <div key={exam.id} className="py-4 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {exam.subject} — {exam.examTitle}
                          </span>
                          <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-mono-tabular ${urgency.cls}`}
                          >
                            <UrgencyIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {urgency.label} ({urgency.daysLabel})
                            </span>
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 font-mono-tabular mt-0.5">
                          <span>{exam.date}</span>
                          {exam.time && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{formatTime24To12(exam.time)}</span>
                            </>
                          )}
                          {exam.location && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-sans">{exam.location}</span>
                            </>
                          )}
                        </div>
                        {exam.priorityTopics.length > 0 && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                            Focus topics: {exam.priorityTopics.join(" · ")}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {totalLinked === 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onAddStudyItem({
                                id: generateId(),
                                subject: exam.subject,
                                title: `Review core topics for ${exam.examTitle}`,
                                priority: daysLeft <= 3 ? "High" : "Normal",
                                targetDate: exam.date,
                                done: false,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                            <span>Add Study Step</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onCreateExamReminder(exam)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                        >
                          <CalendarClock className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                          <span>Add Reminder</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteExam(exam.id)}
                          aria-label={`Delete ${exam.examTitle}`}
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Exam Readiness Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        <span>
                          Exam Readiness ·{" "}
                          {totalLinked > 0
                            ? `${doneLinked} of ${totalLinked} linked study tasks completed`
                            : "No linked study steps yet"}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {readinessPct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 dark:bg-[#090d16] rounded-full overflow-hidden">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${readinessPct}%`,
                            backgroundColor:
                              readinessPct === 100 && totalLinked > 0 ? "#22c55e" : urgency.barColor,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubTab === "studyplan" && (
        <div className="space-y-3">
          {studyPlan.length === 0 ? (
            <div className="py-7 text-center border-t border-slate-200 dark:border-white/[0.08] space-y-2.5">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No AI study checklist items yet. Import an exam schedule to generate backward-planned revision steps.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab("importer")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                <span>Generate Study Plan</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/[0.06] border-t border-slate-200 dark:border-white/[0.08]">
              {studyPlan.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => onToggleStudyItem(item.id)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-transform ${
                        item.done
                          ? "border-transparent text-slate-950 animate-check-pop"
                          : "border-slate-300 dark:border-slate-600 bg-white dark:bg-[#090d16]"
                      }`}
                      style={item.done ? { backgroundColor: accentColor } : undefined}
                    >
                      {item.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${
                          item.done
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                        <span className="font-sans">{item.subject}</span>
                        <span aria-hidden="true"> · </span>
                        <span
                          className={
                            item.priority === "High"
                              ? "text-rose-600 dark:text-rose-400 font-sans font-medium"
                              : "font-sans"
                          }
                        >
                          {item.priority}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>Target {item.targetDate}</span>
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPushStudyToTasks(item)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                    >
                      + Push to Checklist
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteStudyItem(item.id)}
                      aria-label={`Delete study step ${item.title}`}
                      className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeSubTab === "flashcards" && onSaveFlashcardDeck && onDeleteFlashcardDeck && onRateFlashcard && (
        <FlashcardsPanel
          accentColor={accentColor}
          textAccentColor={textAccentColor}
          decks={flashcardDecks}
          classes={classes}
          onSaveDeck={onSaveFlashcardDeck}
          onDeleteDeck={onDeleteFlashcardDeck}
          onRateCard={onRateFlashcard}
          onAskTeacherForCards={onAskTeacherForCards}
        />
      )}
      {activeSubTab === "tests" && onSaveTest && onDeleteTest && (
        <TestStudioPanel
          accentColor={accentColor}
          textAccentColor={textAccentColor}
          userName={userName}
          classes={classes}
          exams={exams}
          flashcardDecks={flashcardDecks}
          legacyFlashcards={legacyFlashcards}
          brainDump={brainDump}
          savedTests={savedTests}
          onSaveTest={onSaveTest}
          onDeleteTest={onDeleteTest}
          onAddMissedToFlashcards={onAddMissedToFlashcards}
        />
      )}
    </section>
  );
};
