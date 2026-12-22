import type { Database, SqlValue } from '../core/types.ts';

interface D1Stmt { bind(...v: unknown[]): D1Stmt; all<T>(): Promise<{ results: T[] }>; run(): Promise<{ meta: { changes: number } }> }
export interface D1Like { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<unknown> }

export function d1Database(d1: D1Like): Database {
  const stmt = (sql: string, params: SqlValue[] = []) => (params.length ? d1.prepare(sql).bind(...params) : d1.prepare(sql));
  return {
    async query<T>(sql: string, params?: SqlValue[]) { return (await stmt(sql, params).all<T>()).results; },
    async run(sql, params) { return { changes: (await stmt(sql, params).run()).meta.changes }; },
    async batch(list) { if (list.length) await d1.batch(list.map((s) => stmt(s.sql, s.params))); },
  };
}
