import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { FlashcardDeck, SchoolClass, SRSFlashcard, SRSRating } from "../types";
import { computeDeckMasteryPct, SRS_INTERVALS } from "../utils/flashcardStorage";
import { generateId } from "../utils/time";

interface FlashcardsPanelProps {
  accentColor: string;
  textAccentColor: string;
  decks: FlashcardDeck[];
  classes: SchoolClass[];
  onSaveDeck: (deck: FlashcardDeck) => void;
  onDeleteDeck: (deckId: string) => void;
  onRateCard: (deckId: string, cardId: string, rating: SRSRating) => void;
  onAskTeacherForCards?: (subject: string) => void;
}

export const FlashcardsPanel: React.FC<FlashcardsPanelProps> = ({
  accentColor,
  textAccentColor,
  decks,
  classes,
  onSaveDeck,
  onDeleteDeck,
  onRateCard,
  onAskTeacherForCards,
}) => {
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(decks[0]?.id ?? null);
  const [newDeckSubject, setNewDeckSubject] = useState("");
  const [showNewDeck, setShowNewDeck] = useState(false);

  const [frontInput, setFrontInput] = useState("");
  const [backInput, setBackInput] = useState("");
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState("");

  const [studying, setStudying] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [studyIndex, setStudyIndex] = useState(0);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) ?? decks[0] ?? null,
    [decks, selectedDeckId]
  );

  useEffect(() => {
    if (!selectedDeckId && decks[0]) {
      setSelectedDeckId(decks[0].id);
    } else if (selectedDeckId && !decks.some((d) => d.id === selectedDeckId)) {
      setSelectedDeckId(decks[0]?.id ?? null);
      setStudying(false);
    }
  }, [decks, selectedDeckId]);

  const nowMs = Date.now();
  const dueCards = useMemo(() => {
    if (!activeDeck) return [];
    return activeDeck.cards.filter((c) => !c.dueAt || c.dueAt <= nowMs);
  }, [activeDeck, nowMs]);

  const studyQueue = studying ? (dueCards.length > 0 ? dueCards : activeDeck?.cards ?? []) : [];
  const currentCard: SRSFlashcard | undefined = studyQueue[studyIndex % Math.max(1, studyQueue.length)];

  useEffect(() => {
    if (!studying) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "Escape") {
        setStudying(false);
        setFlipped(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [studying]);

  const classSuggestions = useMemo(() => {
    const existing = new Set(decks.map((d) => d.subject.toLowerCase()));
    return Array.from(new Set(classes.map((c) => c.subject.trim()).filter(Boolean))).filter(
      (s) => !existing.has(s.toLowerCase())
    );
  }, [classes, decks]);

  const handleCreateDeck = (subjectRaw?: string) => {
    const subject = (subjectRaw ?? newDeckSubject).trim();
    if (!subject) return;
    const existing = decks.find((d) => d.subject.toLowerCase() === subject.toLowerCase());
    if (existing) {
      setSelectedDeckId(existing.id);
      setShowNewDeck(false);
      setNewDeckSubject("");
      return;
    }
    const created: FlashcardDeck = {
      id: generateId(),
      subject,
      cards: [],
      createdAt: Date.now(),
    };
    onSaveDeck(created);
    setSelectedDeckId(created.id);
    setNewDeckSubject("");
    setShowNewDeck(false);
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeck) return;

    if (bulkMode) {
      const lines = bulkText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const parsed: SRSFlashcard[] = [];
      for (const line of lines) {
        const sepIdx = line.includes("|") ? line.indexOf("|") : line.indexOf("\t");
        if (sepIdx <= 0) continue;
        const front = line.slice(0, sepIdx).trim();
        const back = line.slice(sepIdx + 1).trim();
        if (!front || !back) continue;
        parsed.push({ id: generateId(), front, back, dueAt: 0, reps: 0 });
      }
      if (parsed.length === 0) return;
      onSaveDeck({ ...activeDeck, cards: [...activeDeck.cards, ...parsed] });
      setBulkText("");
      return;
    }

    const front = frontInput.trim();
    const back = backInput.trim();
    if (!front || !back) return;
    const card: SRSFlashcard = { id: generateId(), front, back, dueAt: 0, reps: 0 };
    onSaveDeck({ ...activeDeck, cards: [...activeDeck.cards, card] });
    setFrontInput("");
    setBackInput("");
  };

  const handleDeleteCard = (cardId: string) => {
    if (!activeDeck) return;
    onSaveDeck({ ...activeDeck, cards: activeDeck.cards.filter((c) => c.id !== cardId) });
  };

  const handleRate = (rating: SRSRating) => {
    if (!activeDeck || !currentCard) return;
    onRateCard(activeDeck.id, currentCard.id, rating);
    setFlipped(false);
    setStudyIndex((i) => (studyQueue.length <= 1 ? 0 : i % (studyQueue.length - 1)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Active Recall Flashcards
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Spaced-repetition decks per class · Press Spacebar to flip while studying
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeDeck && onAskTeacherForCards && (
            <button
              type="button"
              onClick={() => onAskTeacherForCards(activeDeck.subject)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/20 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span>Generate with AI Teacher</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewDeck((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-950 transition-colors"
            style={{ backgroundColor: accentColor }}
          >
            {showNewDeck ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showNewDeck ? "Cancel" : "New Deck"}</span>
          </button>
        </div>
      </div>

      {showNewDeck && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newDeckSubject}
              onChange={(e) => setNewDeckSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleCreateDeck();
                }
              }}
              placeholder="Class or topic (e.g. Calculus II, AP Biology)"
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleCreateDeck()}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-950 shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              Create
            </button>
          </div>
          {classSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Quick add from timetable:</span>
              {classSuggestions.slice(0, 5).map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => handleCreateDeck(subj)}
                  className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-white/[0.1] hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  + {subj}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {decks.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-white/[0.1] space-y-3">
          <Layers className="w-7 h-7 mx-auto text-slate-400 dark:text-slate-500" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              No flashcard decks yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create a deck for a class or ask AI Teacher to turn notes straight into flashcards.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowNewDeck(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-950"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Deck</span>
            </button>
            {onAskTeacherForCards && (
              <button
                type="button"
                onClick={() => onAskTeacherForCards("General Study")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/20"
              >
                <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                <span>Ask AI Teacher</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Deck List */}
          <div className="lg:col-span-4 space-y-2">
            {decks.map((deck) => {
              const selected = activeDeck?.id === deck.id;
              const deckDue = deck.cards.filter((c) => !c.dueAt || c.dueAt <= nowMs).length;
              const mastery = computeDeckMasteryPct(deck);
              return (
                <div
                  key={deck.id}
                  onClick={() => {
                    setSelectedDeckId(deck.id);
                    setStudying(false);
                    setFlipped(false);
                    setStudyIndex(0);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedDeckId(deck.id);
                      setStudying(false);
                      setFlipped(false);
                    }
                  }}
                  className={`group p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? "bg-slate-100 dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.16]"
                      : "bg-slate-50/50 dark:bg-[#090d16]/50 border-slate-200 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/[0.12]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {deck.subject}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                        {deck.cards.length} cards · {deckDue} due · {mastery}% mastered
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${deck.subject} deck`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteDeck(deck.id);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-400 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 h-1 w-full rounded-full bg-slate-200 dark:bg-white/[0.07] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${mastery}%`, backgroundColor: accentColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Deck View */}
          {activeDeck && (
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                <div>
                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                    {activeDeck.subject}
                  </h4>
                  <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    {dueCards.length} due right now · {activeDeck.cards.length} total cards
                  </p>
                </div>
                {activeDeck.cards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudying((s) => !s);
                      setFlipped(false);
                      setStudyIndex(0);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-950 transition-colors"
                    style={{ backgroundColor: accentColor }}
                  >
                    {studying ? (
                      <>
                        <X className="w-3.5 h-3.5" />
                        <span>Exit Study</span>
                      </>
                    ) : (
                      <>
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>{dueCards.length > 0 ? `Study Due (${dueCards.length})` : "Review All"}</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {studying && currentCard ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    <span>
                      Card {(studyIndex % studyQueue.length) + 1} of {studyQueue.length}
                      {dueCards.length === 0 ? " (early review)" : ""}
                    </span>
                    <span>Click card or press Space to flip</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="w-full min-h-[210px] p-8 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16] hover:border-slate-300 dark:hover:border-white/[0.18] transition-all flex flex-col items-center justify-center text-center gap-3 cursor-pointer"
                  >
                    <span
                      className="text-[11px] font-medium uppercase tracking-wider"
                      style={{ color: flipped ? textAccentColor : undefined }}
                    >
                      {flipped ? "Answer" : "Prompt"}
                    </span>
                    <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-white leading-relaxed max-w-xl whitespace-pre-wrap">
                      {flipped ? currentCard.back : currentCard.front}
                    </p>
                  </button>

                  {flipped ? (
                    <div className="grid grid-cols-3 gap-2.5">
                      {(["again", "good", "easy"] as SRSRating[]).map((rating) => {
                        const meta = SRS_INTERVALS[rating];
                        const colorCls =
                          rating === "again"
                            ? "border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/35"
                            : rating === "good"
                              ? "border-sky-300 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/35"
                              : "border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/35";
                        return (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => handleRate(rating)}
                            className={`py-2.5 px-3 rounded-xl border text-center transition-colors ${colorCls}`}
                          >
                            <div className="text-xs font-semibold">{meta.label}</div>
                            <div className="text-[11px] font-mono-tabular opacity-80">
                              {meta.sublabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setStudyIndex((i) => (i - 1 + studyQueue.length) % studyQueue.length)
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] text-xs text-slate-600 dark:text-slate-300"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipped(true)}
                        className="px-4 py-1.5 rounded-lg text-xs font-semibold text-slate-950"
                        style={{ backgroundColor: accentColor }}
                      >
                        Show Answer
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudyIndex((i) => (i + 1) % studyQueue.length)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] text-xs text-slate-600 dark:text-slate-300"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Add Card Form */}
                  <form
                    onSubmit={handleAddCard}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        {bulkMode ? "Bulk paste (Front | Back per line)" : "Add flashcard"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBulkMode((v) => !v)}
                        className="text-[11px] font-medium hover:underline"
                        style={{ color: textAccentColor }}
                      >
                        {bulkMode ? "Single card" : "Bulk paste"}
                      </button>
                    </div>

                    {bulkMode ? (
                      <textarea
                        rows={4}
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        placeholder={`What is the derivative of sin(x)? | cos(x)\nATP stands for? | Adenosine triphosphate`}
                        className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 focus:outline-none"
                      />
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={frontInput}
                          onChange={(e) => setFrontInput(e.target.value)}
                          placeholder="Front (question or term)"
                          className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={backInput}
                          onChange={(e) => setBackInput(e.target.value)}
                          placeholder="Back (answer or definition)"
                          className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-950"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{bulkMode ? "Import Cards" : "Add Card"}</span>
                      </button>
                    </div>
                  </form>

                  {/* Card List */}
                  {activeDeck.cards.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                      No cards in this deck yet. Add one above or generate them with AI Teacher.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-white/[0.06] border-y border-slate-200 dark:border-white/[0.06]">
                      {activeDeck.cards.map((card) => {
                        const isDue = !card.dueAt || card.dueAt <= nowMs;
                        return (
                          <div
                            key={card.id}
                            className="group py-3 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-4 flex-1 text-xs">
                              <p className="font-medium text-slate-900 dark:text-slate-100 break-words">
                                {card.front}
                              </p>
                              <p className="text-slate-600 dark:text-slate-400 break-words">
                                {card.back}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[11px] font-mono-tabular ${
                                  isDue
                                    ? "text-amber-500"
                                    : "text-emerald-500 inline-flex items-center gap-0.5"
                                }`}
                              >
                                {isDue ? (
                                  "Due"
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Scheduled</span>
                                  </>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteCard(card.id)}
                                aria-label="Delete card"
                                className="p-1 text-slate-400 hover:text-rose-400 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
