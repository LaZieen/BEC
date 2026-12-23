import type { BackupSnapshot } from '@/types';

export const SYNC_KEY_PATTERN = /^[a-f0-9]{48}$/i;

export function createSyncKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function syncSnapshot(
  key: string,
  snapshot: BackupSnapshot
): Promise<{ snapshot: BackupSnapshot; syncedAt: string }> {
  const response = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    credentials: 'same-origin',
    body: JSON.stringify({ key, snapshot }),
  });

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error('Phản hồi từ máy chủ đồng bộ không hợp lệ.');
  }

  if (!response.ok) {
    const message =
      typeof body === 'object' && body !== null && 'error' in body &&
      typeof body.error === 'string'
        ? body.error
        : `Đồng bộ thất bại (HTTP ${response.status}).`;
    throw new Error(message);
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !('snapshot' in body) ||
    typeof body.snapshot !== 'object' ||
    body.snapshot === null ||
    !('syncedAt' in body) ||
    typeof body.syncedAt !== 'string'
  ) {
    throw new Error('Dữ liệu đồng bộ trả về không đúng định dạng.');
  }

  return {
    snapshot: body.snapshot as BackupSnapshot,
    syncedAt: body.syncedAt,
  };
}
