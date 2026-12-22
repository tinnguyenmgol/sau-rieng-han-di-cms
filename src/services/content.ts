import { AppError, LANGS, type Actor, type AppDeps, type EntryData, type EntryRow, type Statement } from '../core/types.ts';
import { KINDS, kindOf, type Kind } from '../core/schema.ts';
import { assertNoProblems, normalizeEntry, publishProblems, translationStatus, type FieldProblem } from '../core/validate.ts';
import { newId, slugify } from '../core/util.ts';
import { entriesRepo, insertEntryStmt, revisionStmts } from '../repositories/entries.ts';
import { auditStmt } from '../repositories/misc.ts';
import { requireDb } from './system.ts';

/** Slug thực dùng cho từng ngôn ngữ: thiếu bản dịch thì dùng slug tiếng Việt. */
export const effectiveSlugs = (data: EntryData) =>
  LANGS.map((lang) => ({ lang, slug: String(data.i18n[lang]?.slug || data.i18n.vi?.slug || '') })).filter((s) => s.slug);

/** Slug cũ được giữ lại với is_current=0 để tự chuyển hướng 301. */
export function slugStmts(kind: string, id: string, data: EntryData, now: string): Statement[] {
  if (!kindOf(kind)?.path) return [];
  return [
    { sql: 'UPDATE slugs SET is_current=0 WHERE entry_id=?', params: [id] },
    ...effectiveSlugs(data).map(({ lang, slug }) => ({
      sql: 'INSERT INTO slugs(kind,lang,slug,entry_id,is_current,created_at) VALUES(?,?,?,?,1,?) ON CONFLICT(kind,lang,slug) DO UPDATE SET entry_id=excluded.entry_id,is_current=1',
      params: [kind, lang, slug, id, now],
    })),
  ];
}

const title = (k: Kind, d: EntryData) => String(d.i18n.vi?.[k.titleField] || d.i18n.en?.[k.titleField] || d.i18n['zh-cn']?.[k.titleField] || '(chưa đặt tên)');

