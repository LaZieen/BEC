CREATE TABLE IF NOT EXISTS sync_snapshots (
  key_hash TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  snapshot_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
