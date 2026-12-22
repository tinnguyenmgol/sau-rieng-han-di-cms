// Quản lý ngôn ngữ website và dịch nội dung bằng AI, từng mục một để dừng và chạy tiếp được.
import { AppError, type Actor, type AppDeps, type Database, type EntryData } from '../core/types.ts';
import { applyLanguages, CATALOG, DEFAULT_LANG, isKnownLang, langInfo, LANGS, parseLangConfig, type LangConfig } from '../core/languages.ts';
import { KINDS, kindOf, withDefaults } from '../core/schema.ts';
import { translationStatus } from '../core/validate.ts';
import { apply, batches, collect, join, type Item, type Mode } from '../core/translate.ts';
import { builtIn, DICTIONARY, isBuiltIn, UI_KEYS, type UiKey } from '../i18n/dictionary.ts';
import { entriesRepo } from '../repositories/entries.ts';
import { auditStmt, metaRepo } from '../repositories/misc.ts';
import { aiService } from './ai.ts';
import { contentService } from './content.ts';
import { requireDb } from './system.ts';

const KEY = 'languages', UI = 'ui:';

/** Gọi ở đầu mỗi request để mọi phần của hệ thống dùng đúng danh sách ngôn ngữ mới nhất. */
export async function syncLanguages(db: Database | null): Promise<void> {
  if (!db) return;
  try {
    const rows = await db.query<{ key: string; value: string }>("SELECT key,value FROM meta WHERE key='languages' OR key LIKE 'ui:%'");
    const ui = Object.fromEntries(rows.filter((r) => r.key.startsWith(UI)).map((r) => [r.key.slice(UI.length), JSON.parse(r.value) as Record<string, string>]));
    applyLanguages(parseLangConfig(rows.find((r) => r.key === KEY)?.value), ui);
  } catch (e) {
    if (/no such table/i.test(String(e))) applyLanguages(parseLangConfig(undefined));
    else console.error('CMS: không đọc được danh sách ngôn ngữ, giữ danh sách hiện tại', e);
  }
}

