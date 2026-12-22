import type { Database, Statement } from '../core/types.ts';

export interface SourceRow { id: string; name: string; lang: string; category: number; type: 'google' | 'rss'; query: string; enabled: number; auto_publish: number; last_run_at: string | null; last_status: string | null; created_at: string }
export interface NewsRow { id: string; lang: string; title: string; title_key: string; url: string; source: string; category: number; date: string; status: 'pending' | 'published' | 'rejected'; origin: string; created_at: string }

export const newsRepo = (db: Database) => ({
  sources: () => db.query<SourceRow>('SELECT * FROM news_sources ORDER BY lang DESC, category, created_at'),
  source: async (id: string) => (await db.query<SourceRow>('SELECT * FROM news_sources WHERE id=?', [id]))[0],
  upsertSourceStmt: (s: SourceRow, overwrite = true): Statement => ({
    sql: `INSERT INTO news_sources(id,name,lang,category,type,query,enabled,auto_publish,last_run_at,last_status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO ${overwrite ? 'UPDATE SET name=excluded.name,lang=excluded.lang,category=excluded.category,type=excluded.type,query=excluded.query,enabled=excluded.enabled,auto_publish=excluded.auto_publish' : 'NOTHING'}`,
    params: [s.id, s.name, s.lang, s.category, s.type, s.query, s.enabled, s.auto_publish, s.last_run_at, s.last_status, s.created_at],
  }),
  deleteSource: (id: string) => db.run('DELETE FROM news_sources WHERE id=?', [id]),
  markRun: (id: string, at: string, status: string) => db.run('UPDATE news_sources SET last_run_at=?,last_status=? WHERE id=?', [at, status.slice(0, 200), id]),
  insertStmt: (n: NewsRow): Statement => ({
    sql: 'INSERT INTO news_items(id,lang,title,title_key,url,source,category,date,status,origin,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
    params: [n.id, n.lang, n.title, n.title_key, n.url, n.source, n.category, n.date, n.status, n.origin, n.created_at],
  }),
  count: async () => (await db.query<{ n: number }>('SELECT COUNT(*) n FROM news_items'))[0]!.n,
  published: (lang: string, limit: number) => db.query<NewsRow>("SELECT * FROM news_items WHERE lang=? AND status='published' ORDER BY date DESC LIMIT ?", [lang, limit]),
  list: (f: { lang?: string; status?: string; q?: string }, limit: number, offset: number) => db.query<NewsRow>(
    `SELECT * FROM news_items WHERE (?='' OR lang=?) AND (?='' OR status=?) AND (?='' OR instr(lower(title||' '||source),lower(?))>0) ORDER BY date DESC LIMIT ? OFFSET ?`,
    [f.lang ?? '', f.lang ?? '', f.status ?? '', f.status ?? '', f.q ?? '', f.q ?? '', limit, offset]),
  counts: () => db.query<{ status: string; n: number }>('SELECT status, COUNT(*) n FROM news_items GROUP BY status'),
  setStatus: (id: string, status: string) => db.run('UPDATE news_items SET status=? WHERE id=?', [status, id]),
  purge: (before: string) => db.run('DELETE FROM news_items WHERE date<?', [before]),
});
