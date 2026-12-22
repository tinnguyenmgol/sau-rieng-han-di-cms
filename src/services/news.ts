import { AppError, isLang, type Actor, type AppDeps, type Lang, type NewsSnapshotItem } from '../core/types.ts';
import { newId, sha256Hex } from '../core/util.ts';
import { newsRepo, type NewsRow, type SourceRow } from '../repositories/news.ts';
import { auditRepo, metaRepo } from '../repositories/misc.ts';
import { requireDb } from './system.ts';

const DAY = 86400_000;
export const titleKey = (t: string) => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Math.min(Number(d), 0x10ffff)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/<[^>]*>/g, '').trim();
const pick = (xml: string, tag: string) => { const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml); return m ? decode(m[1]!) : ''; };

export function parseRss(xml: string, now: Date): Omit<NewsSnapshotItem, 'category'>[] {
  const first = xml.search(/<item[\s>]/i);
  if (first < 0 && !/<rss|<channel/i.test(xml)) throw new Error('Không phải định dạng RSS');
  const channel = pick(first < 0 ? xml : xml.slice(0, first), 'title');
  const out: Omit<NewsSnapshotItem, 'category'>[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const source = pick(m[0], 'source') || channel;
    let title = pick(m[0], 'title');
    const url = pick(m[0], 'link');
    const date = new Date(pick(m[0], 'pubDate'));
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
    if (!title || !source || !/^https:\/\/[^\s<>"']+$/.test(url) || Number.isNaN(+date) || +date < +now - 14 * DAY || +date > +now + DAY) continue;
    out.push({ title: title.slice(0, 400), url, source: source.slice(0, 200), date: date.toISOString() });
    if (out.length >= 40) break;
  }
  return out;
}

const GOOGLE: Record<Lang, [string, string, string]> = { vi: ['vi', 'VN', 'VN:vi'], en: ['en-US', 'US', 'US:en'], 'zh-cn': ['zh-CN', 'CN', 'CN:zh-Hans'] };

/** Chặn SSRF: chỉ https, tên miền công khai, không phải địa chỉ IP hay tên nội bộ. */
export function assertPublicUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw new AppError(422, 'Địa chỉ RSS không hợp lệ.', 'validation'); }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.port || !/\.[a-z][a-z0-9-]+$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|arpa|test|invalid)$/.test(h) || /^[\d.]+$/.test(h)) {
    throw new AppError(422, 'Địa chỉ RSS phải là link https công khai.', 'validation');
  }
  return u.toString();
}

