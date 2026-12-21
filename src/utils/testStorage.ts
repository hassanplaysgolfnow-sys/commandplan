import { GeneratedTest, TestDifficulty, TestQuestion, TestQuestionType, TestSourceType } from "../types";

const STORAGE_PREFIX = "cp_generated_tests_v1_";

function sanitizeQuestion(raw: unknown, idx: number): TestQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const question = typeof o.question === "string" ? o.question.trim() : "";
  if (!question) return null;
  const rawType = typeof o.type === "string" ? o.type : "mcq";
  const type: TestQuestionType =
    rawType === "true_false" || rawType === "fill_blank" || rawType === "short_answer"
      ? rawType
      : "mcq";
  const options = Array.isArray(o.options)
    ? o.options.filter((x): x is string => typeof x === "string").map((s) => s.trim())
    : [];
  const correctIndex =
    typeof o.correctIndex === "number" && Number.isFinite(o.correctIndex) ? o.correctIndex : -1;
  const points =
    typeof o.points === "number" && Number.isFinite(o.points) && o.points > 0 ? o.points : 1;
  return {
    id: typeof o.id === "string" && o.id.trim() ? o.id.trim() : `q-${idx}`,
    type,
    section: typeof o.section === "string" && o.section.trim() ? o.section.trim() : "Questions",
    question,
    options,
    correctIndex,
    answerText: typeof o.answerText === "string" ? o.answerText.trim() : "",
    explanation: typeof o.explanation === "string" ? o.explanation.trim() : "",
    points,
  };
}

function sanitizeTest(raw: unknown): GeneratedTest | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id.trim() : "";
  const title = typeof o.title === "string" ? o.title.trim() : "";
  if (!id || !title) return null;
  const questions = Array.isArray(o.questions)
    ? o.questions
        .map((q, idx) => sanitizeQuestion(q, idx))
        .filter((q): q is TestQuestion => Boolean(q))
    : [];
  if (questions.length === 0) return null;

  const rawDiff = typeof o.difficulty === "string" ? o.difficulty : "medium";
  const difficulty: TestDifficulty =
    rawDiff === "easy" || rawDiff === "medium" || rawDiff === "hard" || rawDiff === "exam"
      ? rawDiff
      : "medium";
  const rawSrc = typeof o.sourceType === "string" ? o.sourceType : "custom";
  const sourceType: TestSourceType =
    rawSrc === "reviews" || rawSrc === "exam" || rawSrc === "notes" || rawSrc === "custom"
      ? rawSrc
      : "custom";

  const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
  const rawScore = o.lastScore as Record<string, unknown> | undefined;
  const lastScore =
    rawScore &&
    typeof rawScore.earned === "number" &&
    typeof rawScore.total === "number" &&
    typeof rawScore.percent === "number"
      ? {
          earned: rawScore.earned,
          total: rawScore.total,
          percent: rawScore.percent,
          takenAt: typeof rawScore.takenAt === "number" ? rawScore.takenAt : Date.now(),
        }
      : undefined;

  return {
    id,
    title,
    subject: typeof o.subject === "string" && o.subject.trim() ? o.subject.trim() : "General",
    instructions:
      typeof o.instructions === "string" && o.instructions.trim()
        ? o.instructions.trim()
        : "Answer each question carefully.",
    suggestedMinutes:
      typeof o.suggestedMinutes === "number" && Number.isFinite(o.suggestedMinutes)
        ? o.suggestedMinutes
        : Math.max(5, Math.round(questions.length * 1.5)),
    totalPoints,
    difficulty,
    sourceType,
    questions,
    createdAt: typeof o.createdAt === "number" ? o.createdAt : Date.now(),
    lastScore,
  };
}

export function loadGeneratedTests(userId: string): GeneratedTest[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeTest).filter((t): t is GeneratedTest => Boolean(t));
  } catch {
    return [];
  }
}

export function saveGeneratedTests(userId: string, tests: GeneratedTest[]): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(tests.slice(0, 50)));
  } catch {
    // Ignore quota errors
  }
}
