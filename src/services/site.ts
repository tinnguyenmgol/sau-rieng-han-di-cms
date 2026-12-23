// Dựng dữ liệu cho website công khai từ nội dung đã xuất bản.
import { DEFAULT_LANG, PUBLIC_LANGS, type AppDeps, type EntryData, type EntryRow, type FieldValue, type Lang, type NewsSnapshotItem } from '../core/types.ts';
import { i18nFields, kindOf, withDefaults } from '../core/schema.ts';
import { SEED } from '../core/seed.ts';
import { plainText } from '../core/richtext.ts';
import { imageUrl, sha256Hex } from '../core/util.ts';
import { entriesRepo } from '../repositories/entries.ts';
import { metaRepo } from '../repositories/misc.ts';
import { contentService } from './content.ts';
import { parseTheme, isThemeId, type ThemeConfig } from '../core/theme.ts';
import { newsService } from './news.ts';

export type Values = Record<string, FieldValue>;
export interface PublicEntry {
  id: string; kind: string; v: Values; translated: boolean; slug: string; path: string;
  /** Các ngôn ngữ có bản dịch thật, dùng cho hreflang */
  alternates: Partial<Record<Lang, string>>;
  publishedAt: string | null; updatedAt: string | null; hidden: boolean;
}
interface Base { source: 'db' | 'seed'; rows: { row: Pick<EntryRow, 'id' | 'kind' | 'hidden' | 'published_at' | 'updated_at'>; data: EntryData }[]; meta: Record<string, string> }

const empty = (v: FieldValue | undefined) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** Trường nào thiếu bản dịch thì lấy tiếng Việt. */
export function resolveEntry(row: Base['rows'][number]['row'], data: EntryData, lang: Lang): PublicEntry {
  const kind = kindOf(row.kind)!;
  data = withDefaults(kind, data);
  const own = data.i18n[lang] ?? {}, vi = data.i18n[DEFAULT_LANG] ?? {};
  const translated = !empty(own[kind.titleField]);
  const v: Values = { ...data.shared };
  for (const f of i18nFields(kind)) {
    const isMeta = ['slug', 'metaTitle', 'metaDescription', 'canonical'].includes(f.name);
    v[f.name] = !empty(own[f.name]) ? own[f.name]! : isMeta && translated && f.name !== 'slug' ? '' : vi[f.name] ?? '';
  }
  const path = (l: Lang) => `/${l}/${kind.path}/${encodeURIComponent(String(data.i18n[l]?.slug || vi.slug || row.id))}/`;
  const alternates: PublicEntry['alternates'] = {};
  if (kind.path) for (const l of PUBLIC_LANGS) if (!empty(data.i18n[l]?.[kind.titleField])) alternates[l] = path(l);
  return { id: row.id, kind: row.kind, v, translated, slug: String(v.slug ?? ''), path: kind.path ? path(lang) : `/${lang}/`, alternates, publishedAt: row.published_at, updatedAt: row.updated_at, hidden: !!row.hidden };
}

const seedBase = (): Base => ({ source: 'seed', meta: {}, rows: SEED.map((s) => ({ row: { id: s.id, kind: s.kind, hidden: 0, published_at: null, updated_at: '' }, data: s.data })) });
let lastGood: { key: object; base: Base } | null = null;
let snapshotHash: { ref: object; hash: string } | null = null;