export function newsService(deps: AppDeps) {
  const db = requireDb(deps);
  const repo = newsRepo(db), meta = metaRepo(db), audit = auditRepo(db);
  const iso = () => deps.now().toISOString();

  async function rows(items: NewsSnapshotItem[], lang: string, status: 'pending' | 'published', origin: string): Promise<NewsRow[]> {
    return Promise.all(items.map(async (i) => {
      const title_key = titleKey(i.title);
      return { id: (await sha256Hex(`${lang}|${title_key}`)).slice(0, 32), lang, title: i.title, title_key, url: i.url, source: i.source, category: i.category === 1 ? 1 : 0, date: new Date(i.date).toISOString(), status, origin, created_at: iso() };
    }));
  }
  async function download(url: string): Promise<string> {
    let next = assertPublicUrl(url);
    for (let hop = 0; hop < 4; hop++) {
      const r = await deps.fetch(next, { redirect: 'manual', headers: { 'User-Agent': 'HanDiNewsReader/1.0' }, signal: AbortSignal.timeout(20_000) });
      const loc = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && loc) { next = assertPublicUrl(new URL(loc, next).toString()); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text();
      if (t.length > 2_000_000) throw new Error('Nguồn tin quá lớn');
      return t;
    }
    throw new Error('Chuyển hướng quá nhiều lần');
  }

  const self = {
    /** Nhập src/news.json do GitHub Actions cập nhật hằng ngày. Chạy lặp không tạo bản trùng. */
    async importSnapshot(hash: string) {
      const sources = await repo.sources();
      const stmts = [];
      for (const [lang, items] of Object.entries(deps.newsSnapshot)) {
        for (const category of [0, 1]) {
          const src = sources.find((s) => s.type === 'google' && s.lang === lang && s.category === category);
          if (!src?.enabled) continue;
          for (const r of await rows(items!.filter((i) => i.category === category), lang, src.auto_publish ? 'published' : 'pending', 'github')) stmts.push(repo.insertStmt(r));
        }
      }
      await db.batch([...stmts, meta.setStmt('news_snapshot', hash)]);
      return stmts.length;
    },
    async refresh(onlyId?: string) {
      const report: { id: string; name: string; ok: boolean; message: string }[] = [];
      for (const s of (await repo.sources()).filter((x) => (onlyId ? x.id === onlyId : x.enabled))) {
        try {
          const [hl, gl, ceid] = GOOGLE[s.lang as Lang] ?? GOOGLE.vi;
          const url = s.type === 'google' ? `https://news.google.com/rss/search?${new URLSearchParams({ q: `${s.query} when:14d`, hl, gl, ceid })}` : s.query;
          const items = parseRss(await download(url), deps.now()).filter((i) => s.type !== 'google' || i.url.startsWith('https://news.google.com/'));
          await db.batch((await rows(items.map((i) => ({ ...i, category: s.category })), s.lang, s.auto_publish ? 'published' : 'pending', s.id)).map(repo.insertStmt));
          const message = `Đọc được ${items.length} tin`;
          await repo.markRun(s.id, iso(), `ok: ${message}`);
          report.push({ id: s.id, name: s.name, ok: true, message });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          await repo.markRun(s.id, iso(), `lỗi: ${message}`);
          report.push({ id: s.id, name: s.name, ok: false, message });
        }
      }
      return report;
    },
    listPublic: (lang: string, limit: number) => repo.published(lang, limit),
    list: (f: { lang?: string; status?: string; q?: string }, page: number) => repo.list(f, 50, page * 50),
    counts: async () => Object.fromEntries((await repo.counts()).map((c) => [c.status, c.n])),
    async setStatus(ids: unknown, status: unknown, actor: Actor) {
      if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !['pending', 'published', 'rejected'].includes(status as string)) throw new AppError(400, 'Dữ liệu không hợp lệ.');
      await db.batch(ids.map((id) => ({ sql: 'UPDATE news_items SET status=? WHERE id=?', params: [status as string, String(id)] })));
      await audit.add(iso(), actor, `news.${status}`, 'news', '', `${ids.length} tin`);
    },
    sources: () => repo.sources(),
    async saveSource(id: string | null, x: Record<string, unknown>, actor: Actor) {
      const old = id ? await repo.source(id) : undefined;
      if (id && !old) throw new AppError(404, 'Không tìm thấy nguồn tin.');
      const name = String(x.name ?? '').trim().slice(0, 100), query = String(x.query ?? '').trim().slice(0, 500);
      if (!name || !query || !isLang(x.lang) || !['google', 'rss'].includes(String(x.type))) throw new AppError(422, 'Hãy điền đủ tên, ngôn ngữ và từ khóa hoặc địa chỉ RSS.', 'validation');
      const row: SourceRow = {
        id: old?.id ?? newId(), name, lang: x.lang, category: Number(x.category) === 1 ? 1 : 0, type: x.type as 'google' | 'rss', query: x.type === 'rss' ? assertPublicUrl(query) : query,
        enabled: x.enabled === false ? 0 : 1, auto_publish: x.autoPublish === true ? 1 : 0, last_run_at: null, last_status: null, created_at: old?.created_at ?? iso(),
      };
      await db.batch([repo.upsertSourceStmt(row)]);
      await audit.add(iso(), actor, 'news.source_save', 'news_source', row.id, name);
      return repo.source(row.id);
    },
    async deleteSource(id: string, actor: Actor) { await repo.deleteSource(id); await audit.add(iso(), actor, 'news.source_delete', 'news_source', id); },
    purge: () => repo.purge(new Date(+deps.now() - 365 * DAY).toISOString()),
  };
  return self;
}
