import { GeneratedTest, TestQuestion } from "../types";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function groupQuestionsBySection(
  questions: TestQuestion[]
): Array<{ section: string; items: Array<{ question: TestQuestion; index: number }> }> {
  const groups: Array<{ section: string; items: Array<{ question: TestQuestion; index: number }> }> = [];
  const indexBySection = new Map<string, number>();

  questions.forEach((question, index) => {
    const sec = question.section || "Questions";
    const existing = indexBySection.get(sec);
    if (existing !== undefined) {
      groups[existing].items.push({ question, index });
    } else {
      indexBySection.set(sec, groups.length);
      groups.push({ section: sec, items: [{ question, index }] });
    }
  });

  return groups;
}

export function formatTestAsText(test: GeneratedTest, includeAnswerKey: boolean): string {
  const lines: string[] = [];
  lines.push(test.title.toUpperCase());
  lines.push("=".repeat(Math.min(60, Math.max(24, test.title.length))));
  lines.push(`Subject: ${test.subject}`);
  lines.push(
    `Difficulty: ${test.difficulty.toUpperCase()}  |  Time: ${test.suggestedMinutes} min  |  Total Points: ${test.totalPoints}`
  );
  lines.push("");
  lines.push("Name: ___________________________    Date: _______________    Score: _____ / " + test.totalPoints);
  lines.push("");
  lines.push(`Instructions: ${test.instructions}`);
  lines.push("");

  const groups = groupQuestionsBySection(test.questions);
  for (const grp of groups) {
    lines.push(`--- ${grp.section} ---`);
    lines.push("");
    for (const { question: q, index } of grp.items) {
      lines.push(`${index + 1}. ${q.question}  (${q.points} ${q.points === 1 ? "pt" : "pts"})`);
      if (q.type === "mcq") {
        q.options.forEach((opt, i) => {
          lines.push(`   [ ] ${LETTERS[i] || i + 1}) ${opt}`);
        });
      } else if (q.type === "true_false") {
        lines.push("   [ ] True     [ ] False");
      } else if (q.type === "fill_blank") {
        lines.push("   Answer: ______________________________________");
      } else {
        lines.push("   ____________________________________________________________________");
        lines.push("   ____________________________________________________________________");
        lines.push("   ____________________________________________________________________");
      }
      lines.push("");
    }
  }

  if (includeAnswerKey) {
    lines.push("");
    lines.push("ANSWER KEY & EXPLANATIONS");
    lines.push("=========================");
    lines.push("");
    test.questions.forEach((q, idx) => {
      const answerLabel =
        q.type === "mcq" && q.correctIndex >= 0
          ? `${LETTERS[q.correctIndex] || q.correctIndex + 1}) ${q.options[q.correctIndex] || q.answerText}`
          : q.answerText;
      lines.push(`${idx + 1}. ${answerLabel} (${q.points} ${q.points === 1 ? "pt" : "pts"})`);
      if (q.explanation) lines.push(`   Note: ${q.explanation}`);
      lines.push("");
    });
  }

  return lines.join("\n");
}

export function formatTestAsMarkdown(test: GeneratedTest, includeAnswerKey: boolean): string {
  const lines: string[] = [];
  lines.push(`# ${test.title}`);
  lines.push("");
  lines.push(
    `**Subject:** ${test.subject} · **Difficulty:** ${test.difficulty.toUpperCase()} · **Time:** ${test.suggestedMinutes} min · **Total Points:** ${test.totalPoints}`
  );
  lines.push("");
  lines.push(`**Name:** ________________________  **Date:** ____________  **Score:** ____ / ${test.totalPoints}`);
  lines.push("");
  lines.push(`> ${test.instructions}`);
  lines.push("");

  const groups = groupQuestionsBySection(test.questions);
  for (const grp of groups) {
    lines.push(`## ${grp.section}`);
    lines.push("");
    for (const { question: q, index } of grp.items) {
      lines.push(`**${index + 1}.** ${q.question} _(${q.points} ${q.points === 1 ? "pt" : "pts"})_`);
      if (q.type === "mcq") {
        q.options.forEach((opt, i) => {
          lines.push(`- [ ] **${LETTERS[i] || i + 1})** ${opt}`);
        });
      } else if (q.type === "true_false") {
        lines.push("- [ ] True");
        lines.push("- [ ] False");
      } else if (q.type === "fill_blank") {
        lines.push("");
        lines.push("Answer: ______________________________");
      } else {
        lines.push("");
        lines.push("______________________________________________________________________");
        lines.push("______________________________________________________________________");
      }
      lines.push("");
    }
  }

  if (includeAnswerKey) {
    lines.push("---");
    lines.push("");
    lines.push("## Answer Key & Explanations");
    lines.push("");
    test.questions.forEach((q, idx) => {
      const answerLabel =
        q.type === "mcq" && q.correctIndex >= 0
          ? `${LETTERS[q.correctIndex] || q.correctIndex + 1}) ${q.options[q.correctIndex] || q.answerText}`
          : q.answerText;
      lines.push(`**${idx + 1}.** ${answerLabel} _(${q.points} ${q.points === 1 ? "pt" : "pts"})_`);
      if (q.explanation) lines.push(`> ${q.explanation}`);
      lines.push("");
    });
  }

  return lines.join("\n");
}

export function sanitizeFileSlug(raw: string): string {
  return (raw || "commandplan-test")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "commandplan-test";
}

export function downloadTextFile(content: string, filename: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
