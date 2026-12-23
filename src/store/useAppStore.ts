import { create } from 'zustand';
import type {
  AppStoreState,
  BackupSnapshot,
  ReadingFontSize,
  StudySessionRecord,
  ThemePreference,
  UnitProgressState,
  UserSettings,
  WordMemoryState,
} from '@/types';
import {
  clearStoredProgress,
  loadStoredSessions,
  loadStoredSettings,
  loadStoredUnitProgress,
  loadStoredWordMemory,
  saveStoredSessions,
  saveStoredSettings,
  saveStoredUnitProgress,
  saveStoredWordMemory,
} from '@/lib/idb';
import { computeNextLeitnerState } from '@/lib/leitner';
import { getLocalTodayDateString } from '@/lib/metrics';

const DEFAULT_SETTINGS: UserSettings = {
  theme: 'system',
  readingFontSize: 'md',
  dailyGoal: 20,
  ttsAccent: 'en-GB',
  ttsRate: 1.0,
  autoPlayAudio: false,
  defaultPracticeInput: 'bank',
  updatedAt: new Date(0).toISOString(),
};

let storageListenerAttached = false;

function toTimestamp(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function generateId(prefix = 'sess'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function applyThemeToDom(theme: ThemePreference, persistLocalStorage = true): void {
  if (typeof document === 'undefined') return;

  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head.appendChild(meta);
  }

  if (theme === 'light') {
    meta.content = 'light';
    if (persistLocalStorage) {
      try {
        window.localStorage.setItem('color-scheme', 'light');
      } catch {
        // Ignore storage errors
      }
    }
  } else if (theme === 'dark') {
    meta.content = 'dark';
    if (persistLocalStorage) {
      try {
        window.localStorage.setItem('color-scheme', 'dark');
      } catch {
        // Ignore storage errors
      }
    }
  } else {
    meta.content = 'light dark';
    if (persistLocalStorage) {
      try {
        window.localStorage.removeItem('color-scheme');
      } catch {
        // Ignore storage errors
      }
    }
  }
}

function applyReadingFontSizeToDom(size: ReadingFontSize): void {
  if (typeof document === 'undefined') return;
  const px = size === 'sm' ? '16px' : size === 'lg' ? '20px' : '18px';
  document.documentElement.style.setProperty('--reading-font-size', px);
}

function readStoredColorSchemeOverride(): ThemePreference | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('color-scheme');
    if (raw === 'light' || raw === 'dark') return raw;
    return null;
  } catch {
    return null;
  }
}

function mergeUnitProgressRecords(
  local: Record<number, UnitProgressState>,
  incoming: UnitProgressState[]
): Record<number, UnitProgressState> {
  const next: Record<number, UnitProgressState> = { ...local };
  for (const item of incoming) {
    if (!item || typeof item.unitNumber !== 'number') continue;
    const existing = next[item.unitNumber];
    if (!existing || toTimestamp(item.updatedAt) >= toTimestamp(existing.updatedAt)) {
      next[item.unitNumber] = item;
    }
  }
  return next;
}

function mergeWordMemoryRecords(
  local: Record<string, WordMemoryState>,
  incoming: WordMemoryState[]
): Record<string, WordMemoryState> {
  const next: Record<string, WordMemoryState> = { ...local };
  for (const item of incoming) {
    if (!item || typeof item.wordId !== 'string') continue;
    const existing = next[item.wordId];
    if (!existing || toTimestamp(item.updatedAt) >= toTimestamp(existing.updatedAt)) {
      next[item.wordId] = item;
    }
  }
  return next;
}

