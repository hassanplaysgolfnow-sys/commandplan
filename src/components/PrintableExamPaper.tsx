import React from "react";
import { GeneratedTest } from "../types";
import { groupQuestionsBySection } from "../utils/testFormatter";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

interface PrintableExamPaperProps {
  test: GeneratedTest;
  showAnswersInline?: boolean;
  includeAnswerKeyPage?: boolean;
  userName?: string;
}

export const PrintableExamPaper: React.FC<PrintableExamPaperProps> = ({
  test,
  showAnswersInline = false,
  includeAnswerKeyPage = true,
  userName = "",
}) => {
  const groups = groupQuestionsBySection(test.questions);

  return (
    <div className="bg-white text-slate-900 font-sans p-6 sm:p-8 leading-normal">
      {/* Exam Header Box */}
      <div className="border-b-2 border-slate-900 pb-4 mb-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
              {test.subject} · {test.difficulty.toUpperCase()} {showAnswersInline ? "· TEACHER COPY" : ""}
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5 leading-tight">
              {test.title}
            </h1>
          </div>
          <div className="text-right text-[11px] text-slate-700 shrink-0 font-mono-tabular">
            <div className="font-semibold text-slate-900">
              {test.totalPoints} {test.totalPoints === 1 ? "Point" : "Points"}
            </div>
            <div>{test.questions.length} Questions</div>
            <div>Time: {test.suggestedMinutes} min</div>
          </div>
        </div>

        {/* Name / Date / Score Row */}
        {!showAnswersInline && (
          <div className="grid grid-cols-12 gap-4 mt-4 pt-3 border-t border-slate-300 text-xs">
            <div className="col-span-6 flex items-end gap-1.5">
              <span className="font-semibold shrink-0">Name:</span>
              <span className="flex-1 border-b border-slate-700 pb-0.5 text-slate-600 min-h-[18px]">
                {userName ? userName : ""}
              </span>
            </div>
            <div className="col-span-3 flex items-end gap-1.5">
              <span className="font-semibold shrink-0">Date:</span>
              <span className="flex-1 border-b border-slate-700 min-h-[18px]" />
            </div>
            <div className="col-span-3 flex items-end gap-1.5">
              <span className="font-semibold shrink-0">Score:</span>
              <span className="flex-1 border-b border-slate-700 text-right pr-1 font-mono-tabular min-h-[18px]">
                / {test.totalPoints}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Instructions */}
      <div className="mb-5 px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-800">
        <span className="font-bold">Instructions: </span>
        {test.instructions}
      </div>

      {/* Questions Grouped by Section */}
      <div className="space-y-6">
        {groups.map((grp) => (
          <div key={grp.section} className="space-y-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-400 pb-1">
              {grp.section}
            </h2>

            <div className="space-y-4">
              {grp.items.map(({ question: q, index }) => (
                <div key={q.id} className="cp-print-avoid-break text-[13px] text-slate-900">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium leading-snug">
                      <span className="font-bold mr-1.5">{index + 1}.</span>
                      {q.question}
                    </p>
                    <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0 mt-0.5">
                      [{q.points} {q.points === 1 ? "pt" : "pts"}]
                    </span>
                  </div>

                  {q.type === "mcq" && (
                    <div className="mt-2 ml-5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = showAnswersInline && q.correctIndex === optIdx;
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-start gap-2 ${
                              isCorrect ? "font-bold text-emerald-800" : "text-slate-800"
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-full border shrink-0 flex items-center justify-center text-[9px] font-bold mt-0.5 ${
                                isCorrect
                                  ? "border-emerald-700 bg-emerald-100 text-emerald-900"
                                  : "border-slate-500 text-slate-700"
                              }`}
                            >
                              {LETTERS[optIdx] || optIdx + 1}
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.type === "true_false" && (
                    <div className="mt-2 ml-5 flex items-center gap-8 text-xs">
                      {["True", "False"].map((label, optIdx) => {
                        const isCorrect = showAnswersInline && q.correctIndex === optIdx;
                        return (
                          <span
                            key={label}
                            className={`inline-flex items-center gap-1.5 ${
                              isCorrect ? "font-bold text-emerald-800" : "text-slate-800"
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 border rounded-sm inline-flex items-center justify-center text-[10px] ${
                                isCorrect
                                  ? "border-emerald-700 bg-emerald-100 text-emerald-900"
                                  : "border-slate-500"
                              }`}
                            >
                              {isCorrect ? "✓" : ""}
                            </span>
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {q.type === "fill_blank" && (
                    <div className="mt-2.5 ml-5 text-xs">
                      {showAnswersInline ? (
                        <p className="font-bold text-emerald-800">Answer: {q.answerText}</p>
                      ) : (
                        <div className="flex items-end gap-2 max-w-sm">
                          <span className="text-slate-600 shrink-0">Answer:</span>
                          <span className="flex-1 border-b border-slate-600 min-h-[18px]" />
                        </div>
                      )}
                    </div>
                  )}

                  {q.type === "short_answer" && (
                    <div className="mt-2.5 ml-5 text-xs">
                      {showAnswersInline ? (
                        <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-950">
                          <span className="font-bold">Model Answer / Rubric: </span>
                          {q.answerText}
                        </div>
                      ) : (
                        <div className="space-y-5 pt-2">
                          <div className="border-b border-slate-400" />
                          <div className="border-b border-slate-400" />
                          <div className="border-b border-slate-400" />
                        </div>
                      )}
                    </div>
                  )}

                  {showAnswersInline && q.explanation && (
                    <p className="mt-1.5 ml-5 text-[11px] text-slate-600 italic">
                      Explanation: {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Separate Printable Answer Key Page */}
      {!showAnswersInline && includeAnswerKeyPage && (
        <div className="cp-print-page-break mt-10 pt-6 border-t-2 border-dashed border-slate-400">
          <div className="border-b-2 border-slate-900 pb-3 mb-4 flex items-baseline justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {test.subject} · Detachable Page
              </p>
              <h2 className="text-lg font-bold text-slate-900">
                Answer Key — {test.title}
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-slate-600">
              Total: {test.totalPoints} pts
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {test.questions.map((q, idx) => {
              const displayAnswer =
                q.type === "mcq" && q.correctIndex >= 0
                  ? `${LETTERS[q.correctIndex] || q.correctIndex + 1}) ${q.options[q.correctIndex] || q.answerText}`
                  : q.answerText;
              return (
                <div key={q.id} className="cp-print-avoid-break py-2.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-slate-900">
                      <span className="mr-1.5">{idx + 1}.</span>
                      <span className="text-emerald-800">{displayAnswer}</span>
                    </p>
                    <span className="font-mono-tabular text-slate-500 shrink-0">
                      {q.points} {q.points === 1 ? "pt" : "pts"}
                    </span>
                  </div>
                  {q.explanation && (
                    <p className="mt-0.5 ml-4 text-[11px] text-slate-600">{q.explanation}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-8 pt-3 border-t border-slate-200 text-[10px] text-slate-400 flex items-center justify-between">
        <span>CommandPlan Study Studio</span>
        <span>{test.subject} · {test.questions.length} Questions · {test.totalPoints} pts</span>
      </div>
    </div>
  );
};