export function contentService(deps: AppDeps) {
  const db = requireDb(deps);
  const repo = entriesRepo(db);
  const now = () => deps.now().toISOString();
  const need = (kind: string) => { const k = kindOf(kind); if (!k) throw new AppError(404, 'Không có loại nội dung này.'); return k; };
  const allow = (k: Kind, actor: Actor) => { if (k.adminOnly && actor.role !== 'admin') throw new AppError(403, 'Chỉ Admin được sửa mục này.', 'forbidden'); };
  const load = async (id: string) => { const e = await repo.byId(id); if (!e) throw new AppError(404, 'Không tìm thấy nội dung.'); return e; };
  const rev = (e: EntryRow, version: number, action: string, data: string, actor: Actor | null) =>
    revisionStmts({ id: newId(), entry_id: e.id, version, action, data, user_id: actor?.id ?? null, user_name: actor?.name ?? 'Hệ thống', created_at: now() });

  async function checkSlugs(kind: Kind, id: string, data: EntryData) {
    if (!kind.path) return;
    const problems: FieldProblem[] = [];
    for (const { lang, slug } of effectiveSlugs(data)) {
      const owner = await repo.slugOwner(kind.kind, lang, slug);
      if (owner && owner.entry_id !== id && owner.is_current) problems.push({ field: 'slug', lang, message: `Đường dẫn "${slug}" đã được nội dung khác sử dụng.` });
    }
    assertNoProblems(problems);
  }
  /** Cập nhật có khóa lạc quan: bản ghi phải còn đúng phiên bản đã đọc. */
  async function commit(e: EntryRow, set: string, params: Statement['params'], extra: Statement[]) {
    // CHECK qua câu lệnh đầu: nếu version đã đổi thì chèn giá trị NULL vào cột NOT NULL để hủy cả transaction.
    const guard: Statement = {
      sql: `UPDATE entries SET version=CASE WHEN version=? THEN version+1 ELSE NULL END WHERE id=?`, params: [e.version, e.id],
    };
    try {
      await db.batch([guard, { sql: `UPDATE entries SET ${set} WHERE id=?`, params: [...(params ?? []), e.id] }, ...extra]);
    } catch (err) {
      if (/NOT NULL/i.test(String(err))) throw new AppError(409, 'Nội dung vừa được người khác sửa. Hãy tải lại rồi thử lại.', 'conflict');
      throw err;
    }
  }

  const view = (e: EntryRow) => {
    const k = need(e.kind);
    const draft = JSON.parse(e.draft) as EntryData;
    return {
      id: e.id, kind: e.kind, position: e.position, hidden: !!e.hidden, version: e.version,
      status: e.published ? (e.has_changes ? 'changed' : 'published') : 'draft',
      scheduledAt: e.scheduled_at, publishedAt: e.published_at, updatedAt: e.updated_at, updatedBy: e.updated_by, deletedAt: e.deleted_at,
      title: title(k, draft), image: String(k.imageField ? draft.shared[k.imageField] ?? '' : ''), translations: translationStatus(k, draft),
      category: String(draft.shared.category ?? ''), featured: draft.shared.featured === true,
    };
  };

  const self = {
    async list(kind: string, trash = false) { need(kind); return (await repo.list(kind, trash)).map(view); },
    async get(id: string) {
      const e = await load(id);
      const { data } = normalizeEntry(need(e.kind), JSON.parse(e.draft));
      return { ...view(e), data, slugs: await repo.slugsOf(id) };
    },
    async create(kind: string, input: unknown, actor: Actor) {
      const k = need(kind);
      allow(k, actor);
      if (k.singleton) throw new AppError(400, 'Mục này chỉ có một bản, không tạo thêm được.');
      const { data, problems } = normalizeEntry(k, input);
      assertNoProblems(problems);
      if (!LANGS.some((l) => data.i18n[l]?.[k.titleField])) throw new AppError(422, `Hãy nhập ${k.label.toLowerCase()} trước khi lưu.`, 'validation');
      const at = now(), id = newId(), json = JSON.stringify(data);
      const row: EntryRow = { id, kind, position: await repo.nextPosition(kind), hidden: 0, draft: json, published: null, published_at: null, scheduled: null, scheduled_at: null, has_changes: 1, version: 1, created_at: at, updated_at: at, updated_by: actor.name, deleted_at: null };
      await db.batch([insertEntryStmt(row), ...rev(row, 1, 'create', json, actor), auditStmt(at, actor, 'content.create', kind, id, title(k, data))]);
      return self.get(id);
    },
    async save(id: string, input: unknown, version: number, actor: Actor) {
      const e = await load(id), k = need(e.kind);
      allow(k, actor);
      if (e.deleted_at) throw new AppError(409, 'Nội dung đang ở thùng rác. Hãy khôi phục trước.');
      if (e.version !== version) throw new AppError(409, 'Nội dung vừa được người khác sửa. Hãy tải lại rồi thử lại.', 'conflict');
      const { data, problems } = normalizeEntry(k, input);
      assertNoProblems(problems);
      const json = JSON.stringify(data);
      await commit(e, 'draft=?,has_changes=?,updated_at=?,updated_by=?', [json, json === e.published ? 0 : 1, now(), actor.name],
        [...rev(e, version + 1, 'save', json, actor), auditStmt(now(), actor, 'content.save', e.kind, id, title(k, data))]);
      return self.get(id);
    },
    async publish(id: string, version: number, scheduleAt: string | null, actor: Actor) {
      const e = await load(id), k = need(e.kind);
      allow(k, actor);
      if (e.deleted_at) throw new AppError(409, 'Nội dung đang ở thùng rác.');
      if (e.version !== version) throw new AppError(409, 'Nội dung vừa được người khác sửa. Hãy tải lại rồi thử lại.', 'conflict');
      const data = JSON.parse(e.draft) as EntryData;
      assertNoProblems(publishProblems(k, data));
      await checkSlugs(k, id, data);
      if (scheduleAt) {
        const t = new Date(scheduleAt);
        if (Number.isNaN(+t) || t <= deps.now()) throw new AppError(422, 'Thời gian hẹn phải ở tương lai.', 'validation');
        await commit(e, 'scheduled=draft,scheduled_at=?,updated_at=?,updated_by=?', [t.toISOString(), now(), actor.name],
          [auditStmt(now(), actor, 'content.schedule', e.kind, id, `${title(k, data)} lúc ${t.toISOString()}`)]);
      } else {
        await commit(e, 'published=draft,published_at=?,scheduled=NULL,scheduled_at=NULL,has_changes=0,hidden=0,updated_at=?,updated_by=?', [e.published_at ?? now(), now(), actor.name],
          [...slugStmts(e.kind, id, data, now()), ...rev(e, version + 1, 'publish', e.draft, actor), auditStmt(now(), actor, 'content.publish', e.kind, id, title(k, data))]);
      }
      return self.get(id);
    },
    async unschedule(id: string, actor: Actor) {
      const e = await load(id); allow(need(e.kind), actor);
      await commit(e, 'scheduled=NULL,scheduled_at=NULL', [], [auditStmt(now(), actor, 'content.unschedule', e.kind, id)]);
      return self.get(id);
    },
    async unpublish(id: string, actor: Actor) {
      const e = await load(id), k = need(e.kind);
      allow(k, actor);
      if (k.singleton) throw new AppError(400, 'Không thể gỡ mục này. Hãy ẩn từng khối thay vì gỡ cả trang.');
      await commit(e, 'published=NULL,published_at=NULL,scheduled=NULL,scheduled_at=NULL,has_changes=1,updated_at=?,updated_by=?', [now(), actor.name],
        [auditStmt(now(), actor, 'content.unpublish', e.kind, id, title(k, JSON.parse(e.draft)))]);
      return self.get(id);
    },
    async setHidden(id: string, hidden: boolean, actor: Actor) {
      const e = await load(id), k = need(e.kind);
      allow(k, actor);
      if (k.singleton) throw new AppError(400, 'Không thể ẩn mục này.');
      await commit(e, 'hidden=?', [hidden ? 1 : 0], [auditStmt(now(), actor, hidden ? 'content.hide' : 'content.show', e.kind, id, title(k, JSON.parse(e.draft)))]);
      return self.get(id);
    },
    async reorder(kind: string, ids: unknown, actor: Actor) {
      const k = need(kind); allow(k, actor);
      if (!Array.isArray(ids) || ids.length > 1000 || ids.some((i) => typeof i !== 'string')) throw new AppError(400, 'Danh sách thứ tự không hợp lệ.');
      await db.batch([...ids.map((id, i) => ({ sql: 'UPDATE entries SET position=? WHERE id=? AND kind=?', params: [i, id as string, kind] })), auditStmt(now(), actor, 'content.reorder', kind)]);
    },
    async trash(id: string, actor: Actor) {
      const e = await load(id), k = need(e.kind);
      allow(k, actor);
      if (k.singleton) throw new AppError(400, 'Không thể xóa mục này.');
      await commit(e, 'deleted_at=?,scheduled=NULL,scheduled_at=NULL', [now()], [auditStmt(now(), actor, 'content.trash', e.kind, id, title(k, JSON.parse(e.draft)))]);
    },
    async restoreFromTrash(id: string, actor: Actor) {
      const e = await load(id), k = need(e.kind);
      allow(k, actor);
      // Khôi phục về bản nháp để người dùng kiểm tra lại, tránh trùng slug với nội dung mới.
      await commit(e, 'deleted_at=NULL,published=NULL,published_at=NULL,has_changes=1', [], [auditStmt(now(), actor, 'content.restore', e.kind, id, title(k, JSON.parse(e.draft)))]);
      return self.get(id);
    },
    async purge(id: string, actor: Actor) {
      const e = await load(id);
      if (actor.role !== 'admin') throw new AppError(403, 'Chỉ Admin được xóa vĩnh viễn.', 'forbidden');
      if (!e.deleted_at) throw new AppError(409, 'Hãy đưa vào thùng rác trước.');
      await db.batch([
        { sql: 'DELETE FROM revisions WHERE entry_id=?', params: [id] }, { sql: 'DELETE FROM slugs WHERE entry_id=?', params: [id] },
        { sql: 'DELETE FROM entries WHERE id=? AND deleted_at IS NOT NULL', params: [id] }, auditStmt(now(), actor, 'content.purge', e.kind, id, title(need(e.kind), JSON.parse(e.draft))),
      ]);
    },
    async duplicate(id: string, actor: Actor) {
      const e = await load(id), k = need(e.kind);
      const d = JSON.parse(e.draft) as EntryData;
      for (const l of LANGS) {
        const x = d.i18n[l];
        if (x?.[k.titleField]) { x[k.titleField] = `${x[k.titleField]} (bản sao)`; if (k.path) x.slug = slugify(`${x.slug}-${newId().slice(0, 4)}`); }
      }
      return self.create(e.kind, d, actor);
    },
    revisions: async (id: string) => { await load(id); return repo.revisions(id); },
    async revision(id: string, revId: string) {
      const e = await load(id), r = await repo.revision(revId, id);
      if (!r) throw new AppError(404, 'Không tìm thấy phiên bản.');
      return { ...r, data: normalizeEntry(need(e.kind), JSON.parse(r.data)).data };
    },
    /** Đưa phiên bản cũ về bản nháp; bản công khai giữ nguyên cho đến khi xuất bản. */
    async restoreRevision(id: string, revId: string, version: number, actor: Actor) {
      const r = await self.revision(id, revId);
      return self.save(id, r.data, version, actor);
    },
    /** Đưa các bản hẹn giờ đã đến hạn lên công khai. An toàn khi nhiều request chạy cùng lúc. */
    async promoteDue(rows?: EntryRow[]) {
      let n = 0;
      for (const e of rows ?? (await repo.due(now()))) {
        const k = need(e.kind);
        const data = JSON.parse(e.scheduled!) as EntryData;
        try {
          await checkSlugs(k, e.id, data);
          await commit(e, `published=scheduled,published_at=COALESCE(published_at,scheduled_at),has_changes=CASE WHEN draft=scheduled THEN 0 ELSE 1 END,hidden=0,scheduled=NULL,scheduled_at=NULL`, [],
            [...slugStmts(e.kind, e.id, data, now()), ...rev(e, e.version + 1, 'publish', e.scheduled!, null), auditStmt(now(), null, 'content.publish_scheduled', e.kind, e.id, title(k, data))]);
          n++;
        } catch (err) {
          if (err instanceof AppError && err.code === 'conflict') continue;
          if (!(err instanceof AppError)) throw err;
          await db.batch([{ sql: 'UPDATE entries SET scheduled=NULL,scheduled_at=NULL WHERE id=?', params: [e.id] }, auditStmt(now(), null, 'content.schedule_failed', e.kind, e.id, err.message)]);
        }
      }
      return n;
    },
    counts: () => repo.counts(),
    async missingTranslations() {
      const out: { id: string; kind: string; title: string; langs: string[] }[] = [];
      for (const k of KINDS) for (const e of await repo.list(k.kind)) {
        const v = view(e);
        const langs = LANGS.filter((l) => v.translations[l] !== 'full');
        if (langs.length) out.push({ id: e.id, kind: e.kind, title: v.title, langs });
      }
      return out;
    },
  };
  return self;
}
