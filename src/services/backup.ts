import { AppError, type Actor, type AppDeps, type Database, type SqlValue, type Statement } from '../core/types.ts';
import { auditRepo, metaRepo } from '../repositories/misc.ts';
import { migrate, requireDb } from './system.ts';

/** Bảng nội dung. sessions và rate_limits không bao giờ nằm trong bản sao lưu. */
export const CONTENT_TABLES = ['meta', 'entries', 'slugs', 'revisions', 'media', 'news_sources', 'news_items', 'audit_log', 'content', 'stats'] as const;
type Row = Record<string, SqlValue>;
export interface Backup { format: 'handi-cms-backup'; version: 1; createdAt: string; includesUsers: boolean; tables: Record<string, Row[]> }

const columns = async (db: Database, table: string) => (await db.query<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map((c) => c.name);
async function readAll(db: Database, table: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let o = 0; ; o += 200) {
    const r = await db.query<Row>(`SELECT * FROM ${table} ORDER BY rowid LIMIT 200 OFFSET ${o}`);
    out.push(...r);
    if (r.length < 200) return out;
  }
}
const lit = (v: SqlValue) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/\0/g, '').replace(/'/g, "''")}'`);

export function backupService(deps: AppDeps) {
  const db = requireDb(deps);
  const self = {
    async exportJson(includeUsers = false): Promise<Backup> {
      const tables: Backup['tables'] = {};
      for (const t of [...CONTENT_TABLES, ...(includeUsers ? ['users'] : [])]) if ((await columns(db, t)).length) tables[t] = await readAll(db, t);
      // Bí mật (API key AI…) không bao giờ nằm trong bản sao lưu.
      if (tables.meta) tables.meta = tables.meta.filter((r) => !String(r.key).startsWith('secret:'));
      return { format: 'handi-cms-backup', version: 1, createdAt: deps.now().toISOString(), includesUsers: includeUsers, tables };
    },
    async exportSql(includeUsers = false): Promise<string> {
      const b = await self.exportJson(includeUsers);
      const out = [`-- Hân Di CMS, sao lưu lúc ${b.createdAt}`, includeUsers ? '-- CHÚ Ý: có chứa mật khẩu đã băm của nhân viên, hãy cất giữ cẩn thận.' : '-- Không chứa tài khoản nhân viên.'];
      for (const m of deps.migrations) out.push(`-- ${m.name}`, m.sql.trim());
      out.push('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);');
      for (const m of deps.migrations) out.push(`INSERT OR IGNORE INTO d1_migrations(name) VALUES(${lit(m.name)});`);
      for (const [t, rows] of Object.entries(b.tables)) for (const r of rows) out.push(`INSERT OR REPLACE INTO ${t}(${Object.keys(r).join(',')}) VALUES(${Object.values(r).map(lit).join(',')});`);
      return out.join('\n') + '\n';
    },
    /** Phục hồi trong một transaction: lỗi giữa chừng thì dữ liệu cũ còn nguyên. Tài khoản hiện có không bị xóa. */
    async restore(input: unknown, actor: Actor | null) {
      const b = input as Backup;
      if (b?.format !== 'handi-cms-backup' || b.version !== 1 || typeof b.tables !== 'object') throw new AppError(422, 'Đây không phải file sao lưu của CMS Hân Di.', 'validation');
      if (!Array.isArray(b.tables.entries) || !b.tables.entries.some((e) => e.id === 'home') || !b.tables.entries.some((e) => e.id === 'settings')) throw new AppError(422, 'File sao lưu thiếu dữ liệu trang chủ hoặc cài đặt.', 'validation');
      await migrate(deps);
      const stmts: Statement[] = [];
      const counts: Record<string, number> = {};
      for (const t of [...CONTENT_TABLES, 'users'] as string[]) {
        const rows = b.tables[t];
        if (!Array.isArray(rows)) continue;
        const cols = new Set(await columns(db, t));
        if (!cols.size) continue;
        const keep = t === 'users' || t === 'audit_log' || t === 'content' || t === 'stats';
        if (!keep) stmts.push({ sql: t === 'meta' ? "DELETE FROM meta WHERE key NOT LIKE 'secret:%'" : `DELETE FROM ${t}` });
        for (const r of rows) {
          if (t === 'meta' && String(r.key).startsWith('secret:')) continue;
          const keys = Object.keys(r).filter((k) => cols.has(k));
          if (t === 'entries') { JSON.parse(String(r.draft)); if (r.published) JSON.parse(String(r.published)); }
          if (keys.some((k) => r[k] !== null && !['string', 'number'].includes(typeof r[k]))) throw new AppError(422, `Dữ liệu bảng ${t} không hợp lệ.`, 'validation');
          stmts.push({ sql: `INSERT ${keep ? 'OR IGNORE' : 'OR REPLACE'} INTO ${t}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`, params: keys.map((k) => r[k]!) });
        }
        counts[t] = rows.length;
      }
      stmts.push(metaRepo(db).setStmt('seeded', '1'));
      await db.batch(stmts);
      await auditRepo(db).add(deps.now().toISOString(), actor, 'system.restore', 'system', '', `Bản sao lưu ngày ${b.createdAt}`);
      return counts;
    },
  };
  return self;
}
