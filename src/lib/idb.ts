import { del, get, set } from 'idb-keyval';
import type {
  StudySessionRecord,
  UnitProgressState,
  UserSettings,
  WordMemoryState,
} from '@/types';

export const STORAGE_KEYS = {
  settings: 'bizvocab:settings',
  unitProgress: 'bizvocab:unitProgress',
  wordMemory: 'bizvocab:wordMemory',
  sessions: 'bizvocab:sessions',
  syncCredentials: 'bizvocab:syncCredentials',
} as const;

export interface SyncCredentials {
  key: string;
  lastSyncedAt: string | null;
}

function readLocalFallback<T>(key: string): T | undefined {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return undefined;
    const raw = window.localStorage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function writeLocalFallback<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode security errors
  }
}

function removeLocalFallback(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const value = await get<T>(key);
    if (value !== undefined) return value;
    return readLocalFallback<T>(key);
  } catch {
    return readLocalFallback<T>(key);
  }
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    await set(key, value);
  } catch {
    writeLocalFallback(key, value);
  }
}

export async function idbDel(key: string): Promise<void> {
  try {
    await del(key);
  } catch {
    // Fallback removal handled below
  }
  removeLocalFallback(key);
}

export const loadStoredSettings = () => idbGet<UserSettings>(STORAGE_KEYS.settings);
export const saveStoredSettings = (settings: UserSettings) =>
  idbSet(STORAGE_KEYS.settings, settings);

export const loadStoredUnitProgress = () =>
  idbGet<Record<number, UnitProgressState>>(STORAGE_KEYS.unitProgress);
export const saveStoredUnitProgress = (unitProgress: Record<number, UnitProgressState>) =>
  idbSet(STORAGE_KEYS.unitProgress, unitProgress);

export const loadStoredWordMemory = () =>
  idbGet<Record<string, WordMemoryState>>(STORAGE_KEYS.wordMemory);
export const saveStoredWordMemory = (wordMemory: Record<string, WordMemoryState>) =>
  idbSet(STORAGE_KEYS.wordMemory, wordMemory);

export const loadStoredSessions = () =>
  idbGet<StudySessionRecord[]>(STORAGE_KEYS.sessions);
export const saveStoredSessions = (sessions: StudySessionRecord[]) =>
  idbSet(STORAGE_KEYS.sessions, sessions);

export const loadSyncCredentials = () =>
  idbGet<SyncCredentials>(STORAGE_KEYS.syncCredentials);
export const saveSyncCredentials = (credentials: SyncCredentials) =>
  idbSet(STORAGE_KEYS.syncCredentials, credentials);

export async function clearStoredProgress(): Promise<void> {
  await Promise.all([
    idbDel(STORAGE_KEYS.unitProgress),
    idbDel(STORAGE_KEYS.wordMemory),
    idbDel(STORAGE_KEYS.sessions),
  ]);
}