export function languageService(deps: AppDeps) {
  const db = requireDb(deps), meta = metaRepo(db), repo = entriesRepo(db);
  const now = () => deps.now().toISOString();
  const read = async () => parseLangConfig(await meta.get(KEY));
  const readUi = async (code: string) => JSON.parse((await meta.get(UI + code)) || '{}') as Record<string, string>;
  const write = async (c: LangConfig, actor: Actor, action: string, code: string, extra: Parameters<Database['batch']>[0] = []) => {
    await db.batch([meta.setStmt(KEY, JSON.stringify(c)), ...extra, auditStmt(now(), actor, action, 'language', code, langInfo(code).name)]);
    await syncLanguages(db);
  };
  const need = async (code: string) => { const c = await read(), l = c.list.find((x) => x.code === code); if (!l) throw new AppError(404, 'Ngôn ngữ này chưa có trên website.'); return { c, l }; };
  const uiMissing = async (code: string) => { if (isBuiltIn(code)) return []; const o = await readUi(code); return UI_KEYS.filter((k) => !o[k]); };
  const all = async () => (await Promise.all(KINDS.map((k) => repo.list(k.kind)))).flat().map((row) => { const kind = kindOf(row.kind)!; return { row, kind, data: withDefaults(kind, JSON.parse(row.draft) as EntryData) }; });

  const self = {
    async get() {
      const c = await read(), entries = await all();
      const list = await Promise.all(c.list.map(async (l) => {
        const st = entries.map((e) => translationStatus(e.kind, e.data)[l.code] ?? 'missing');
        return { ...l, ...langInfo(l.code), base: l.code === DEFAULT_LANG, total: st.length, full: st.filter((s) => s === 'full').length, missing: st.filter((s) => s === 'missing').length, uiMissing: (await uiMissing(l.code)).length };
      }));
      return { list, available: CATALOG.filter((x) => !c.list.some((l) => l.code === x.code)).map(({ code, name, native }) => ({ code, name, native })) };
    },
    async add(code: unknown, actor: Actor) {
      if (!isKnownLang(code)) throw new AppError(422, 'Ngôn ngữ này chưa được hỗ trợ.', 'validation');
      const c = await read();
      if (c.list.some((l) => l.code === code)) throw new AppError(409, 'Ngôn ngữ này đã có.');
      c.list.push({ code, live: false });
      c.past = c.past.filter((p) => p !== code);
      // Nội dung đang công khai có ngay đường dẫn ở ngôn ngữ mới (tạm dùng slug tiếng Việt).
      await write(c, actor, 'language.add', code, [{
        sql: `INSERT INTO slugs(kind,lang,slug,entry_id,is_current,created_at) SELECT s.kind,?,s.slug,s.entry_id,1,? FROM slugs s
              WHERE s.lang='vi' AND s.is_current=1 AND NOT EXISTS (SELECT 1 FROM slugs x WHERE x.entry_id=s.entry_id AND x.lang=? AND x.is_current=1) ON CONFLICT DO NOTHING`, params: [code, now(), code],
      }]);
      return self.get();
    },
    async setLive(code: string, live: boolean, actor: Actor) {
      const { c, l } = await need(code);
      if (code === DEFAULT_LANG) throw new AppError(409, 'Tiếng Việt là ngôn ngữ gốc, không ẩn được.');
      if (live) {
        // Bật khi chưa dịch sẽ tạo trang trùng nội dung tiếng Việt, hại SEO.
        for (const id of ['home', 'settings']) {
          const e = await repo.byId(id), k = kindOf(id)!;
          if (!e?.published || !(JSON.parse(e.published) as EntryData).i18n[code]?.[k.titleField]) throw new AppError(409, `Chưa bật được: "${k.label}" chưa có bản ${langInfo(code).name} đã xuất bản. Hãy dịch và xuất bản trước.`, 'not_ready');
        }
        if ((await uiMissing(code)).length) throw new AppError(409, 'Chưa bật được: chữ trên giao diện chưa dịch xong.', 'not_ready');
      }
      l.live = live;
      await write(c, actor, live ? 'language.show' : 'language.hide', code);
      return self.get();
    },
    async remove(code: string, actor: Actor) {
      const { c } = await need(code);
      if (code === DEFAULT_LANG) throw new AppError(409, 'Tiếng Việt là ngôn ngữ gốc, không bỏ được.');
      c.list = c.list.filter((l) => l.code !== code);
      c.past.push(code);
      await write(c, actor, 'language.remove', code);
      return self.get();
    },
    async reorder(codes: unknown, actor: Actor) {
      const c = await read();
      if (!Array.isArray(codes) || codes.length !== c.list.length || codes[0] !== DEFAULT_LANG || !c.list.every((l) => codes.includes(l.code))) throw new AppError(400, 'Thứ tự ngôn ngữ không hợp lệ.');
      c.list.sort((a, b) => codes.indexOf(a.code) - codes.indexOf(b.code));
      await write(c, actor, 'language.reorder', DEFAULT_LANG);
      return self.get();
    },
    async getUi(code: string) {
      await need(code);
      const o = await readUi(code);
      return UI_KEYS.map((key) => ({ key, vi: DICTIONARY[key][0], original: builtIn(code, key) ?? '', value: o[key] ?? '' }));
    },
    async saveUi(code: string, input: unknown, actor: Actor) {
      await need(code);
      const o: Record<string, string> = {};
      for (const k of UI_KEYS) { const v = (input as Record<string, unknown>)?.[k]; if (typeof v === 'string' && v.trim() && v.trim() !== builtIn(code, k)) o[k] = v.trim().slice(0, 300); }
      await db.batch([meta.setStmt(UI + code, JSON.stringify(o)), auditStmt(now(), actor, 'language.ui', 'language', code, langInfo(code).name)]);
      await syncLanguages(db);
      return self.getUi(code);
    },
    /** Việc cần dịch cho một ngôn ngữ, kèm số ký tự để ước lượng chi phí AI. */
    async plan(code: string, mode: Mode) {
      await need(code);
      if (code === DEFAULT_LANG) throw new AppError(400, 'Tiếng Việt là bản gốc, không cần dịch.');
      const items = (await all()).map(({ row, kind, data }) => {
        const todo = collect(kind, data, code, mode);
        return { id: row.id, kind: row.kind, label: kind.singleton ? kind.label : `${kind.label}: ${String(data.i18n.vi?.[kind.titleField] || row.id)}`, count: todo.length, chars: todo.reduce((n, i) => n + i.text.length, 0) };
      }).filter((x) => x.count);
      return { items, ui: isBuiltIn(code) ? 0 : (mode === 'all' ? UI_KEYS : await uiMissing(code)).length };
    },
    async run(items: Item[], code: string): Promise<Record<string, string>> {
      const queue = batches(items), out: Record<string, string> = {}, ai = aiService(deps);
      await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => { for (let b = queue.shift(); b; b = queue.shift()) Object.assign(out, await ai.translate(b, code)); }));
      return join(out);
    },
    async translateUi(code: string, mode: Mode, actor: Actor) {
      await need(code);
      if (isBuiltIn(code)) throw new AppError(400, 'Ngôn ngữ này đã có sẵn chữ giao diện.');
      const keys: UiKey[] = mode === 'all' ? UI_KEYS : await uiMissing(code);
      const text = (k: UiKey) => (k === 'fallback' ? 'Nội dung này chưa có bản dịch và đang hiển thị bằng tiếng Việt.' : DICTIONARY[k][0]);
      const got = await self.run(keys.map((k) => ({ key: `t:${k}`, text: text(k), max: 300 })), code);
      const cur = await readUi(code);
      for (const [k, v] of Object.entries(got)) cur[k.slice(2)] = v;
      await self.saveUi(code, cur, actor);
      return { translated: Object.keys(got).length };
    },
    /** Dịch một nội dung. Chỉ tự xuất bản khi mục đó đang công khai và không có thay đổi nào khác đang chờ duyệt. */
    async translateEntry(id: string, code: string, mode: Mode, publish: boolean, actor: Actor) {
      await need(code);
      if (code === DEFAULT_LANG) throw new AppError(400, 'Tiếng Việt là bản gốc, không cần dịch.');
      const content = contentService(deps), e = await content.get(id), kind = kindOf(e.kind)!;
      if (kind.adminOnly && actor.role !== 'admin') throw new AppError(403, 'Chỉ Admin được sửa mục này.', 'forbidden');
      if (e.deletedAt) throw new AppError(409, 'Nội dung đang ở thùng rác.');
      const items = collect(kind, e.data, code, mode);
      if (!items.length) return { translated: 0, published: false, note: '' };
      const next = apply(kind, e.data, code, await self.run(items, code));
      const own = next.i18n[code]!;
      if (kind.path && own.slug) { const o = await repo.slugOwner(e.kind, code, String(own.slug)); if (o && o.entry_id !== id && o.is_current) own.slug = `${own.slug}-${id.replace(/\W/g, '').slice(0, 5)}`; }
      const saved = await content.save(id, next, e.version, actor);
      await db.batch([auditStmt(now(), actor, 'ai.translate', e.kind, id, `${e.title} → ${langInfo(code).name}`)]);
      const clean = e.status === 'published' && !e.hidden && !e.scheduledAt;
      if (publish && clean) { await content.publish(id, saved.version, null, actor); return { translated: items.length, published: true, note: '' }; }
      return { translated: items.length, published: false, note: publish && e.status !== 'draft' ? 'Đã dịch vào bản nháp. Mục này đang ẩn, hẹn giờ hoặc có thay đổi chưa xuất bản nên cần bạn tự xuất bản.' : '' };
    },
  };
  return self;
}
export const langState = () => LANGS.map((code) => ({ code, name: langInfo(code).name, label: langInfo(code).label }));
