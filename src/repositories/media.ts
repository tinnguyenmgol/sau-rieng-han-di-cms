import type { Database, Statement } from '../core/types.ts';

export interface MediaRow { key: string; folder: string; alt: string; content_type: string; size: number; width: number | null; height: number | null; created_at: string; created_by: string | null; deleted_at: string | null }

export const mediaRepo = (db: Database) => ({
  byKey: async (key: string) => (await db.query<MediaRow>('SELECT * FROM media WHERE key=?', [key]))[0],
  list: (f: { folder?: string; q?: string; trash?: boolean }, limit: number, offset: number) => db.query<MediaRow>(
    `SELECT * FROM media WHERE deleted_at IS ${f.trash ? 'NOT ' : ''}NULL AND (?='' OR folder=?) AND (?='' OR instr(lower(key||' '||alt),lower(?))>0) ORDER BY created_at DESC, key LIMIT ? OFFSET ?`,
    [f.folder ?? '', f.folder ?? '', f.q ?? '', f.q ?? '', limit, offset]),
  stats: async () => (await db.query<{ n: number; bytes: number }>('SELECT COUNT(*) n, COALESCE(SUM(size),0) bytes FROM media WHERE deleted_at IS NULL'))[0]!,
  insertStmt: (m: MediaRow): Statement => ({
    sql: 'INSERT INTO media(key,folder,alt,content_type,size,width,height,created_at,created_by,deleted_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(key) DO NOTHING',
    params: [m.key, m.folder, m.alt, m.content_type, m.size, m.width, m.height, m.created_at, m.created_by, m.deleted_at],
  }),
  setAlt: (key: string, alt: string) => db.run('UPDATE media SET alt=? WHERE key=?', [alt, key]),
  setDeleted: (key: string, at: string | null) => db.run('UPDATE media SET deleted_at=? WHERE key=?', [at, key]),
  remove: (key: string) => db.run('DELETE FROM media WHERE key=?', [key]),
});
