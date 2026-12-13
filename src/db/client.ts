import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';

// The tracker's database. (The old game used questline.db; starting fresh means a new file.)
const DB_FILE = 'tracker.db';

const meta = openDatabaseSync('questline-meta.db');
meta.execSync('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');

// enableChangeListener lets Drizzle's useLiveQuery re-render screens on writes.
const sqlite = openDatabaseSync(DB_FILE, { enableChangeListener: true });
sqlite.execSync('PRAGMA journal_mode = WAL;');

export const db = drizzle(sqlite, { schema });
export type Db = typeof db;

/** Small key/value store outside the main database (widget snapshot, cached reports). */
export function readMeta(key: string): string | null {
  return meta.getFirstSync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key)?.value ?? null;
}

export function writeMeta(key: string, value: string) {
  meta.runSync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, value);
}
