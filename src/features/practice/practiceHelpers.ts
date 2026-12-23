import { normalizeAnswerText } from '@/lib/grading';
import { buildVocabMatchPatterns } from '@/features/learn/vocabMatcher';
import type { PracticeQuestion, UnitDetail, VocabItem } from '@/types';

export interface PracticeQueueItem {
  key: string;
  question: PracticeQuestion;
  isRetry: boolean;
}

/**
 * Flatten all exercises inside a unit into a sequential stepper queue.
 */
export function buildInitialPracticeQueue(unit: UnitDetail): PracticeQueueItem[] {
  const queue: PracticeQueueItem[] = [];
  for (const ex of unit.exercises) {
    for (const q of ex.questions) {
      queue.push({
        key: `${q.id}-initial`,
        question: q,
        isRetry: false,
      });
    }
  }
  return queue;
}

/**
 * Check whether the prompt has an order-insensitive pair like "_____ and _____".
 */
export function allowsReversedPairOrder(question: PracticeQuestion): boolean {
  if (question.expectedSlots.length !== 2) return false;
  if (question.swapOrderOk) return true;
  if (/_{2,}\s*(?:and|or|,|\/)\s*_{2,}/i.test(question.prompt)) {
    return true;
  }
  // Common Cambridge prompts where two answers are listed comma-separated with no blanks or 1 group
  const blankCount = (question.prompt.match(/_{2,}/g) ?? []).length;
  if (blankCount === 0 && question.expectedSlots.length === 2 && question.kind === 'word_bank') {
    return true;
  }
  return false;
}

/**
 * Build expanded accepted answer strings for word-bank & typing checks.
 */
export function getAcceptedAnswersForQuestion(question: PracticeQuestion): string[] {
  const set = new Set<string>();

  for (const ans of question.acceptedAnswers) {
    if (ans.trim()) set.add(ans.trim());
  }
  if (question.displayAnswer.trim()) {
    set.add(question.displayAnswer.trim());
  }
  if (question.expectedSlots.length > 0) {
    const joinedComma = question.expectedSlots.join(', ');
    const joinedSpace = question.expectedSlots.join(' ');
    set.add(joinedComma);
    set.add(joinedSpace);

    if (allowsReversedPairOrder(question)) {
      const reversed = [...question.expectedSlots].reverse();
      set.add(reversed.join(', '));
      set.add(reversed.join(' '));
      set.add(reversed.join(' and '));
      set.add(question.expectedSlots.join(' and '));
    }
  }

  return Array.from(set);
}

/**
 * Compare selected word bank chips against a question's expected answer.
 */
export function checkWordBankAnswer(
  selectedChips: string[],
  question: PracticeQuestion
): boolean {
  if (selectedChips.length === 0) return false;

  const acceptedNormalized = new Set(
    getAcceptedAnswersForQuestion(question).map((a) => normalizeAnswerText(a))
  );

  const joinedComma = normalizeAnswerText(selectedChips.join(', '));
  const joinedSpace = normalizeAnswerText(selectedChips.join(' '));

  if (acceptedNormalized.has(joinedComma) || acceptedNormalized.has(joinedSpace)) {
    return true;
  }

  // Slot-by-slot check (exact order)
  if (selectedChips.length === question.expectedSlots.length) {
    const exactSlots = selectedChips.every(
      (chip, idx) => normalizeAnswerText(chip) === normalizeAnswerText(question.expectedSlots[idx])
    );
    if (exactSlots) return true;

    // Order-insensitive check for "_____ and _____" pairs
    if (allowsReversedPairOrder(question)) {
      const reversedSlots = [...selectedChips].reverse().every(
        (chip, idx) => normalizeAnswerText(chip) === normalizeAnswerText(question.expectedSlots[idx])
      );
      if (reversedSlots) return true;
    }
  }

  return false;
}

/**
 * Check a multiple-choice selection against accepted answers / displayAnswer.
 */
export function checkChoiceAnswer(
  selectedValue: string,
  question: PracticeQuestion
): boolean {
  const norm = normalizeAnswerText(selectedValue);
  if (!norm) return false;

  const accepted = getAcceptedAnswersForQuestion(question);
  return accepted.some((ans) => normalizeAnswerText(ans) === norm);
}

/**
 * Check table_fill answers (either via word-bank slot strings or typed cell inputs).
 */
export function checkTableFillAnswer(
  filledSlots: string[],
  question: PracticeQuestion
): boolean {
  if (question.expectedSlots.length === 0) return false;
  if (filledSlots.length !== question.expectedSlots.length) return false;
  return question.expectedSlots.every((expected, idx) => {
    const userVal = normalizeAnswerText(filledSlots[idx] ?? '');
    if (!userVal) return false;
    // Support slash alternatives stored in expected slot if any (e.g. "a / b")
    const alts = expected
      .split(/\s*\/\s*/)
      .map((s) => normalizeAnswerText(s))
      .filter(Boolean);
    return alts.includes(userVal);
  });
}

/**
 * Check ordering exercise sequence against question.correctOrder.
 */
