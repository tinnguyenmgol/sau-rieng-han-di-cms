// SQLite tích hợp sẵn trong Node (node:sqlite), không cần cài gói native.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Database, SqlValue } from '../core/types.ts';

export function sqliteDatabase(path: string): Database & { close(): void; raw: DatabaseSync } {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=NORMAL;');
  return {
    raw: db,
    async query<T>(sql: string, params: SqlValue[] = []) { return db.prepare(sql).all(...params).map((r) => ({ ...r })) as T[]; },
    async run(sql, params = []) { return { changes: Number(db.prepare(sql).run(...params).changes) }; },
    async batch(list) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const s of list) db.prepare(s.sql).run(...(s.params ?? []));
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    close() { db.close(); },
  };
}
