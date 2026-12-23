import type { VocabItem, WordMemoryState } from '@/types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeNextLeitnerState(
  prev: WordMemoryState | undefined,
  vocab: Pick<VocabItem, 'id' | 'term' | 'definition' | 'viMeaning' | 'context' | 'unitNumber'>,
  remembered: boolean
): WordMemoryState {
  const nowDate = new Date();
  const now = nowDate.toISOString();

  const base = {
    wordId: vocab.id,
    term: vocab.term,
    definition: vocab.definition || prev?.definition || '',
    viMeaning: vocab.viMeaning || prev?.viMeaning || '',
    context: vocab.context || prev?.context || '',
    unitNumber: vocab.unitNumber,
    lastReviewedAt: now,
    updatedAt: now,
  };

  if (!remembered) {
    return {
      ...base,
      box: 1,
      forgottenCount: (prev?.forgottenCount ?? 0) + 1,
      consecutiveCorrect: 0,
      nextReviewAt: now,
    };
  }

  // Remembered path
  if (!prev || prev.box === 0 || prev.box === 4) {
    return {
      ...base,
      box: 4,
      forgottenCount: prev?.forgottenCount ?? 0,
      consecutiveCorrect: (prev?.consecutiveCorrect ?? 0) + 1,
      nextReviewAt: null,
    };
  }

  if (prev.box === 1) {
    return {
      ...base,
      box: 2,
      forgottenCount: prev.forgottenCount,
      consecutiveCorrect: 1,
      nextReviewAt: new Date(nowDate.getTime() + 1 * DAY_MS).toISOString(),
    };
  }

  if (prev.box === 2) {
    return {
      ...base,
      box: 3,
      forgottenCount: prev.forgottenCount,
      consecutiveCorrect: 2,
      nextReviewAt: new Date(nowDate.getTime() + 3 * DAY_MS).toISOString(),
    };
  }

  // prev.box === 3 -> graduate to Mastered (box 4)
  return {
    ...base,
    box: 4,
    forgottenCount: prev.forgottenCount,
    consecutiveCorrect: 3,
    nextReviewAt: null,
  };
}

export function isWordInForgottenVault(w: WordMemoryState): boolean {
  return w.box >= 1 && w.box <= 3;
}

export function isWordDueForReview(w: WordMemoryState, now?: Date): boolean {
  if (!isWordInForgottenVault(w)) return false;
  if (!w.nextReviewAt) return true;
  const reference = (now ?? new Date()).getTime();
  return new Date(w.nextReviewAt).getTime() <= reference;
}
