import { AppError, type Actor, type AppDeps, type Database, type Statement } from '../core/types.ts';
import { SEED, SEED_SOURCES } from '../core/seed.ts';
import { splitSql } from '../core/util.ts';
import { insertEntryStmt, revisionStmts } from '../repositories/entries.ts';
import { auditStmt, metaRepo } from '../repositories/misc.ts';
import { newsRepo } from '../repositories/news.ts';
import { slugStmts } from './content.ts';
import { newId } from '../core/util.ts';

export function requireDb(deps: AppDeps): Database {
  if (!deps.db) throw new AppError(503, 'Chưa kết nối cơ sở dữ liệu cho môi trường này.', 'no_database');
  return deps.db;
}

/** Cùng bảng theo dõi với `wrangler d1 migrations apply`, nên dùng cách nào cũng không chạy lặp. */
const TRACK = `CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)`;

export async function pendingMigrations(deps: AppDeps): Promise<string[]> {
  const db = requireDb(deps);
  const has = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'");
  const done = new Set(has.length ? (await db.query<{ name: string }>('SELECT name FROM d1_migrations')).map((r) => r.name) : []);
  return deps.migrations.filter((m) => !done.has(m.name)).map((m) => m.name);
}

export async function migrate(deps: AppDeps): Promise<string[]> {
  const db = requireDb(deps);
  const pending = new Set(await pendingMigrations(deps));
  await db.run(TRACK);
  for (const m of deps.migrations.filter((x) => pending.has(x.name))) {
    await db.batch([...splitSql(m.sql).map((sql) => ({ sql })), { sql: 'INSERT INTO d1_migrations(name) VALUES(?)', params: [m.name] }]);
  }
  return [...pending];
}

export const isSeeded = async (db: Database) => (await metaRepo(db).get('seeded')) === '1';

/** Nạp nội dung website hiện tại vào CMS ở trạng thái đã xuất bản. Không ghi đè dữ liệu đã có. */
export async function seed(deps: AppDeps, actor: Actor | null): Promise<boolean> {
  const db = requireDb(deps);
  if (await isSeeded(db)) return false;
  const now = deps.now().toISOString();
  const stmts: Statement[] = [];
  for (const s of SEED) {
    const data = JSON.stringify(s.data);
    stmts.push(insertEntryStmt({
      id: s.id, kind: s.kind, position: s.position, hidden: 0, draft: data, published: data, published_at: now, scheduled: null, scheduled_at: null,
      has_changes: 0, version: 1, created_at: now, updated_at: now, updated_by: actor?.name ?? null, deleted_at: null,
    }), ...slugStmts(s.kind, s.id, s.data, now), ...revisionStmts({
      id: newId(), entry_id: s.id, version: 1, action: 'seed', data, user_id: actor?.id ?? null, user_name: actor?.name ?? null, created_at: now,
    }));
  }
  for (const s of SEED_SOURCES) {
    stmts.push(newsRepo(db).upsertSourceStmt({ ...s, type: 'google', enabled: 1, auto_publish: 1, last_run_at: null, last_status: null, created_at: now }, false));
  }
  stmts.push(metaRepo(db).setStmt('seeded', '1'), auditStmt(now, actor, 'system.seed', 'system', '', ''));
  await db.batch(stmts);
  return true;
}