function mergeSessionsList(
  local: StudySessionRecord[],
  incoming: StudySessionRecord[]
): StudySessionRecord[] {
  const byId = new Map<string, StudySessionRecord>();
  for (const s of local) {
    if (s && s.id) byId.set(s.id, s);
  }
  for (const s of incoming) {
    if (s && s.id && !byId.has(s.id)) {
      byId.set(s.id, s);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => toTimestamp(a.createdAt) - toTimestamp(b.createdAt)
  );
}

function getOrCreateUnitProgress(
  map: Record<number, UnitProgressState>,
  unitNumber: number
): UnitProgressState {
  return (
    map[unitNumber] ?? {
      unitNumber,
      learnCompleted: false,
      flashcardCompleted: false,
      flashcardKnownCount: 0,
      flashcardTotalCount: 0,
      practiceCompleted: false,
      practiceBestAccuracy: 0,
      practiceAttempts: 0,
      updatedAt: new Date(0).toISOString(),
    }
  );
}

function attachCrossTabStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') return;
  storageListenerAttached = true;

  window.addEventListener('storage', (event) => {
    if (event.key !== 'color-scheme') return;

    const nextTheme: ThemePreference =
      event.newValue === 'light'
        ? 'light'
        : event.newValue === 'dark'
          ? 'dark'
          : 'system';

    applyThemeToDom(nextTheme, false);

    const current = useAppStore.getState().settings;
    if (current.theme !== nextTheme) {
      const updated: UserSettings = { ...current, theme: nextTheme };
      useAppStore.setState({ settings: updated });
      void saveStoredSettings(updated);
    }
  });
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  hydrated: false,
  settings: DEFAULT_SETTINGS,
  unitProgress: {},
  wordMemory: {},
  sessions: [],

  hydrate: async () => {
    attachCrossTabStorageListener();

    const [storedSettings, storedUnitProgress, storedWordMemory, storedSessions] =
      await Promise.all([
        loadStoredSettings(),
        loadStoredUnitProgress(),
        loadStoredWordMemory(),
        loadStoredSessions(),
      ]);

    const overrideTheme = readStoredColorSchemeOverride();
    const settings: UserSettings = {
      ...DEFAULT_SETTINGS,
      ...(storedSettings ?? {}),
      theme: storedSettings?.theme ?? overrideTheme ?? DEFAULT_SETTINGS.theme,
    };

    applyThemeToDom(settings.theme);
    applyReadingFontSizeToDom(settings.readingFontSize);

    set({
      hydrated: true,
      settings,
      unitProgress: storedUnitProgress ?? {},
      wordMemory: storedWordMemory ?? {},
      sessions: Array.isArray(storedSessions) ? storedSessions : [],
    });
  },

  updateSettings: async (patch) => {
    const prev = get().settings;
    const next: UserSettings = {
      ...prev,
      ...patch,
      updatedAt: patch.updatedAt ?? new Date().toISOString(),
    };

    if (patch.theme !== undefined) {
      applyThemeToDom(next.theme);
    }
    if (patch.readingFontSize !== undefined) {
      applyReadingFontSizeToDom(next.readingFontSize);
    }

    set({ settings: next });
    await saveStoredSettings(next);
  },

  markLearnCompleted: async (unitNumber) => {
    const now = new Date().toISOString();
    const prevMap = get().unitProgress;
    const prevUnit = getOrCreateUnitProgress(prevMap, unitNumber);

    const nextUnit: UnitProgressState = {
      ...prevUnit,
      learnCompleted: true,
      updatedAt: now,
    };

    const nextMap = { ...prevMap, [unitNumber]: nextUnit };
    set({ unitProgress: nextMap });
    await saveStoredUnitProgress(nextMap);

    if (!prevUnit.learnCompleted) {
      await get().recordStudySession({
        unitNumber,
        mode: 'learn',
        itemsCompleted: 1,
        correctCount: 1,
        totalCount: 1,
      });
    }
  },

  recordFlashcardResult: async (vocab, remembered) => {
    const prevMap = get().wordMemory;
    const nextWord = computeNextLeitnerState(prevMap[vocab.id], vocab, remembered);
    const nextMap = { ...prevMap, [vocab.id]: nextWord };

    set({ wordMemory: nextMap });
    await saveStoredWordMemory(nextMap);
  },

  completeFlashcardSession: async (unitNumber, knownCount, totalCount) => {
    const now = new Date().toISOString();
    const prevMap = get().unitProgress;
    const prevUnit = getOrCreateUnitProgress(prevMap, unitNumber);

    const nextUnit: UnitProgressState = {
      ...prevUnit,
      flashcardCompleted: true,
      flashcardKnownCount: Math.max(prevUnit.flashcardKnownCount, knownCount),
      flashcardTotalCount: Math.max(prevUnit.flashcardTotalCount, totalCount),
      updatedAt: now,
    };

    const nextMap = { ...prevMap, [unitNumber]: nextUnit };
    const session: StudySessionRecord = {
      id: generateId('fc'),
      unitNumber,
      mode: 'flashcard',
      itemsCompleted: totalCount,
      correctCount: knownCount,
      totalCount,
      studyDate: getLocalTodayDateString(),
      createdAt: now,
    };
    const nextSessions = [...get().sessions, session];

    set({ unitProgress: nextMap, sessions: nextSessions });
    await Promise.all([
      saveStoredUnitProgress(nextMap),
      saveStoredSessions(nextSessions),
    ]);
  },

  completePracticeSession: async (unitNumber, correctCount, totalCount) => {
    const now = new Date().toISOString();
    const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const prevMap = get().unitProgress;
    const prevUnit = getOrCreateUnitProgress(prevMap, unitNumber);

    const nextUnit: UnitProgressState = {
      ...prevUnit,
      practiceCompleted: true,
      practiceBestAccuracy: Math.max(prevUnit.practiceBestAccuracy, accuracy),
      practiceAttempts: prevUnit.practiceAttempts + 1,
      updatedAt: now,
    };

    const nextMap = { ...prevMap, [unitNumber]: nextUnit };
    const session: StudySessionRecord = {
      id: generateId('pr'),
      unitNumber,
      mode: 'practice',
      itemsCompleted: totalCount,
      correctCount,
      totalCount,
      studyDate: getLocalTodayDateString(),
      createdAt: now,
    };
    const nextSessions = [...get().sessions, session];

    set({ unitProgress: nextMap, sessions: nextSessions });
    await Promise.all([
      saveStoredUnitProgress(nextMap),
      saveStoredSessions(nextSessions),
    ]);
  },

  flagWordForgotten: async (vocab) => {
    const prevMap = get().wordMemory;
    const nextWord = computeNextLeitnerState(prevMap[vocab.id], vocab, false);
    const nextMap = { ...prevMap, [vocab.id]: nextWord };

    set({ wordMemory: nextMap });
    await saveStoredWordMemory(nextMap);
  },

  markWordMasteredManual: async (wordId) => {
    const prevMap = get().wordMemory;
    const existing = prevMap[wordId];
    if (!existing) return;

    const now = new Date().toISOString();
    const nextWord: WordMemoryState = {
      ...existing,
      box: 4,
      consecutiveCorrect: 3,
      nextReviewAt: null,
      lastReviewedAt: now,
      updatedAt: now,
    };

    const nextMap = { ...prevMap, [wordId]: nextWord };
    set({ wordMemory: nextMap });
    await saveStoredWordMemory(nextMap);
  },

  recordReviewAttempt: async (wordId, remembered) => {
    const prevMap = get().wordMemory;
    const existing = prevMap[wordId];
    if (!existing) return;

    const nextWord = computeNextLeitnerState(
      existing,
      {
        id: existing.wordId,
        term: existing.term,
        definition: existing.definition,
        viMeaning: existing.viMeaning,
        context: existing.context,
        unitNumber: existing.unitNumber,
      },
      remembered
    );

    const nextMap = { ...prevMap, [wordId]: nextWord };
    set({ wordMemory: nextMap });
    await saveStoredWordMemory(nextMap);
  },

  recordStudySession: async (sessionInput) => {
    const now = new Date().toISOString();
    const session: StudySessionRecord = {
      id: generateId(sessionInput.mode),
      ...sessionInput,
      studyDate: getLocalTodayDateString(),
      createdAt: now,
    };

    const nextSessions = [...get().sessions, session];
    set({ sessions: nextSessions });
    await saveStoredSessions(nextSessions);
  },

  exportBackupJson: () => {
    const state = get();
    const snapshot: BackupSnapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      unitProgress: state.unitProgress,
      wordMemory: state.wordMemory,
      sessions: state.sessions,
    };
    return JSON.stringify(snapshot, null, 2);
  },

  importBackupJson: async (rawJson) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return { ok: false, message: 'Tệp JSON không hợp lệ.' };
    }

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, message: 'Cấu trúc dữ liệu sao lưu không hợp lệ.' };
    }

    const candidate = parsed as Partial<BackupSnapshot>;
    if (
      candidate.version !== 1 ||
      !candidate.settings ||
      typeof candidate.settings !== 'object' ||
      !candidate.unitProgress ||
      typeof candidate.unitProgress !== 'object' ||
      !candidate.wordMemory ||
      typeof candidate.wordMemory !== 'object' ||
      !Array.isArray(candidate.sessions)
    ) {
      return { ok: false, message: 'Phiên bản hoặc định dạng bản sao lưu không được hỗ trợ.' };
    }

    const current = get();
    const restoredSettings: UserSettings = {
      ...DEFAULT_SETTINGS,
      theme: candidate.settings.theme ?? current.settings.theme,
      readingFontSize: candidate.settings.readingFontSize ?? current.settings.readingFontSize,
      dailyGoal: candidate.settings.dailyGoal ?? current.settings.dailyGoal,
      ttsAccent: candidate.settings.ttsAccent ?? current.settings.ttsAccent,
      ttsRate: candidate.settings.ttsRate ?? current.settings.ttsRate,
      autoPlayAudio: candidate.settings.autoPlayAudio ?? current.settings.autoPlayAudio,
      defaultPracticeInput:
        candidate.settings.defaultPracticeInput ?? current.settings.defaultPracticeInput,
      updatedAt: candidate.settings.updatedAt ?? new Date().toISOString(),
    };

    const restoredUnitProgress = mergeUnitProgressRecords(
      current.unitProgress,
      Object.values(candidate.unitProgress)
    );
    const restoredWordMemory = mergeWordMemoryRecords(
      current.wordMemory,
      Object.values(candidate.wordMemory)
    );
    const restoredSessions = mergeSessionsList(current.sessions, candidate.sessions);

    applyThemeToDom(restoredSettings.theme);
    applyReadingFontSizeToDom(restoredSettings.readingFontSize);

    set({
      settings: restoredSettings,
      unitProgress: restoredUnitProgress,
      wordMemory: restoredWordMemory,
      sessions: restoredSessions,
    });

    await Promise.all([
      saveStoredSettings(restoredSettings),
      saveStoredUnitProgress(restoredUnitProgress),
      saveStoredWordMemory(restoredWordMemory),
      saveStoredSessions(restoredSessions),
    ]);

    return {
      ok: true,
      message: `Đã khôi phục ${Object.keys(restoredUnitProgress).length} bài học và ${Object.keys(restoredWordMemory).length} từ vựng.`,
    };
  },

  resetAllProgress: async () => {
    const nextSettings: UserSettings = {
      ...get().settings,
      updatedAt: new Date().toISOString(),
    };

    set({
      settings: nextSettings,
      unitProgress: {},
      wordMemory: {},
      sessions: [],
    });

    await Promise.all([clearStoredProgress(), saveStoredSettings(nextSettings)]);
  },
}));
