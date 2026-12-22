import type { Actor, Database, Statement } from '../core/types.ts';
import { newId } from '../core/util.ts';

export const metaRepo = (db: Database) => ({
  all: async () => Object.fromEntries((await db.query<{ key: string; value: string }>('SELECT key,value FROM meta')).map((r) => [r.key, r.value])),
  get: async (key: string) => (await db.query<{ value: string }>('SELECT value FROM meta WHERE key=?', [key]))[0]?.value,
  setStmt: (key: string, value: string): Statement => ({ sql: 'INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', params: [key, value] }),
  set: (key: string, value: string) => db.run('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, value]),
});

export interface AuditRow { id: string; at: string; user_id: string | null; user_name: string | null; action: string; target_type: string | null; target_id: string | null; detail: string | null }
export const auditStmt = (at: string, actor: Actor | null, action: string, type = '', id = '', detail = ''): Statement => ({
  sql: 'INSERT INTO audit_log(id,at,user_id,user_name,action,target_type,target_id,detail) VALUES(?,?,?,?,?,?,?,?)',
  params: [newId(), at, actor?.id ?? null, actor?.name ?? 'Hệ thống', action, type, id, detail.slice(0, 500)],
});
export const auditRepo = (db: Database) => ({
  add: (...a: Parameters<typeof auditStmt>) => { const s = auditStmt(...a); return db.run(s.sql, s.params); },
  list: (limit: number, before = '9999') => db.query<AuditRow>('SELECT * FROM audit_log WHERE at<? ORDER BY at DESC LIMIT ?', [before, limit]),
  purge: (before: string) => db.run('DELETE FROM audit_log WHERE at<?', [before]),
});
