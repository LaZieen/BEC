import type { StudySessionRecord, UnitProgressState, UnitSummary } from '@/types';

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTodayDateString(d?: Date): string {
  return formatLocalDate(d ?? new Date());
}

export function computeStreak(sessions: StudySessionRecord[]): number {
  if (sessions.length === 0) return 0;

  const activeDates = new Set<string>();
  for (const session of sessions) {
    if (session.studyDate) {
      activeDates.add(session.studyDate);
    }
  }

  if (activeDates.size === 0) return 0;

  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);

  const todayStr = formatLocalDate(cursor);
  if (!activeDates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
    const yesterdayStr = formatLocalDate(cursor);
    if (!activeDates.has(yesterdayStr)) {
      return 0;
    }
  }

  let streak = 0;
  while (activeDates.has(formatLocalDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function computeTodayCompletedItems(sessions: StudySessionRecord[]): number {
  const today = getLocalTodayDateString();
  let total = 0;
  for (const session of sessions) {
    if (session.studyDate === today) {
      total += session.itemsCompleted;
    }
  }
  return total;
}

export function computePracticeAccuracy(sessions: StudySessionRecord[]): number {
  let correct = 0;
  let total = 0;

  for (const session of sessions) {
    if (
      (session.mode === 'practice' || session.mode === 'review') &&
      session.totalCount > 0
    ) {
      correct += session.correctCount;
      total += session.totalCount;
    }
  }

  if (total === 0) return 0;
  return Math.round((correct / total) * 100);
}

export function findNextRecommendedUnit(
  units: UnitSummary[],
  unitProgress: Record<number, UnitProgressState>
): UnitSummary | null {
  if (units.length === 0) return null;

  const sorted = [...units].sort((a, b) => a.unitNumber - b.unitNumber);
  const next = sorted.find((unit) => {
    const p = unitProgress[unit.unitNumber];
    return !(p?.learnCompleted && p?.flashcardCompleted && p?.practiceCompleted);
  });

  return next ?? sorted[0] ?? null;
}
