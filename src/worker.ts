import type {
  BackupSnapshot,
  StudySessionRecord,
  UnitProgressState,
  UserSettings,
  WordMemoryState,
} from './types';

interface D1Statement {
  bind(...values: Array<string | number>): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

interface SyncEnvironment {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: { prepare(query: string): D1Statement };
}

interface StoredSnapshot {
  revision: number;
  snapshot_json: string;
}

const MAX_BODY_BYTES = 1_000_000;
const MAX_WORDS = 2_500;
const MAX_SESSIONS = 5_000;
const SYNC_KEY_PATTERN = /^[a-f0-9]{48}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function timestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isSettings(value: unknown): value is UserSettings {
  if (!isRecord(value)) return false;
  return (
    (value.theme === 'system' || value.theme === 'light' || value.theme === 'dark') &&
    (value.readingFontSize === 'sm' ||
      value.readingFontSize === 'md' ||
      value.readingFontSize === 'lg') &&
    typeof value.dailyGoal === 'number' &&
    Number.isFinite(value.dailyGoal) &&
    value.dailyGoal >= 1 &&
    value.dailyGoal <= 500 &&
    (value.ttsAccent === 'en-GB' || value.ttsAccent === 'en-US') &&
    typeof value.ttsRate === 'number' &&
    Number.isFinite(value.ttsRate) &&
    (value.ttsRate === 0.8 || value.ttsRate === 1 || value.ttsRate === 1.15) &&
    typeof value.autoPlayAudio === 'boolean' &&
    (value.defaultPracticeInput === 'bank' || value.defaultPracticeInput === 'typing') &&
    isIsoTimestamp(value.updatedAt)
  );
}

function isUnitProgress(value: unknown): value is UnitProgressState {
  if (!isRecord(value)) return false;
  return (
    Number.isInteger(value.unitNumber) &&
    Number(value.unitNumber) >= 1 &&
    Number(value.unitNumber) <= 66 &&
    typeof value.learnCompleted === 'boolean' &&
    typeof value.flashcardCompleted === 'boolean' &&
    typeof value.flashcardKnownCount === 'number' &&
    Number.isInteger(value.flashcardKnownCount) &&
    value.flashcardKnownCount >= 0 &&
    typeof value.flashcardTotalCount === 'number' &&
    Number.isInteger(value.flashcardTotalCount) &&
    value.flashcardTotalCount >= 0 &&
    typeof value.practiceCompleted === 'boolean' &&
    typeof value.practiceBestAccuracy === 'number' &&
    Number.isFinite(value.practiceBestAccuracy) &&
    value.practiceBestAccuracy >= 0 &&
    value.practiceBestAccuracy <= 100 &&
    typeof value.practiceAttempts === 'number' &&
    Number.isInteger(value.practiceAttempts) &&
    value.practiceAttempts >= 0 &&
    isIsoTimestamp(value.updatedAt)
  );
}

function isWordMemory(value: unknown): value is WordMemoryState {
  if (!isRecord(value)) return false;
  return (
    typeof value.wordId === 'string' &&
    value.wordId.length > 0 &&
    value.wordId.length <= 120 &&
    typeof value.term === 'string' &&
    value.term.length <= 500 &&
    typeof value.definition === 'string' &&
    value.definition.length <= 5_000 &&
    (value.viMeaning === undefined ||
      (typeof value.viMeaning === 'string' && value.viMeaning.length <= 5_000)) &&
    typeof value.context === 'string' &&
    value.context.length <= 10_000 &&
    typeof value.unitNumber === 'number' &&
    Number.isInteger(value.unitNumber) &&
    value.unitNumber >= 1 &&
    value.unitNumber <= 66 &&
    typeof value.box === 'number' &&
    Number.isInteger(value.box) &&
    value.box >= 0 &&
    value.box <= 4 &&
    typeof value.forgottenCount === 'number' &&
    Number.isInteger(value.forgottenCount) &&
    value.forgottenCount >= 0 &&
    typeof value.consecutiveCorrect === 'number' &&
    Number.isInteger(value.consecutiveCorrect) &&
    value.consecutiveCorrect >= 0 &&
    (value.nextReviewAt === null || isIsoTimestamp(value.nextReviewAt)) &&
    (value.lastReviewedAt === null || isIsoTimestamp(value.lastReviewedAt)) &&
    isIsoTimestamp(value.updatedAt)
  );
}

function isStudySession(value: unknown): value is StudySessionRecord {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= 120 &&
    (value.unitNumber === null ||
      (typeof value.unitNumber === 'number' &&
        Number.isInteger(value.unitNumber) &&
        value.unitNumber >= 1 &&
        value.unitNumber <= 66)) &&
    (value.mode === 'learn' ||
      value.mode === 'flashcard' ||
      value.mode === 'practice' ||
      value.mode === 'review') &&
    typeof value.itemsCompleted === 'number' &&
    Number.isFinite(value.itemsCompleted) &&
    value.itemsCompleted >= 0 &&
    typeof value.correctCount === 'number' &&
    Number.isFinite(value.correctCount) &&
    value.correctCount >= 0 &&
    typeof value.totalCount === 'number' &&
    Number.isFinite(value.totalCount) &&
    value.totalCount >= value.correctCount &&
    typeof value.studyDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.studyDate) &&
    isIsoTimestamp(value.createdAt)
  );
}