export function siteService(deps: AppDeps) {
  const live = (rows: EntryRow[], preview: boolean): Base['rows'] => rows.flatMap((r) => {
    const json = preview ? r.draft : r.published;
    if (!json || (!preview && r.hidden)) return [];
    return [{ row: r, data: JSON.parse(json) as EntryData }];
  });

  async function loadBase(preview: boolean): Promise<Base> {
    if (!deps.db) return seedBase();
    const repo = entriesRepo(deps.db);
    try {
      const now = deps.now().toISOString();
      const [first, due, meta] = await Promise.all([repo.publicBase(preview), repo.due(now), metaRepo(deps.db).all()]);
      if (meta.seeded !== '1') return seedBase();
      let rows = first;
      if (due.length && (await contentService(deps).promoteDue(due))) rows = await repo.publicBase(preview);
      const base: Base = { source: 'db', rows: live(rows, preview), meta };
      if (!preview) lastGood = { key: deps.config, base };
      return base;
    } catch (e) {
      if (/no such table/i.test(String(e))) return seedBase();
      console.error('CMS: không đọc được database, dùng nội dung dự phòng', e);
      return lastGood?.base ?? seedBase();
    }
  }

  return {
    async load(lang: Lang, preview = false, themePreview?: string | null) {
      const base = await loadBase(preview);
      // Giao diện đã áp dụng; Admin đang xem trước có thể thử giao diện khác qua ?theme= (khách không thấy).
      const saved = parseTheme(base.meta.theme);
      const theme: ThemeConfig = preview && isThemeId(themePreview) ? { ...saved, id: themePreview, accent: themePreview === saved.id ? saved.accent : '' } : saved;
      const of = (kind: string) => base.rows.filter((r) => r.row.kind === kind).map((r) => resolveEntry(r.row, r.data, lang));
      const seeded = (id: string) => { const s = SEED.find((x) => x.id === id)!; return resolveEntry({ id, kind: s.kind, hidden: 0, published_at: null, updated_at: '' }, s.data, lang); };
      const settings = (of('settings')[0] ?? seeded('settings')).v;
      const db = base.source === 'db' ? deps.db : null;
      return {
        lang, preview, theme, source: base.source, settings, home: of('home')[0] ?? seeded('home'),
        services: of('service'), products: of('product'), categories: [...of('product_category'), ...of('post_category')],
        img: (v: unknown) => imageUrl(v, deps.config.mediaBaseUrl),
        gtmId: String(settings.gtmId || deps.config.gtmId),
        async posts(page = 0, size = 12): Promise<{ items: PublicEntry[]; total: number }> {
          if (!db) return { items: [], total: 0 };
          const repo = entriesRepo(db);
          const [rows, total] = await Promise.all([repo.publicPosts(size, page * size), repo.countPosts()]);
          return { items: live(rows, false).map((r) => resolveEntry(r.row, r.data, lang)), total };
        },
        /** Tìm theo slug hiện tại; slug cũ trả về địa chỉ mới để chuyển hướng 301. */
        async find(kind: string, slug: string): Promise<{ entry?: PublicEntry; redirect?: string }> {
          const local = of(kind).find((e) => e.slug === slug || (preview && e.id === slug));
          if (local) return { entry: local };
          if (!db) return {};
          const repo = entriesRepo(db);
          const owner = await repo.slugOwner(kind, lang, slug);
          const id = owner?.entry_id ?? (preview ? slug : '');
          const row = id ? await repo.byId(id) : undefined;
          if (!row || row.kind !== kind || row.deleted_at) return {};
          const hit = live([row], preview)[0];
          if (!hit) return {};
          const entry = resolveEntry(hit.row, hit.data, lang);
          if (entry.slug === slug || preview) return { entry };
          return { redirect: entry.path };
        },
        async news(limit: number): Promise<NewsSnapshotItem[]> {
          // Dẫn lại tin báo chí cần giấy phép riêng nên mặc định tắt, chỉ Admin bật được.
          if (settings.marketNews !== true) return [];
          const fallback = () => (deps.newsSnapshot[lang] ?? []).slice(0, limit);
          if (!db) return fallback();
          try {
            if (snapshotHash?.ref !== deps.newsSnapshot) snapshotHash = { ref: deps.newsSnapshot, hash: await sha256Hex(JSON.stringify(deps.newsSnapshot)) };
            const svc = newsService(deps);
            if (base.meta.news_snapshot !== snapshotHash.hash) await svc.importSnapshot(snapshotHash.hash);
            return await svc.listPublic(lang, limit);
          } catch (e) { console.error('CMS: không đọc được tin', e); return fallback(); }
        },
      };
    },
    async sitemap() {
      const base = await loadBase(false);
      const site = deps.config.siteUrl.replace(/\/$/, '');
      const pages: { loc: string; alternates: Partial<Record<Lang, string>>; lastmod?: string }[] = [];
      const add = (alternates: Partial<Record<Lang, string>>, lastmod?: string | null) => {
        for (const p of Object.values(alternates)) pages.push({ loc: site + p, alternates: Object.fromEntries(Object.entries(alternates).map(([l, x]) => [l, site + x])), lastmod: lastmod || undefined });
      };
      const all = (suffix: string) => Object.fromEntries(PUBLIC_LANGS.map((l) => [l, `/${l}/${suffix}`]));
      const homeRow = base.rows.find((r) => r.row.kind === 'home');
      add(all(''), homeRow?.row.updated_at); add(all('products/')); add(all('services/')); add(all('news/')); add(all('privacy/')); add(all('complaints/'));
      const rows = [...base.rows];
      if (base.source === 'db' && deps.db) rows.push(...live(await entriesRepo(deps.db).publicPosts(5000, 0), false));
      for (const r of rows) {
        if (!kindOf(r.row.kind)?.path || r.data.shared.noindex) continue;
        add(resolveEntry(r.row, r.data, 'vi').alternates, r.row.updated_at);
      }
      return pages;
    },
  };
}
export type Site = Awaited<ReturnType<ReturnType<typeof siteService>['load']>>;

export const describe = (e: PublicEntry) => (String(e.v.metaDescription || e.v.summary || '') || plainText(e.v.body)).slice(0, 300);
