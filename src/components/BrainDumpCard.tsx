import {
  CheckCircle2,
  Eraser,
  ImagePlus,
  Loader2,
  NotebookPen,
  RotateCw,
  Sparkles,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { Flashcard, ModeId, PhotoAttachment } from "../types";
import { parseAiErrorResponse } from "../utils/aiErrors";
import { dataUrlToBase64, extractClipboardImageFiles } from "../utils/photoStorage";
import { generateId } from "../utils/time";
import { PhotoPreviewStrip } from "./PhotoAttachmentUI";

interface BrainDumpCardProps {
  accentColor: string;
  textAccentColor: string;
  activeMode: ModeId;
  notes: string;
  onChangeNotes: (val: string) => void;
  flashcards: Flashcard[];
  onSaveFlashcards: (cards: Flashcard[]) => void;
  onAddTasks: (tasks: Array<{ title: string; priority: "High" | "Normal"; tag: string }>) => void;
  photos: PhotoAttachment[];
  onAttachPhotos: (files: File[]) => Promise<void>;
  onRemovePhoto: (photoId: string) => void;
}

export const BrainDumpCard: React.FC<BrainDumpCardProps> = ({
  accentColor,
  textAccentColor,
  activeMode,
  notes,
  onChangeNotes,
  flashcards,
  onSaveFlashcards,
  onAddTasks,
  photos,
  onAttachPhotos,
  onRemovePhoto,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultSummary, setResultSummary] = useState<string | null>(null);
  const [flippedMap, setFlippedMap] = useState<Record<string, boolean>>({});
  const [dragOver, setDragOver] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handlePaste = (e: React.ClipboardEvent) => {
    const files = extractClipboardImageFiles(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    void onAttachPhotos(files);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) {
      void onAttachPhotos(files);
    }
  };

  const handleSendToAI = async () => {
    if (!notes.trim() && photos.length === 0) {
      setErrorMsg("Write some notes or attach a photo first before sending to AI.");
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    setLoading(true);
    setErrorMsg(null);
    setResultSummary(null);

    try {
      const response = await fetch("/api/ai/brain-dump", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          notes,
          activeMode,
          images: photos.map((p) => ({
            mimeType: p.mimeType,
            base64: dataUrlToBase64(p.dataUrl),
          })),
        }),
      });
      if (!response.ok) {
        const msg = await parseAiErrorResponse(response, "Failed to process brain dump.");
        throw new Error(msg);
      }
      const data = await response.json();

      const extractedTasks: Array<{ title: string; priority: "High" | "Normal"; tag: string }> =
        Array.isArray(data.tasks)
          ? data.tasks.map((t: { title: string; priority: string; tag: string }) => ({
              title: t.title,
              priority: t.priority === "High" ? "High" : "Normal",
              tag: t.tag || "Notes",
            }))
          : [];

      const extractedCards: Flashcard[] = Array.isArray(data.flashcards)
        ? data.flashcards.map((c: { front: string; back: string }) => ({
            id: generateId(),
            front: c.front,
            back: c.back,
          }))
        : [];

      if (extractedTasks.length > 0) {
        onAddTasks(extractedTasks);
      }
      if (extractedCards.length > 0) {
        onSaveFlashcards([...extractedCards, ...flashcards].slice(0, 24));
      }

      if (extractedTasks.length === 0 && extractedCards.length === 0) {
        setResultSummary(
          data.summary || "No clear tasks or study terms were found — add more detail and try again."
        );
      } else {
        setResultSummary(
          `Added ${extractedTasks.length} task${extractedTasks.length === 1 ? "" : "s"} and created ${extractedCards.length} flashcard${extractedCards.length === 1 ? "" : "s"}.`
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        if (!timedOut) return;
        setErrorMsg("Request timed out after 15 seconds. Please try again.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Could not process brain dump.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Quick Brain Dump"
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`cp-glass-card cp-glass-hover rounded-xl p-5 sm:p-6 transition-colors ${
        dragOver ? "ring-2 ring-sky-400/70" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <NotebookPen className="w-5 h-5" style={{ color: textAccentColor }} />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Quick Brain Dump
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Auto-saving scratchpad · Press Ctrl+V to attach note photos &amp; convert with AI
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length > 0) void onAttachPhotos(files);
            e.target.value = "";
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16]/75 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-white/[0.2] transition-colors whitespace-nowrap"
          >
            <ImagePlus className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
            <span>Attach Photo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeNotes("");
              setResultSummary(null);
              setErrorMsg(null);
            }}
            disabled={!notes}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16]/75 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-white/[0.2] transition-colors whitespace-nowrap disabled:opacity-40"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={handleSendToAI}
            disabled={loading || (!notes.trim() && photos.length === 0)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-colors whitespace-nowrap disabled:opacity-50"
            style={{ backgroundColor: accentColor }}
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{loading ? "Converting..." : "Send to AI"}</span>
          </button>
        </div>
      </div>

      <textarea
        rows={4}
        value={notes}
        onChange={(e) => onChangeNotes(e.target.value)}
        placeholder="Jot down lecture thoughts, quick reminders, formulas, or press Ctrl+V to paste reference photos..."
        className="w-full px-3.5 py-3 text-sm rounded-xl bg-slate-50 dark:bg-[#090d16]/75 border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/30 resize-y"
      />

      {photos.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-2">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Attached Note Photos ({photos.length})
          </div>
          <PhotoPreviewStrip
            photos={photos}
            accentColor={accentColor}
            onRemove={onRemovePhoto}
          />
        </div>
      )}

      {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400 mt-2">{errorMsg}</p>}
      {resultSummary && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-2 inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{resultSummary}</span>
        </p>
      )}

      {flashcards.length > 0 && (
        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Generated Flashcards ({flashcards.length}) — click to flip
            </h3>
            <button
              type="button"
              onClick={() => onSaveFlashcards([])}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              Clear Flashcards
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {flashcards.map((card) => {
              const flipped = !!flippedMap[card.id];
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    setFlippedMap((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                  }
                  className="text-left p-3.5 rounded-xl bg-slate-50 dark:bg-[#090d16]/75 border border-slate-200 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/[0.2] transition-colors flex flex-col justify-between gap-2 min-h-[96px]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{flipped ? "Answer" : "Question"}</span>
                    <RotateCw className="w-3 h-3" />
                  </div>
                  <p className="text-xs text-slate-900 dark:text-slate-100 leading-relaxed">
                    {flipped ? card.back : card.front}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
