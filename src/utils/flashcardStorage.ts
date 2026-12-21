import { FlashcardDeck, SRSRating } from "../types";

const STORAGE_PREFIX = "cp_srs_decks_v1_";
const IDB_NAME = "commandplan-srs-db";
const IDB_VERSION = 1;
const IDB_STORE = "decks";

export const SRS_INTERVALS: Record<SRSRating, { label: string; sublabel: string; ms: number }> = {
  again: { label: "Again", sublabel: "1 min", ms: 60 * 1000 },
  good: { label: "Good", sublabel: "1 day", ms: 24 * 60 * 60 * 1000 },
  easy: { label: "Easy", sublabel: "4 days", ms: 4 * 24 * 60 * 60 * 1000 },
};

function sanitizeDeck(raw: unknown): FlashcardDeck | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id.trim() : "";
  const subject = typeof o.subject === "string" ? o.subject.trim() : "";
  if (!id || !subject) return null;
  const cards = Array.isArray(o.cards)
    ? o.cards
        .map((c) => {
          if (!c || typeof c !== "object") return null;
          const co = c as Record<string, unknown>;
          const cid = typeof co.id === "string" ? co.id.trim() : "";
          const front = typeof co.front === "string" ? co.front.trim() : "";
          const back = typeof co.back === "string" ? co.back.trim() : "";
          if (!cid || !front || !back) return null;
          return {
            id: cid,
            front,
            back,
            dueAt: typeof co.dueAt === "number" && Number.isFinite(co.dueAt) ? co.dueAt : 0,
            reps: typeof co.reps === "number" && Number.isFinite(co.reps) ? co.reps : 0,
            lastRating: (
              co.lastRating === "again" || co.lastRating === "good" || co.lastRating === "easy"
                ? co.lastRating
                : undefined
            ) as SRSRating | undefined,
            lastReviewedAt:
              typeof co.lastReviewedAt === "number" ? co.lastReviewedAt : undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
    : [];
  return {
    id,
    subject,
    cards,
    createdAt: typeof o.createdAt === "number" ? o.createdAt : Date.now(),
  };
}

export function loadFlashcardDecksLocal(userId: string): FlashcardDeck[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeDeck).filter((d): d is FlashcardDeck => Boolean(d));
  } catch {
    return [];
  }
}

export function saveFlashcardDecksLocal(userId: string, decks: FlashcardDeck[]): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(decks));
  } catch {
    // Ignore quota errors
  }
}

function openSrsDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadFlashcardDecksIDB(userId: string): Promise<FlashcardDeck[] | null> {
  const db = await openSrsDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(userId);
      req.onsuccess = () => {
        const val = req.result;
        if (!Array.isArray(val)) return resolve(null);
        resolve(val.map(sanitizeDeck).filter((d): d is FlashcardDeck => Boolean(d)));
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveFlashcardDecksIDB(
  userId: string,
  decks: FlashcardDeck[]
): Promise<void> {
  const db = await openSrsDB();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(decks, userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function countDueCards(decks: FlashcardDeck[], nowMs = Date.now()): number {
  let count = 0;
  for (const deck of decks) {
    for (const card of deck.cards) {
      if (!card.dueAt || card.dueAt <= nowMs) count++;
    }
  }
  return count;
}

export function computeDeckMasteryPct(deck: FlashcardDeck | undefined): number {
  if (!deck || deck.cards.length === 0) return 0;
  const mastered = deck.cards.filter(
    (c) => c.lastRating === "easy" || (c.lastRating === "good" && c.reps >= 1)
  ).length;
  return Math.round((mastered / deck.cards.length) * 100);
}
