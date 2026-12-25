import type { AppDeps, Statement } from '../core/types.ts';
import { PUBLIC_LANGS } from '../core/languages.ts';
import { addDays, CONTACTS, isBot, isMobile, parsePath, sourceOf, vnDay } from '../core/stats.ts';
import { requireDb } from './system.ts';

const KIND: Record<string, string> = { products: 'product', services: 'service', news: 'post' };
const KEEP_DAYS = 760, MAX_SOURCES = 60, WINDOW = 600_000, MAX_HITS = 150;
const noTable = (e: unknown) => /no such table/i.test(String(e));

// Chặn một máy gửi dồn dập. Chỉ nằm trong bộ nhớ tối đa 10 phút, không ghi xuống đâu cả.
const recent = new Map<string, { n: number; until: number }>();
function tooMany(ip: string, now: number): boolean {
  if (recent.size > 5000) { for (const [k, v] of recent) if (v.until < now) recent.delete(k); if (recent.size > 5000) recent.clear(); }
  const r = recent.get(ip);
  if (!r || r.until < now) { recent.set(ip, { n: 1, until: now + WINDOW }); return false; }
  return ++r.n > MAX_HITS;
}

export interface Hit { body: Record<string, unknown>; ip: string; userAgent: string; country: string | null; hosts: string[]; staff: boolean }
export interface Stats {
  ready: boolean; days: number; since: string | null; series: { day: string; views: number; contacts: number }[];
  totals: Record<'views' | 'entries' | 'contacts', { now: number; before: number | null }>;
  lists: Record<'page' | 'source' | 'country' | 'device' | 'lang' | 'contact' | 'contact_country', { key: string; n: number; label?: string }[]>;
}

export function statsService(deps: AppDeps) {
  const db = requireDb(deps);
  return {
    /** Ghi một lượt. Sai định dạng, robot hay nhân viên thì bỏ qua; không bao giờ báo lỗi ra cho khách. */
    async hit(h: Hit): Promise<boolean> {
      const now = +deps.now(), ref = parsePath(h.body.p, PUBLIC_LANGS);
      if (!ref || h.staff || isBot(h.userAgent) || tooMany(h.ip, now)) return false;
      const day = vnDay(now), country = /^[A-Z]{2}$/.test(h.country ?? '') && h.country !== 'XX' ? h.country! : '??';
      const add: [string, string][] = [];
      try {
        if (h.body.t === 'contact') {
          if (!(CONTACTS as readonly unknown[]).includes(h.body.c)) return false;
          add.push(['contact', String(h.body.c)], ['contact_country', country]);
        } else if (h.body.t === 'view') {
          // Chỉ nhận trang có thật, để không ai bơm được đường dẫn rác vào bảng.
          if (ref.slug && !(await db.query('SELECT 1 x FROM slugs WHERE kind=? AND lang=? AND slug=?', [KIND[ref.section]!, ref.lang, ref.slug])).length) return false;
          add.push(['view', ''], ['page', `/${[ref.lang, ref.section, ref.slug].filter(Boolean).join('/')}/`], ['lang', ref.lang]);
          let source = sourceOf({ referrer: h.body.r, utm: h.body.u, ua: h.userAgent, self: h.hosts });
          if (source !== null) {
            const known = await db.query<{ n: number; has: number | null }>("SELECT COUNT(*) n, SUM(key=?) has FROM stats WHERE day=? AND metric='source'", [source, day]);
            if (!known[0]!.has && known[0]!.n >= MAX_SOURCES) source = 'other';
            add.push(['entry', ''], ['source', source], ['country', country], ['device', isMobile(h.userAgent) ? 'mobile' : 'desktop']);
          }
        } else return false;
        await db.batch(add.map(([metric, key]): Statement => ({ sql: 'INSERT INTO stats(day,metric,key,n) VALUES(?,?,?,1) ON CONFLICT(day,metric,key) DO UPDATE SET n=n+1', params: [day, metric, key] })));
        return true;
      } catch (e) { if (!noTable(e)) console.error('Bộ đếm lỗi', e); return false; }
    },

    async report(wanted: number): Promise<Stats> {
      const days = [7, 28, 90].includes(wanted) ? wanted : 28, today = vnDay(deps.now()), from = addDays(today, 1 - days), prev = addDays(from, -days);
      const empty: Stats = { ready: false, days, since: null, series: [], totals: { views: { now: 0, before: null }, entries: { now: 0, before: null }, contacts: { now: 0, before: null } }, lists: { page: [], source: [], country: [], device: [], lang: [], contact: [], contact_country: [] } };
      let rows: { metric: string; key: string; n: number }[], daily: { day: string; metric: string; n: number }[], since: string | null;
      try {
        since = (await db.query<{ d: string | null }>('SELECT MIN(day) d FROM stats'))[0]?.d ?? null;
        daily = await db.query("SELECT day,metric,SUM(n) n FROM stats WHERE day>=? AND metric IN ('view','entry','contact') GROUP BY day,metric", [prev]);
        rows = await db.query('SELECT metric,key,SUM(n) n FROM stats WHERE day>=? GROUP BY metric,key ORDER BY n DESC,key', [from]);
      } catch (e) { if (noTable(e)) return empty; throw e; }
      const total = (metric: string, a: string, b: string) => daily.filter((r) => r.metric === metric && r.day >= a && r.day <= b).reduce((s, r) => s + r.n, 0);
      // Chỉ so sánh khi đã đếm trọn kỳ trước, nếu không phần trăm sẽ sai lệch.
      const pair = (metric: string) => ({ now: total(metric, from, today), before: since && since <= prev ? total(metric, prev, addDays(from, -1)) : null });
      const list = (metric: string, max: number) => rows.filter((r) => r.metric === metric).slice(0, max).map(({ key, n }) => ({ key, n }));
      const page: { key: string; n: number; label?: string }[] = list('page', 15);
      await Promise.all(page.map(async (p) => {
        const [, lang, section, slug] = p.key.split('/');
        if (!slug) return;
        const r = await db.query<{ name: string | null }>("SELECT COALESCE(json_extract(e.published,'$.i18n.vi.name'),json_extract(e.draft,'$.i18n.vi.name')) name FROM slugs s JOIN entries e ON e.id=s.entry_id WHERE s.kind=? AND s.lang=? AND s.slug=?", [KIND[section!] ?? '', lang!, slug]);
        if (r[0]?.name) p.label = r[0].name;
      }));
      return {
        ready: true, days, since,
        series: Array.from({ length: days }, (_, i) => { const day = addDays(from, i); return { day, views: total('view', day, day), contacts: total('contact', day, day) }; }),
        totals: { views: pair('view'), entries: pair('entry'), contacts: pair('contact') },
        lists: { page, source: list('source', 12), country: list('country', 12), device: list('device', 2), lang: list('lang', 12), contact: list('contact', 6), contact_country: list('contact_country', 12) },
      };
    },
    async purge() { await db.run('DELETE FROM stats WHERE day<?', [addDays(vnDay(deps.now()), -KEEP_DAYS)]).catch((e) => { if (!noTable(e)) throw e; }); },
  };
}