function isSnapshot(value: unknown): value is BackupSnapshot {
  if (!isRecord(value) || value.version !== 1 || !isIsoTimestamp(value.exportedAt)) {
    return false;
  }
  if (
    !isSettings(value.settings) ||
    !isRecord(value.unitProgress) ||
    !isRecord(value.wordMemory) ||
    !Array.isArray(value.sessions) ||
    value.sessions.length > MAX_SESSIONS
  ) {
    return false;
  }

  const unitEntries = Object.entries(value.unitProgress);
  const wordEntries = Object.entries(value.wordMemory);
  if (unitEntries.length > 66 || wordEntries.length > MAX_WORDS) return false;
  if (
    unitEntries.some(
      ([unitNumber, item]) =>
        !/^\d+$/.test(unitNumber) ||
        !isUnitProgress(item) ||
        Number(unitNumber) !== item.unitNumber
    ) ||
    wordEntries.some(
      ([wordId, item]) =>
        wordId.length > 120 || !isWordMemory(item) || wordId !== item.wordId
    ) ||
    value.sessions.some((item) => !isStudySession(item))
  ) {
    return false;
  }

  return true;
}

export function mergeSnapshots(
  local: BackupSnapshot,
  remote: BackupSnapshot,
  syncedAt = new Date().toISOString()
): BackupSnapshot {
  const sessions = new Map<string, StudySessionRecord>();
  for (const session of [...local.sessions, ...remote.sessions]) {
    const current = sessions.get(session.id);
    if (!current || timestamp(session.createdAt) >= timestamp(current.createdAt)) {
      sessions.set(session.id, session);
    }
  }

  const mergedSessions = [...sessions.values()]
    .sort((a, b) => timestamp(a.createdAt) - timestamp(b.createdAt))
    .slice(-MAX_SESSIONS);
  const unitProgress: Record<number, UnitProgressState> = { ...local.unitProgress };
  for (const [unitNumber, incoming] of Object.entries(remote.unitProgress)) {
    const key = Number(unitNumber);
    const current = unitProgress[key];
    if (!current) {
      unitProgress[key] = incoming;
      continue;
    }

    const latestUpdate =
      timestamp(incoming.updatedAt) >= timestamp(current.updatedAt) ? incoming : current;
    const practiceSessionCount = mergedSessions.filter(
      (session) => session.unitNumber === key && session.mode === 'practice'
    ).length;
    unitProgress[key] = {
      unitNumber: key,
      learnCompleted: current.learnCompleted || incoming.learnCompleted,
      flashcardCompleted: current.flashcardCompleted || incoming.flashcardCompleted,
      flashcardKnownCount: Math.max(current.flashcardKnownCount, incoming.flashcardKnownCount),
      flashcardTotalCount: Math.max(current.flashcardTotalCount, incoming.flashcardTotalCount),
      practiceCompleted: current.practiceCompleted || incoming.practiceCompleted,
      practiceBestAccuracy: Math.max(
        current.practiceBestAccuracy,
        incoming.practiceBestAccuracy
      ),
      practiceAttempts: Math.max(
        current.practiceAttempts,
        incoming.practiceAttempts,
        practiceSessionCount
      ),
      updatedAt: latestUpdate.updatedAt,
    };
  }

  const wordMemory: Record<string, WordMemoryState> = { ...local.wordMemory };
  for (const [wordId, incoming] of Object.entries(remote.wordMemory)) {
    const current = wordMemory[wordId];
    if (!current || timestamp(incoming.updatedAt) >= timestamp(current.updatedAt)) {
      wordMemory[wordId] = incoming;
    }
  }

  return {
    version: 1,
    exportedAt: syncedAt,
    settings:
      timestamp(remote.settings.updatedAt) >= timestamp(local.settings.updatedAt)
        ? remote.settings
        : local.settings,
    unitProgress,
    wordMemory,
    sessions: mergedSessions,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function hashSyncKey(key: string): Promise<string> {
  const bytes = new TextEncoder().encode(key.toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function readSnapshot(
  db: SyncEnvironment['DB'],
  keyHash: string
): Promise<StoredSnapshot | null> {
  const row = await db
    .prepare('SELECT revision, snapshot_json FROM sync_snapshots WHERE key_hash = ?')
    .bind(keyHash)
    .first<StoredSnapshot>();
  return row;
}

async function writeMergedSnapshot(
  db: SyncEnvironment['DB'],
  keyHash: string,
  localSnapshot: BackupSnapshot
): Promise<BackupSnapshot | null> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const current = await readSnapshot(db, keyHash);
    const now = new Date().toISOString();
    const merged = current
      ? mergeSnapshots(localSnapshot, JSON.parse(current.snapshot_json) as BackupSnapshot, now)
      : { ...localSnapshot, exportedAt: now };
    const serialized = JSON.stringify(merged);

    const result = current
      ? await db
          .prepare(
            'UPDATE sync_snapshots SET revision = revision + 1, snapshot_json = ?, updated_at = ? WHERE key_hash = ? AND revision = ?'
          )
          .bind(serialized, now, keyHash, current.revision)
          .run()
      : await db
          .prepare(
            'INSERT OR IGNORE INTO sync_snapshots (key_hash, revision, snapshot_json, updated_at) VALUES (?, 1, ?, ?)'
          )
          .bind(keyHash, serialized, now)
          .run();

    if (!result.success) {
      throw new Error('D1 did not accept the sync snapshot write.');
    }
    if (result.meta?.changes === 1) return merged;
  }
  return null;
}

async function handleSyncRequest(request: Request, env: SyncEnvironment): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  if (!request.headers.get('Content-Type')?.toLowerCase().includes('application/json')) {
    return jsonResponse({ error: 'Expected application/json.' }, 415);
  }

  const contentLength = Number(request.headers.get('Content-Length') ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Sync data is too large.' }, 413);
  }

  const bodyText = await request.text();
  if (new TextEncoder().encode(bodyText).byteLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Sync data is too large.' }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  if (!isRecord(body) || typeof body.key !== 'string' || !SYNC_KEY_PATTERN.test(body.key)) {
    return jsonResponse({ error: 'Sync key is invalid.' }, 400);
  }
  if (!isSnapshot(body.snapshot)) {
    return jsonResponse({ error: 'Sync data has an invalid format.' }, 400);
  }

  try {
    const keyHash = await hashSyncKey(body.key);
    const snapshot = await writeMergedSnapshot(env.DB, keyHash, body.snapshot);
    if (!snapshot) {
      return jsonResponse(
        { error: 'Sync conflict. Please wait a moment and try again.' },
        409
      );
    }
    return jsonResponse({ snapshot, syncedAt: snapshot.exportedAt });
  } catch (error) {
    console.error('Manual sync request failed.', error);
    return jsonResponse({ error: 'Sync storage is unavailable. Try again later.' }, 503);
  }
}

export default {
  async fetch(request: Request, env: SyncEnvironment): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/sync') {
      return handleSyncRequest(request, env);
    }
    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'API route not found.' }, 404);
    }
    return env.ASSETS.fetch(request);
  },
};
