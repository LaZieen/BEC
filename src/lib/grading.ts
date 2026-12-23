export interface GradeResult {
  status: 'exact' | 'near' | 'wrong';
  matchedAnswer: string;
  distance: number;
}

export function normalizeAnswerText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.,;:!?'"()\[\]\s]+/, '')
    .replace(/[.,;:!?'"()\[\]\s]+$/, '')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  // Ensure b is the shorter string for minimal memory usage
  let s1 = a;
  let s2 = b;
  if (s1.length < s2.length) {
    s1 = b;
    s2 = a;
  }

  let prev = new Array<number>(s2.length + 1);
  let curr = new Array<number>(s2.length + 1);

  for (let j = 0; j <= s2.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= s1.length; i += 1) {
    curr[0] = i;
    const ch1 = s1.charCodeAt(i - 1);
    for (let j = 1; j <= s2.length; j += 1) {
      const cost = ch1 === s2.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,      // deletion
        curr[j - 1] + 1,  // insertion
        prev[j - 1] + cost // substitution
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[s2.length];
}

export function gradeTypedAnswer(
  userInput: string,
  acceptedAnswers: string[],
  displayAnswer: string
): GradeResult {
  const normalizedInput = normalizeAnswerText(userInput);
  const candidates = [...acceptedAnswers, displayAnswer].filter(
    (item) => typeof item === 'string' && item.trim().length > 0
  );

  if (!normalizedInput) {
    return {
      status: 'wrong',
      matchedAnswer: displayAnswer,
      distance: normalizeAnswerText(displayAnswer).length,
    };
  }

  // Exact normalized match pass
  for (const rawCandidate of candidates) {
    const normalizedCandidate = normalizeAnswerText(rawCandidate);
    if (normalizedCandidate && normalizedInput === normalizedCandidate) {
      return {
        status: 'exact',
        matchedAnswer: displayAnswer || rawCandidate,
        distance: 0,
      };
    }
  }

  // Distance calculation pass for near-miss detection
  let minDistance = Number.POSITIVE_INFINITY;
  let bestNear: { answer: string; distance: number } | null = null;

  for (const rawCandidate of candidates) {
    const normalizedCandidate = normalizeAnswerText(rawCandidate);
    if (!normalizedCandidate) continue;

    const distance = levenshteinDistance(normalizedInput, normalizedCandidate);
    if (distance < minDistance) {
      minDistance = distance;
    }

    if (normalizedInput.length >= 5 && normalizedCandidate.length >= 5) {
      const allowedThreshold = normalizedCandidate.length >= 14 ? 2 : 1;
      if (distance <= allowedThreshold) {
        if (!bestNear || distance < bestNear.distance) {
          bestNear = { answer: displayAnswer || rawCandidate, distance };
        }
      }
    }
  }

  if (bestNear) {
    return {
      status: 'near',
      matchedAnswer: bestNear.answer,
      distance: bestNear.distance,
    };
  }

  return {
    status: 'wrong',
    matchedAnswer: displayAnswer,
    distance: Number.isFinite(minDistance) ? minDistance : normalizedInput.length,
  };
}
