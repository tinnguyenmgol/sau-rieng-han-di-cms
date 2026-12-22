import { LANGS } from '../core/languages.ts';
import type { Database, EntryRow, Statement } from '../core/types.ts';

export interface RevisionRow { id: string; entry_id: string; version: number; action: string; data: string; user_id: string | null; user_name: string | null; created_at: string }
// Danh sách bài không cần nội dung chi tiết. Mã ngôn ngữ lấy từ danh mục cố định nên an toàn khi ghép SQL.
const noBody = () => `json_remove(published,${LANGS.map((l) => `'$.i18n."${l}".body'`).join(',')})`;

export const entriesRepo = (db: Database) => ({
  byId: async (id: string) => (await db.query<EntryRow>('SELECT * FROM entries WHERE id=?', [id]))[0],
  list: (kind: string, deleted = false) => db.query<EntryRow>(
    `SELECT * FROM entries WHERE kind=? AND deleted_at IS ${deleted ? 'NOT ' : ''}NULL ORDER BY position, created_at DESC`, [kind]),
  /** Mọi nội dung nền của website, trừ bài viết. Chỉ lấy bản nháp khi xem trước. */
  publicBase: (preview: boolean) => db.query<EntryRow>(
    `SELECT id,kind,position,hidden,published,published_at,scheduled_at,updated_at,version,has_changes${preview ? ',draft' : ''} FROM entries
     WHERE deleted_at IS NULL AND kind<>'post' ORDER BY kind, position, created_at DESC`),
  publicPosts: (limit: number, offset: number) => db.query<EntryRow>(
    `SELECT id,kind,position,hidden,published_at,updated_at,${noBody()} published FROM entries
     WHERE kind='post' AND deleted_at IS NULL AND hidden=0 AND published IS NOT NULL ORDER BY published_at DESC, id LIMIT ? OFFSET ?`, [limit, offset]),
  countPosts: async () => (await db.query<{ n: number }>("SELECT COUNT(*) n FROM entries WHERE kind='post' AND deleted_at IS NULL AND hidden=0 AND published IS NOT NULL"))[0]!.n,
  due: (now: string) => db.query<EntryRow>('SELECT * FROM entries WHERE scheduled_at IS NOT NULL AND scheduled_at<=? AND deleted_at IS NULL', [now]),
  nextPosition: async (kind: string) => (await db.query<{ p: number }>('SELECT COALESCE(MAX(position),-1)+1 p FROM entries WHERE kind=?', [kind]))[0]!.p,
  counts: () => db.query<{ kind: string; total: number; live: number; drafts: number; scheduled: number }>(
    `SELECT kind, COUNT(*) total, SUM(published IS NOT NULL AND hidden=0) live, SUM(has_changes=1) drafts, SUM(scheduled_at IS NOT NULL) scheduled
     FROM entries WHERE deleted_at IS NULL GROUP BY kind`),
  slugOwner: async (kind: string, lang: string, slug: string) => (await db.query<{ entry_id: string; is_current: number }>('SELECT entry_id,is_current FROM slugs WHERE kind=? AND lang=? AND slug=?', [kind, lang, slug]))[0],
  slugsOf: (id: string) => db.query<{ lang: string; slug: string }>('SELECT lang,slug FROM slugs WHERE entry_id=? AND is_current=1', [id]),
  revisions: (id: string) => db.query<Omit<RevisionRow, 'data'>>('SELECT id,entry_id,version,action,user_id,user_name,created_at FROM revisions WHERE entry_id=? ORDER BY created_at DESC, version DESC LIMIT 60', [id]),
  revision: async (id: string, entry: string) => (await db.query<RevisionRow>('SELECT * FROM revisions WHERE id=? AND entry_id=?', [id, entry]))[0],
  /** Tìm nội dung đang dùng một ảnh, xét cả bản nháp, bản công khai và bản hẹn giờ. */
  usingImage: (key: string) => db.query<{ id: string; kind: string; draft: string }>(
    `SELECT id,kind,draft FROM entries WHERE deleted_at IS NULL AND (instr(draft,?)>0 OR instr(COALESCE(published,''),?)>0 OR instr(COALESCE(scheduled,''),?)>0)`, [key, key, key]),
});

export const insertEntryStmt = (e: EntryRow): Statement => ({
  sql: `INSERT INTO entries(id,kind,position,hidden,draft,published,published_at,scheduled,scheduled_at,has_changes,version,created_at,updated_at,updated_by,deleted_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
  params: [e.id, e.kind, e.position, e.hidden, e.draft, e.published, e.published_at, e.scheduled, e.scheduled_at, e.has_changes, e.version, e.created_at, e.updated_at, e.updated_by, e.deleted_at],
});
export const revisionStmts = (r: RevisionRow): Statement[] => [
  { sql: 'INSERT INTO revisions(id,entry_id,version,action,data,user_id,user_name,created_at) VALUES(?,?,?,?,?,?,?,?)', params: [r.id, r.entry_id, r.version, r.action, r.data, r.user_id, r.user_name, r.created_at] },
  { sql: 'DELETE FROM revisions WHERE entry_id=? AND id NOT IN (SELECT id FROM revisions WHERE entry_id=? ORDER BY created_at DESC, version DESC LIMIT 60)', params: [r.entry_id, r.entry_id] },
];