export function checkOrderingAnswer(
  pickedItemIndices: number[],
  question: PracticeQuestion
): boolean {
  const items = question.orderingItems ?? [];
  const expected = question.correctOrder ?? [];
  if (expected.length === 0 || pickedItemIndices.length !== expected.length) return false;
  return expected.every(
    (expText, pos) =>
      normalizeAnswerText(items[pickedItemIndices[pos]] ?? '') === normalizeAnswerText(expText)
  );
}

/**
 * Check pair_match mapping (leftIdx -> rightIdx) by value so duplicate right labels still grade fairly.
 */
export function checkPairMatchAnswer(
  pairedMap: Record<number, number>,
  question: PracticeQuestion
): boolean {
  const pairs = question.matchPairs ?? [];
  const rights = question.shuffledRights ?? [];
  if (pairs.length === 0) return false;
  for (let lIdx = 0; lIdx < pairs.length; lIdx++) {
    const rIdx = pairedMap[lIdx];
    if (rIdx === undefined) return false;
    const chosenRight = normalizeAnswerText(rights[rIdx] ?? '');
    const expectedRight = normalizeAnswerText(pairs[lIdx].right);
    if (!chosenRight || chosenRight !== expectedRight) return false;
  }
  return true;
}

/**
 * Split a prompt on blanks ("_____" or 3+ underscores) so UI can render inline visual slot pills.
 * - Collapses adjacent whitespace-only blanks ("_____ _____") used in Cambridge OCR for a single multi-word expression.
 * - Appends a missing trailing blank when OCR truncated an end-of-line blank (e.g. "is _____ and" or "you are").
 */
/**
 * Split a prompt on blanks ("_____" or 3+ underscores) so UI can render inline visual slot pills.
 * - Collapses adjacent whitespace-only blanks ("_____ _____") used in Cambridge OCR for a single multi-word expression.
 * - Only appends a missing trailing blank when `allowTrailingBlank` is true (gap-completion exercises),
 *   never for Match / Replace / Choice / Self-check prompts (e.g. ending in an email address like `.fr`).
 */
export function splitPromptBlanks(
  prompt: string,
  expectedSlotCount = 1,
  allowTrailingBlank = false
): Array<{ type: 'text' | 'blank'; value: string; blankIndex?: number }> {
  let normalized = prompt
    .replace(/(_{3,})\s*(?:\.\s*){2,}/g, '$1 .')
    .replace(/(?:\.\s*){2,}(_{3,})/g, '$1')
    .replace(/(?:_{3,}\s+)+_{3,}/g, '_____');

  let existingBlanks = (normalized.match(/_{3,}/g) ?? []).length;
  if (existingBlanks === 0 && allowTrailingBlank && /\s+\.{3,}\s*$/.test(normalized)) {
    normalized = normalized.replace(/\s+\.{3,}\s*$/g, ' _____');
    existingBlanks = 1;
  }
  const trimmed = normalized.trimEnd();
  if (
    allowTrailingBlank &&
    expectedSlotCount > existingBlanks &&
    expectedSlotCount - existingBlanks === 1 &&
    trimmed.length > 0 &&
    !/[.?!'"”’)\]]$/.test(trimmed) &&
    !/\S+@\S+/.test(trimmed) &&
    !/…$/.test(trimmed) &&
    !/\(\d{1,2}\)/.test(trimmed)
  ) {
    normalized = `${trimmed} _____`;
  }

  const parts = normalized.split(/(_{3,})/g);
  const result: Array<{ type: 'text' | 'blank'; value: string; blankIndex?: number }> = [];
  let blankIdx = 0;

  for (const part of parts) {
    if (!part) continue;
    if (/^_{3,}$/.test(part)) {
      result.push({ type: 'blank', value: part, blankIndex: blankIdx++ });
    } else {
      result.push({ type: 'text', value: part });
    }
  }

  return result;
}

/**
 * Resolve VocabItems associated with a list of wrongly answered questions,
 * using explicit relatedVocabIds first and falling back to safe text matching
 * against expectedSlots / displayAnswer.
 */
export function collectSuggestedVocabFromWrongQuestions(
  wrongQuestions: PracticeQuestion[],
  vocabulary: VocabItem[]
): VocabItem[] {
  const byId = new Map(vocabulary.map((v) => [v.id, v]));
  const result = new Map<string, VocabItem>();

  for (const q of wrongQuestions) {
    let foundExplicit = false;
    for (const vid of q.relatedVocabIds) {
      const vocab = byId.get(vid);
      if (vocab) {
        result.set(vocab.id, vocab);
        foundExplicit = true;
      }
    }

    if (!foundExplicit) {
      const pairTerms = (q.matchPairs ?? []).map((p) => `${p.left} ${p.right}`);
      const targets = [
        ...q.expectedSlots,
        ...pairTerms,
        ...q.displayAnswer.split(/[,;/\n|]+/),
      ]
        .map((t) => normalizeAnswerText(t))
        .filter((t) => t.length >= 3);

      for (const vocab of vocabulary) {
        const patterns = buildVocabMatchPatterns(vocab.term).map((p) => normalizeAnswerText(p));
        if (patterns.some((p) => p.length >= 3 && targets.some((t) => t === p || t.includes(p) || p.includes(t)))) {
          result.set(vocab.id, vocab);
        }
      }
    }
  }

  return Array.from(result.values());
}
