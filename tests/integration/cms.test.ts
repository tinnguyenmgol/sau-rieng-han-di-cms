// Cùng một bộ kiểm thử chạy trên SQLite (Node) và D1 + R2 thật của workerd (Miniflare).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Database, MediaStorage } from '../../src/core/types.ts';
import { d1Database, type D1Like } from '../../src/adapters/db-d1.ts';
import { sqliteDatabase } from '../../src/adapters/db-sqlite.ts';
import { r2Storage, type R2Like } from '../../src/adapters/storage-r2.ts';
import { localStorageAdapter } from '../../src/adapters/storage-local.ts';
import { handleApi, ROUTES } from '../../src/api/handler.ts';
import { siteService } from '../../src/services/site.ts';
import { runScheduled } from '../../src/services/cron.ts';
import { backupService } from '../../src/services/backup.ts';
import { migrate } from '../../src/services/system.ts';
import { applyLanguages, DEFAULT_CONFIG } from '../../src/core/languages.ts';
import { SEED } from '../../src/core/seed.ts';
import { Client, makeDeps, ORIGIN, PW, staff, tinyWebp, TOKEN } from '../helpers.ts';

let cf: Awaited<ReturnType<typeof getPlatformProxy<Record<string, unknown>>>>, dir: string;
let n = 0;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'handi-'));
  const configPath = join(dir, 'wrangler.json'), ids = Array.from({ length: 90 }, (_, i) => i);
  writeFileSync(configPath, JSON.stringify({ name: 'test', compatibility_date: '2026-12-01', d1_databases: ids.map((i) => ({ binding: `DB${i}`, database_name: `db${i}`, database_id: `db${i}` })), r2_buckets: ids.map((i) => ({ binding: `R2${i}`, bucket_name: `r2${i}` })) }));
  cf = await getPlatformProxy({ configPath, persist: false });
});
afterAll(async () => { await cf?.dispose(); rmSync(dir, { recursive: true, force: true }); });

const targets: [string, () => Promise<{ db: Database; media: MediaStorage }>][] = [
  ['SQLite + ổ đĩa', async () => ({ db: sqliteDatabase(':memory:'), media: localStorageAdapter(join(dir, String(n++))) })],
  ['D1 + R2', async () => { const i = n++; return { db: d1Database(cf.env[`DB${i}`] as D1Like), media: r2Storage(cf.env[`R2${i}`] as R2Like) }; }],
];

describe.each(targets)('CMS trên %s', (_name, make) => {
  let deps: ReturnType<typeof makeDeps>, admin: Client;
  beforeEach(async () => { applyLanguages(DEFAULT_CONFIG); const t = await make(); deps = makeDeps(t.db, t.media); admin = new Client(deps); });
  const site = (lang: 'vi' | 'en' | 'zh-cn' = 'vi', preview = false) => siteService(deps).load(lang, preview);
  const newProduct = async (c: Client, name = 'Ri6 nguyên trái') => (await c.call('POST', 'content', { kind: 'product', data: { shared: { image: 'products/a.webp', featured: true }, i18n: { vi: { name } } } })).data;

  it('trước khi khởi tạo: website vẫn chạy bằng nội dung gốc, API đóng', async () => {
    expect((await site()).source).toBe('seed');
    expect((await site()).products).toHaveLength(3);
    expect((await (await site()).news(6))).toHaveLength(0);
    expect((await admin.call('GET', 'state')).data).toMatchObject({ ready: true, needsSetup: true, user: null });
    expect((await admin.call('GET', 'content?kind=product')).status).toBe(401);
  });

  it('khởi tạo Admin: sai mã bị chặn, chỉ làm được một lần', async () => {
    expect((await admin.call('POST', 'setup', { token: 'sai', email: 'a@b.vn', name: 'A', password: PW })).status).toBe(401);
    expect((await admin.call('POST', 'setup', { token: TOKEN, email: 'a@b.vn', name: 'A', password: 'ngan' })).status).toBe(422);
    const ok = await admin.setup();
    expect(ok.status).toBe(200);
    expect(ok.res.headers.get('set-cookie')).toMatch(/^__Host-handi_session=.+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
    expect((await new Client(deps).setup()).status).toBe(409);
    expect((await new Client(deps).raw('GET', 'content?kind=product', undefined, { Authorization: `Bearer ${TOKEN}` })).status).toBe(401);
    const s = await site();
    expect(s.source).toBe('db'); expect(s.home.v).toEqual(expect.objectContaining({ hero_title: SEED[0]!.data.i18n.vi!.hero_title }));
    // Bảng content cũ của chủ doanh nghiệp còn nguyên
    expect(await deps.db!.query('SELECT COUNT(*) n FROM content')).toEqual([{ n: 0 }]);
  });

  it('mọi API không công khai đều đòi đăng nhập, CSRF và đúng quyền', async () => {
    await admin.setup();
    const editor = await staff(admin, 'editor'), viewer = await staff(admin, 'viewer'), anon = new Client(deps);
    const rank = { viewer: 1, editor: 2, admin: 3 } as Record<string, number>;
    for (const r of ROUTES) {
      const path = r.path.source.replace(/^\^\\\/api\\\/admin\\\//, '').replace(/\$$/, '').replace(/\(\[\\w-\]\{1,64\}\)/g, 'zzz').replace(/\\\//g, '/');
      if (r.access === 'public') continue;
      expect((await anon.call(r.method, path, r.method === 'GET' ? undefined : {})).status, `${r.method} ${path} ẩn danh`).toBe(401);
      if (r.access === 'session') continue;
      for (const [role, c] of [['editor', editor], ['viewer', viewer]] as const) {
        if (rank[role]! < rank[r.access]!) expect((await c.call(r.method, path, r.method === 'GET' ? undefined : {})).status, `${r.method} ${path} ${role}`).toBe(403);
      }
      if (r.method !== 'GET') {
        expect((await admin.raw(r.method, path, {}, { 'X-CSRF-Token': 'sai' })).status, `${path} CSRF`).toBe(403);
        expect((await admin.raw(r.method, path, {}, { Origin: 'https://evil.test' })).status, `${path} origin`).toBe(403);
      }
    }
    expect((await admin.raw('POST', 'login', {}, { Origin: '' })).status).toBe(403);
  });

  it('đăng nhập, đăng xuất, khóa brute-force, hết hạn phiên', async () => {
    await admin.setup();
    const c = new Client(deps, '198.51.100.9');
    expect((await c.login('chu@handi.vn')).status).toBe(200);
    expect((await c.call('GET', 'content?kind=product')).status).toBe(200);
    const old = c.cookie;
    expect((await c.call('POST', 'logout')).status).toBe(200);
    c.cookie = old;
    expect((await c.call('GET', 'content?kind=product')).status).toBe(401);
    const bad = new Client(deps, '198.51.100.10');
    const codes = [];
    for (let i = 0; i < 8; i++) codes.push((await bad.login('chu@handi.vn', 'sai')).status);
    expect(codes).toEqual([401, 401, 401, 401, 401, 401, 429, 429]);
    expect((await bad.login('chu@handi.vn')).status).toBe(429);
    deps.clock.now = new Date(+deps.clock.now + 16 * 60_000);
    expect((await bad.login('chu@handi.vn')).status).toBe(200);
    deps.clock.now = new Date(+deps.clock.now + 13 * 3600_000);
    expect((await bad.call('GET', 'content?kind=product')).status).toBe(401);
  });

  it('nhân viên: phải đổi mật khẩu lần đầu, khóa thì mất phiên ngay, không khóa được Admin cuối', async () => {
    await admin.setup();
    await admin.call('POST', 'users', { email: 'e@handi.vn', name: 'E', role: 'editor', password: 'Mat-ma-tam-thoi-01' });
    const e = new Client(deps);
    await e.login('e@handi.vn', 'Mat-ma-tam-thoi-01');
    expect((await e.call('GET', 'content?kind=product')).data.code).toBe('must_change_password');
    expect((await e.call('POST', 'password', { current: 'sai', password: PW })).status).toBe(422);
    expect((await e.call('POST', 'password', { current: 'Mat-ma-tam-thoi-01', password: PW })).status).toBe(200);
    expect((await e.call('GET', 'content?kind=product')).status).toBe(200);
    const users = (await admin.call('GET', 'users')).data;
    expect(JSON.stringify(users)).not.toMatch(/pbkdf2|password_hash/);
    const id = users.find((u: any) => u.role === 'editor').id, me = users.find((u: any) => u.role === 'admin').id;
    await admin.call('PUT', `users/${id}`, { status: 'locked' });
    expect((await e.call('GET', 'content?kind=product')).status).toBe(401);
    expect((await e.login('e@handi.vn')).status).toBe(401);
    expect((await admin.call('PUT', `users/${me}`, { role: 'viewer' })).status).toBe(409);
  });

  it('sản phẩm: thêm, sửa nháp không đụng bản công khai, xuất bản, ẩn, gỡ, xóa mềm, khôi phục', async () => {
    await admin.setup();
    let p = await newProduct(admin);
    expect(p.status).toBe('draft');
    expect((await site()).products.some((x) => x.id === p.id)).toBe(false);
    p = (await admin.call('POST', `content/${p.id}/publish`, { version: p.version })).data;
    expect((await site()).products.find((x) => x.id === p.id)!.v.name).toBe('Ri6 nguyên trái');
    p.data.i18n.vi.name = 'Ri6 mới';
    p = (await admin.call('PUT', `content/${p.id}`, { data: p.data, version: p.version })).data;
    expect(p.status).toBe('changed');
    expect((await site()).products.find((x) => x.id === p.id)!.v.name).toBe('Ri6 nguyên trái');
    expect((await site('vi', true)).products.find((x) => x.id === p.id)!.v.name).toBe('Ri6 mới');
    p = (await admin.call('POST', `content/${p.id}/publish`, { version: p.version })).data;
    expect((await site()).products.find((x) => x.id === p.id)!.v.name).toBe('Ri6 mới');
    await admin.call('POST', `content/${p.id}/hidden`, { hidden: true });
    expect((await site()).products.some((x) => x.id === p.id)).toBe(false);
    expect((await (await site()).find('product', 'ri6-nguyen-trai')).entry).toBeUndefined();
    await admin.call('POST', `content/${p.id}/hidden`, { hidden: false });
    expect((await admin.call('POST', `content/${p.id}/unpublish`)).data.status).toBe('draft');
    expect((await site()).products.some((x) => x.id === p.id)).toBe(false);
    expect((await admin.call('DELETE', `content/${p.id}`)).status).toBe(409);
    await admin.call('POST', `content/${p.id}/trash`);
    expect((await admin.call('GET', 'content?kind=product&trash=1')).data).toHaveLength(1);
    expect((await admin.call('POST', `content/${p.id}/untrash`)).data.status).toBe('draft');
    await admin.call('POST', `content/${p.id}/trash`);
    expect((await admin.call('DELETE', `content/${p.id}`)).status).toBe(200);
    expect((await admin.call('GET', `content/${p.id}`)).status).toBe(404);
  });

  it('dịch vụ: tạo thêm, đổi thứ tự', async () => {
    await admin.setup();
    const s = (await admin.call('POST', 'content', { kind: 'service', data: { i18n: { vi: { name: 'Vận chuyển' } } } })).data;
    await admin.call('POST', `content/${s.id}/publish`, { version: 1 });
    const ids = (await admin.call('GET', 'content?kind=service')).data.map((x: any) => x.id);
    await admin.call('POST', 'content/reorder', { kind: 'service', ids: [s.id, ...ids.filter((x: string) => x !== s.id)] });
    expect((await site()).services.map((x) => x.v.name)).toEqual(['Vận chuyển', 'Thu mua tại vườn', 'Gia công tách múi', 'Cấp đông tiêu chuẩn', 'Bán lẻ trái tươi']);
  });

  it('hai người cùng sửa: người sau bị báo xung đột, không ghi đè', async () => {
    await admin.setup();
    const p = await newProduct(admin);
    const [a, b] = await Promise.all([admin.call('PUT', `content/${p.id}`, { data: { i18n: { vi: { name: 'A' } } }, version: p.version }), admin.call('PUT', `content/${p.id}`, { data: { i18n: { vi: { name: 'B' } } }, version: p.version })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await admin.call('GET', `content/${p.id}`)).data.version).toBe(p.version + 1);
  });

  it('trang chủ: sửa, xem trước, xuất bản, khôi phục phiên bản cũ; không gỡ hay xóa được', async () => {
    await admin.setup();
    let h = (await admin.call('GET', 'content/home')).data;
    h.data.i18n.vi.hero_title = 'Tiêu đề mới'; h.data.shared.gallery_show = false;
    h = (await admin.call('PUT', 'content/home', { data: h.data, version: h.version })).data;
    expect((await site()).home.v.hero_title).toBe('Giải pháp toàn diện về sầu riêng');
    expect((await site('vi', true)).home.v.hero_title).toBe('Tiêu đề mới');
    h = (await admin.call('POST', 'content/home/publish', { version: h.version })).data;
    expect((await site()).home.v).toMatchObject({ hero_title: 'Tiêu đề mới', gallery_show: false });
    expect((await site('en')).home.v.hero_title).toBe('Integrated durian solutions');
    const seedRev = (await admin.call('GET', 'content/home/revisions')).data.find((r: any) => r.action === 'seed');
    h = (await admin.call('POST', `content/home/revisions/${seedRev.id}/restore`, { version: h.version })).data;
    expect((await site()).home.v.hero_title).toBe('Tiêu đề mới');
    await admin.call('POST', 'content/home/publish', { version: h.version });
    expect((await site()).home.v.hero_title).toBe('Giải pháp toàn diện về sầu riêng');
    expect((await admin.call('POST', 'content/home/unpublish')).status).toBe(400);
    expect((await admin.call('POST', 'content/home/trash')).status).toBe(400);
  });

  it('chỉ Admin sửa cài đặt; số điện thoại và GTM được kiểm tra', async () => {
    await admin.setup();
    const editor = await staff(admin, 'editor');
    const s = (await editor.call('GET', 'content/settings')).data;
    expect((await editor.call('PUT', 'content/settings', { data: s.data, version: s.version })).status).toBe(403);
    s.data.shared.gtmId = '"><script>'; expect((await admin.call('PUT', 'content/settings', { data: s.data, version: s.version })).status).toBe(422);
    s.data.shared.gtmId = 'GTM-ABC1234'; s.data.shared.zalo = '0828 691 313';
    const ok = (await admin.call('PUT', 'content/settings', { data: s.data, version: s.version })).data;
    await admin.call('POST', 'content/settings/publish', { version: ok.version });
    expect(await site()).toMatchObject({ gtmId: 'GTM-ABC1234', settings: { zalo: '0828691313' } });
  });

  it('bản đồ: database cũ chưa có trường bản đồ vẫn dùng tọa độ mặc định; Admin tắt/sửa được', async () => {
    await admin.setup();
    // Giả lập database khởi tạo trước khi có bản đồ: xóa 3 trường khỏi bản nháp và bản công khai.
    for (const col of ['draft', 'published']) {
      const row = (await deps.db!.query<{ j: string }>(`SELECT ${col} AS j FROM entries WHERE id='settings'`))[0]!;
      const d = JSON.parse(row.j); delete d.shared.mapEnabled; delete d.shared.mapLatitude; delete d.shared.mapLongitude;
      await deps.db!.run(`UPDATE entries SET ${col}=? WHERE id='settings'`, [JSON.stringify(d)]);
    }
    expect((await site('en')).settings).toMatchObject({ mapEnabled: true, mapLatitude: 11.4156996, mapLongitude: 107.6726387 });
    const s = (await admin.call('GET', 'content/settings')).data;
    expect(JSON.parse((await deps.db!.query<{ j: string }>("SELECT published AS j FROM entries WHERE id='settings'"))[0]!.j).shared).not.toHaveProperty('mapEnabled');
    delete s.data.shared.mapEnabled; delete s.data.shared.mapLatitude; delete s.data.shared.mapLongitude;
    // Lưu cài đặt từ dữ liệu cũ (không gửi trường bản đồ) không được tắt bản đồ.
    const kept = (await admin.call('PUT', 'content/settings', { data: s.data, version: s.version })).data;
    expect(kept.data.shared).toMatchObject({ mapEnabled: true, mapLatitude: 11.4156996, mapLongitude: 107.6726387 });
    kept.data.shared.mapEnabled = false; kept.data.shared.mapLatitude = 11.5;
    const off = (await admin.call('PUT', 'content/settings', { data: kept.data, version: kept.version })).data;
    await admin.call('POST', 'content/settings/publish', { version: off.version });
    expect((await site()).settings).toMatchObject({ mapEnabled: false, mapLatitude: 11.5, hotline: '0828691313' });
    const cur = (await admin.call('GET', 'content/settings')).data; cur.data.shared.mapLatitude = 200;
    expect((await admin.call('PUT', 'content/settings', { data: cur.data, version: cur.version })).status).toBe(422);
  });

  it('giao diện: chỉ Admin đổi, có nhật ký, website dùng ngay; xem trước chỉ cho người đăng nhập; có trong sao lưu', async () => {
    await admin.setup();
    expect((await site()).theme).toMatchObject({ id: 'classic' });
    const editor = await staff(admin, 'editor');
    expect((await editor.call('GET', 'theme')).status).toBe(403);
    expect((await editor.call('PUT', 'theme', { id: 'a' })).status).toBe(403);
    expect((await admin.call('PUT', 'theme', { id: 'a', accent: 'javascript:x' })).status).toBe(422);
    const ok = await admin.call('PUT', 'theme', { id: 'b', accent: '#2266AA', motion: false });
    expect(ok.status).toBe(200);
    expect(ok.data.current).toMatchObject({ id: 'b', accent: '#2266aa', motion: false, updatedBy: 'Chủ' });
    expect((await site('en')).theme).toMatchObject({ id: 'b', accent: '#2266aa', motion: false });
    // Xem trước giao diện khác chỉ khi preview (đã đăng nhập); khách bỏ qua ?theme=.
    expect((await siteService(deps).load('vi', true, 'c')).theme).toMatchObject({ id: 'c', accent: '' });
    expect((await siteService(deps).load('vi', false, 'c')).theme).toMatchObject({ id: 'b' });
    expect((await siteService(deps).load('vi', true, 'xyz')).theme).toMatchObject({ id: 'b' });
    expect((await admin.call('GET', 'audit')).data.find((a: { action: string }) => a.action === 'theme.apply')?.detail).toContain('classic → b');
    // Sao lưu JSON giữ giao diện; phục hồi vào database mới dùng lại đúng giao diện.
    const backup = (await admin.raw('GET', 'backup')).clone();
    expect(await backup.text()).toContain('"theme"');
  });

  describe('ngôn ngữ', () => {
    let sent: { system: string; items: Record<string, string> }[];
    /** AI giả: thêm mã ngôn ngữ trước phần chữ, giữ nguyên thẻ HTML. */
    const fakeAi = (hook?: (o: Record<string, string>) => unknown) => { sent = []; deps.fetch = (async (_u: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body)), items = JSON.parse(b.messages[1].content) as Record<string, string>;
      sent.push({ system: b.messages[0].content, items });
      const out = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, k === 'slug' ? `ko ${k} ${v}`.replace(/[^a-z ]/gi, '') : v.startsWith('<') ? v.replace(/>([^<]+)</g, '>KO $1<') : `KO ${v}`]));
      return Response.json({ choices: [{ message: { content: JSON.stringify(hook?.(out) ?? out) } }] });
    }) as unknown as typeof fetch; };
    const translate = (id: string, more = {}) => admin.call('POST', 'ai/translate', { id, lang: 'ko', mode: 'missing', publish: true, ...more });
    beforeEach(async () => { await admin.setup(); await admin.call('PUT', 'ai', { provider: 'openrouter', apiKey: 'sk-or-v1-chi-de-kiem-thu', model: 'a/b', enabled: true }); });

    it('mặc định giữ nguyên ba ngôn ngữ; thêm ngôn ngữ chưa lộ ra ngoài; dịch hết rồi mới bật được', async () => {
      const d = (await admin.call('GET', 'languages')).data;
      expect(d.list.map((l: any) => [l.code, l.live])).toEqual([['vi', true], ['en', true], ['zh-cn', true]]);
      expect((await admin.call('POST', 'languages', { code: 'xx' })).status).toBe(422);
      expect((await admin.call('POST', 'languages', { code: 'ko' })).data.list.at(-1)).toMatchObject({ code: 'ko', live: false, full: 0 });
      expect((await admin.call('POST', 'languages', { code: 'ko' })).status).toBe(409);
      expect((await siteService(deps).sitemap()).some((p) => p.loc.includes('/ko/'))).toBe(false);
      expect((await admin.call('PUT', 'languages/ko', { live: true })).data.code).toBe('not_ready');
      fakeAi();
      const plan = (await admin.call('GET', 'languages/ko/plan?mode=missing')).data;
      expect(plan.items).toHaveLength(9); expect(plan.ui).toBeGreaterThan(40);
      for (const i of plan.items) expect((await translate(i.id)).data).toMatchObject({ published: true });
      expect((await admin.call('PUT', 'languages/ko', { live: true })).data.code).toBe('not_ready');
      expect((await admin.call('POST', 'languages/ko/ui/translate', { mode: 'missing' })).data.translated).toBe(plan.ui);
      expect((await admin.call('GET', 'languages/ko/plan?mode=missing')).data).toEqual({ items: [], ui: 0 });
      expect((await admin.call('GET', 'languages')).data.list.at(-1)).toMatchObject({ full: 9, total: 9, uiMissing: 0 });
      expect((await admin.call('PUT', 'languages/ko', { live: true })).status).toBe(200);
      const map = await siteService(deps).sitemap();
      expect(map.filter((p) => p.loc.includes('/ko/'))).toHaveLength(13);
      const s = await siteService(deps).load('ko');
      expect(s.home.v.hero_title).toBe('KO Giải pháp toàn diện về sầu riêng');
      expect((s.home.v.process_steps as any)[0].title).toBe('KO Thu mua tại vườn');
      expect((s.home.v.gallery_images as any)[3].alt).toMatchObject({ vi: 'Công nhân sơ chế', en: 'Processing workers', ko: 'KO Công nhân sơ chế' });
      expect(s.products[0]!.slug).toMatch(/^ko-slug-/); expect(s.products[0]!.alternates.ko).toContain('/ko/products/ko-slug-');
      // Bản tiếng Việt và tiếng Anh không bị đụng tới
      expect((await site()).home.v.hero_title).toBe(SEED[0]!.data.i18n.vi!.hero_title); expect((await site('en')).home.v).toMatchObject({ hero_title: SEED[0]!.data.i18n.en!.hero_title });
      expect(sent[0]!.system).toMatch(/한국어/); expect(JSON.stringify(sent)).not.toContain('sk-or');
    });

    it('mục có thay đổi chưa xuất bản: chỉ dịch vào nháp, không tự đưa bản nháp lên website', async () => {
      await admin.call('POST', 'languages', { code: 'ko' });
      let p = (await admin.call('GET', 'content/product-fresh')).data;
      p.data.i18n.vi.name = 'Tên đang sửa dở';
      p = (await admin.call('PUT', 'content/product-fresh', { data: p.data, version: p.version })).data;
      fakeAi();
      const r = (await translate('product-fresh')).data;
      expect(r.published).toBe(false); expect(r.note).toContain('chưa xuất bản');
      expect((await site()).products.find((x) => x.id === 'product-fresh')!.v.name).toBe('Trái tươi');
      expect((await admin.call('GET', 'content/product-fresh')).data.data.i18n.ko.name).toBe('KO Tên đang sửa dở');
    });

    it('chế độ còn thiếu giữ bản sửa tay; AI trả hỏng hoặc mất ảnh thì không lưu gì', async () => {
      await admin.call('POST', 'languages', { code: 'ko' });
      let p = (await admin.call('POST', 'content', { kind: 'post', data: { i18n: { vi: { name: 'Bài', summary: 'Tóm tắt', body: '<p>Chữ</p><img src="/media/news/a.webp" alt="x"><p>Hết</p>' }, ko: { name: 'Sửa tay' } } } })).data;
      fakeAi((o) => ({ ...o, 't:body': '<p>mất ảnh</p>' }));
      expect((await translate(p.id)).data.code).toBe('ai_parse'); expect(sent).toHaveLength(2);
      fakeAi(() => ({ 't:summary': 'x' }));
      expect((await translate(p.id)).data.code).toBe('ai_parse');
      expect((await admin.call('GET', `content/${p.id}`)).data.version).toBe(p.version);
      fakeAi((o) => ({ ...o, 't:body': `${o['t:body']}<script>alert(1)</script>` }));
      expect((await translate(p.id)).status).toBe(200);
      p = (await admin.call('GET', `content/${p.id}`)).data;
      expect(p.data.i18n.ko).toMatchObject({ name: 'Sửa tay', summary: 'KO Tóm tắt' }); expect(p.data.i18n.ko.body).toContain('/media/news/a.webp'); expect(p.data.i18n.ko.body).not.toContain('script');
      expect(p.status).toBe('draft');
    });

    it('bài dài được chia nhỏ và ghép lại đúng thứ tự', async () => {
      await admin.call('POST', 'languages', { code: 'ko' });
      const body = Array.from({ length: 60 }, (_, i) => `<p>Đoạn ${i} ${'chữ '.repeat(60)}</p>`).join('');
      const p = (await admin.call('POST', 'content', { kind: 'post', data: { i18n: { vi: { name: 'Dài', body } } } })).data;
      fakeAi();
      expect((await translate(p.id)).status).toBe(200); expect(sent.length).toBeGreaterThan(2);
      const out = (await admin.call('GET', `content/${p.id}`)).data.data.i18n.ko.body as string;
      expect([...out.matchAll(/KO Đoạn (\d+) /g)].map((m) => Number(m[1]))).toEqual(Array.from({ length: 60 }, (_, i) => i));
    });

    it('ẩn, bỏ rồi thêm lại vẫn giữ bản dịch; tiếng Việt không bỏ được; phân quyền', async () => {
      const editor = await staff(admin, 'editor');
      expect((await editor.call('POST', 'languages', { code: 'ja' })).status).toBe(403);
      expect((await editor.call('POST', 'ai/translate', { id: 'settings', lang: 'en', mode: 'all' })).status).toBe(403);
      expect((await admin.call('DELETE', 'languages/vi')).status).toBe(409); expect((await admin.call('PUT', 'languages/vi', { live: false })).status).toBe(409);
      const before = (await site('en')).products[0]!.path;
      await admin.call('PUT', 'languages/en', { live: false });
      expect((await site()).products[0]!.alternates.en).toBeUndefined();
      await admin.call('DELETE', 'languages/en');
      // Sửa và xuất bản trong lúc tiếng Anh đã bỏ không được làm mất bản dịch
      const p = (await admin.call('GET', 'content/product-fresh')).data;
      const p2 = (await admin.call('PUT', 'content/product-fresh', { data: p.data, version: p.version })).data;
      await admin.call('POST', 'content/product-fresh/publish', { version: p2.version });
      await admin.call('POST', 'languages', { code: 'en' });
      expect((await admin.call('PUT', 'languages/en', { live: true })).status).toBe(200);
      expect((await site('en')).products[0]!.path).toBe(before); expect((await site('en')).products[0]!.v.name).toBe('Fresh fruit');
      const ui = { ...Object.fromEntries((await admin.call('GET', 'languages/vi/ui')).data.map((r: any) => [r.key, r.value])), home: 'Về đầu trang' };
      await admin.call('PUT', 'languages/vi/ui', { values: ui });
      expect((await admin.call('GET', 'languages/vi/ui')).data.find((r: any) => r.key === 'home')).toMatchObject({ value: 'Về đầu trang', original: 'Trang chủ' });
    });
  });

  it('gọi AI đúng cách Workers cho phép, không đi theo chuyển hướng', async () => {
    await admin.setup();
    await admin.call('PUT', 'ai', { provider: 'openrouter', apiKey: 'sk-or-v1-chi-de-kiem-thu', model: '', enabled: true });
    let status = 200;
    deps.fetch = (async (_u: string, init: RequestInit) => {
      // Workers ném TypeError với mọi giá trị khác follow/manual
      if (!['follow', 'manual', undefined].includes(init.redirect)) throw new TypeError('Invalid redirect value');
      expect(init.redirect).toBe('manual');
      return status === 200 ? Response.json({ data: [{ id: 'a/b' }] }) : new Response(null, { status, headers: { location: 'https://evil.test/' } });
    }) as unknown as typeof fetch;
    expect((await admin.call('POST', 'ai/test')).data).toEqual({ ok: true, models: ['a/b'] });
    status = 302;
    expect((await admin.call('POST', 'ai/test')).data.code).toBe('ai_redirect');
  });

  it('viết bài AI: Admin cài key (mã hóa, không trả về, không vào sao lưu); Editor viết bài nháp; giới hạn ngày', async () => {
    await admin.setup();
    const editor = await staff(admin, 'editor'), viewer = await staff(admin, 'viewer');
    const KEY = 'sk-ant-api03-SECRETVALUE-9876';
    const calls: { url: string; init: RequestInit }[] = [];
    const answer = { vi: { name: 'Cách chọn sầu riêng Ri6', summary: 'Tóm tắt', body: '<h2>Mở đầu</h2><p>Giá: [CẦN BỔ SUNG]</p><script>alert(1)</script>', slug: 'chon-ri6', metaTitle: 'Chọn Ri6', metaDescription: 'Mô tả' },
      en: { name: 'How to pick Ri6 durian', summary: 'S', body: '<p>E</p>', slug: 'pick-ri6', metaTitle: 'T', metaDescription: 'D' }, imageSuggestion: 'Ảnh múi sầu riêng thật' };
    deps.fetch = (async (u: string, init: RequestInit) => { calls.push({ url: u, init });
      if (u.includes('/v1/models')) return Response.json({ data: [{ id: 'claude-sonnet-5-5' }] });
      return Response.json({ content: [{ type: 'text', text: '```json\n' + JSON.stringify(answer) + '\n```' }] }); }) as unknown as typeof fetch;

    expect((await editor.call('POST', 'ai/write', { topic: 'Chọn sầu riêng' })).data.code).toBe('ai_not_configured');
    expect((await editor.call('PUT', 'ai', { provider: 'anthropic', apiKey: KEY, model: 'x' })).status).toBe(403);
    expect((await admin.call('PUT', 'ai', { provider: 'anthropic', model: 'claude-sonnet-5-5' })).status).toBe(422);
    expect((await admin.call('PUT', 'ai', { provider: 'custom', baseUrl: 'http://10.0.0.1/v1', apiKey: KEY, model: 'x' })).status).toBe(422);
    const saved = await admin.call('PUT', 'ai', { provider: 'anthropic', apiKey: KEY, model: 'claude-sonnet-5-5', dailyLimit: 2 });
    expect(saved.status).toBe(200);
    expect(JSON.stringify(saved.data)).not.toContain('SECRETVALUE');
    expect(saved.data).toMatchObject({ hasKey: true, masked: 'sk-…9876', model: 'claude-sonnet-5-5', dailyLimit: 2 });
    const row = await deps.db!.query<{ value: string }>("SELECT value FROM meta WHERE key='secret:ai'");
    expect(row[0]!.value).not.toContain('SECRETVALUE');
    // Đổi model không cần dán lại key
    expect((await admin.call('PUT', 'ai', { provider: 'anthropic', model: 'claude-sonnet-5-5', dailyLimit: 2 })).status).toBe(200);
    expect((await admin.call('POST', 'ai/test')).data).toEqual({ ok: true, models: ['claude-sonnet-5-5'] });
    expect(calls[0]!.init.headers).toMatchObject({ 'x-api-key': KEY });
    // Editor chỉ thấy trạng thái, không thấy key
    const ed = (await editor.call('GET', 'ai')).data;
    expect(ed).toMatchObject({ hasKey: true, enabled: true }); expect(ed.masked).toBeUndefined();
    expect((await viewer.call('POST', 'ai/write', { topic: 'Chọn sầu riêng' })).status).toBe(403);

    const w = await editor.call('POST', 'ai/write', { topic: 'Cách chọn sầu riêng Ri6', langs: ['vi', 'en'], notes: 'Hotline 0828 691 313' });
    expect(w.status).toBe(200);
    expect(w.data).toMatchObject({ missing: true, imageSuggestion: 'Ảnh múi sầu riêng thật', langs: ['vi', 'en'] });
    const prompt = JSON.parse(String(calls.at(-1)!.init.body));
    expect(prompt.system).toMatch(/KHÔNG bịa giá/); expect(prompt.messages[0].content).toContain('Hotline 0828 691 313');
    const post = (await editor.call('GET', `content/${w.data.id}`)).data;
    expect(post.status).toBe('draft');
    expect(post.data.i18n.vi).toMatchObject({ name: 'Cách chọn sầu riêng Ri6', slug: 'chon-ri6' });
    expect(post.data.i18n.vi.body).not.toContain('<script');
    expect(post.data.i18n.en.name).toBe('How to pick Ri6 durian');
    expect((await (await site()).find('post', 'chon-ri6')).entry).toBeFalsy(); // bản nháp chưa lên website
    // AI trả rác: không tốn lượt
    deps.fetch = (async () => Response.json({ content: [{ type: 'text', text: 'Xin lỗi' }] })) as unknown as typeof fetch;
    expect((await editor.call('POST', 'ai/write', { topic: 'Chủ đề thứ hai' })).data.code).toBe('ai_parse');
    deps.fetch = (async () => Response.json({ error: { message: 'invalid x-api-key' } }, { status: 401 })) as unknown as typeof fetch;
    const bad = await editor.call('POST', 'ai/write', { topic: 'Chủ đề thứ ba' });
    expect(bad.data.code).toBe('ai_key'); expect(JSON.stringify(bad.data)).not.toContain('SECRETVALUE');
    // Lỗi không tốn lượt; giới hạn 2 bài thành công/ngày
    deps.fetch = (async () => Response.json({ content: [{ type: 'text', text: JSON.stringify(answer) }] })) as unknown as typeof fetch;
    expect((await editor.call('POST', 'ai/write', { topic: 'Chủ đề thứ tư' })).status).toBe(200);
    expect((await editor.call('POST', 'ai/write', { topic: 'Chủ đề thứ năm' })).data.code).toBe('ai_limit');
    expect((await admin.call('GET', 'ai')).data.usage).toEqual({ today: 2, month: 2 });
    const audit = (await admin.call('GET', 'audit')).data as { action: string; detail: string }[];
    expect(audit.some((a) => a.action === 'ai.generate')).toBe(true);
    expect(JSON.stringify(audit)).not.toContain('SECRETVALUE');
    // Sao lưu không có key; phục hồi không xóa key đang dùng
    const text = await (await admin.raw('GET', 'backup?format=json')).text();
    expect(text).not.toContain('secret:ai'); expect(text).not.toContain('SECRETVALUE');
    expect(await backupService(deps).exportSql(true)).not.toContain('secret:ai');
    expect((await admin.call('POST', 'restore', JSON.parse(text))).status).toBe(200);
    expect((await admin.call('GET', 'ai')).data.hasKey).toBe(true);
    expect((await admin.call('DELETE', 'ai')).data.hasKey).toBe(false);
  });

  it('đa ngôn ngữ: fallback tiếng Việt, hreflang chỉ gồm bản có thật, slug riêng', async () => {
    await admin.setup();
    let p = await newProduct(admin, 'Monthong');
    p.data.i18n.en = { ...p.data.i18n.en, name: 'Monthong durian' };
    p = (await admin.call('PUT', `content/${p.id}`, { data: p.data, version: p.version })).data;
    expect(p.translations).toEqual({ vi: 'full', en: 'full', 'zh-cn': 'missing' });
    await admin.call('POST', `content/${p.id}/publish`, { version: p.version });
    const zh = (await (await site('zh-cn')).find('product', 'monthong')).entry!;
    expect(zh).toMatchObject({ translated: false, v: { name: 'Monthong' }, alternates: { vi: '/vi/products/monthong/', en: '/en/products/monthong-durian/' } });
    expect(zh.alternates['zh-cn']).toBeUndefined();
    const map = (await siteService(deps).sitemap()).map((x) => x.loc);
    expect(map).toContain(`${ORIGIN}/en/products/monthong-durian/`); expect(map).not.toContain(`${ORIGIN}/zh-cn/products/monthong/`);
  });

  it('đổi slug tạo chuyển hướng 301, trùng slug bị chặn', async () => {
    await admin.setup();
    let p = await newProduct(admin, 'Musang King');
    p = (await admin.call('POST', `content/${p.id}/publish`, { version: p.version })).data;
    for (const slug of ['musang-king-tuoi', 'musang-king-vip']) {
      p.data.i18n.vi.slug = slug;
      p = (await admin.call('PUT', `content/${p.id}`, { data: p.data, version: p.version })).data;
      p = (await admin.call('POST', `content/${p.id}/publish`, { version: p.version })).data;
    }
    const s = await site();
    expect(await s.find('product', 'musang-king')).toEqual({ redirect: '/vi/products/musang-king-vip/' });
    expect(await s.find('product', 'musang-king-tuoi')).toEqual({ redirect: '/vi/products/musang-king-vip/' });
    const dup = await newProduct(admin, 'Trùng'); dup.data.i18n.vi.slug = 'musang-king-vip';
    const d2 = (await admin.call('PUT', `content/${dup.id}`, { data: dup.data, version: dup.version })).data;
    expect((await admin.call('POST', `content/${dup.id}/publish`, { version: d2.version })).status).toBe(422);
  });

  it('bài viết hẹn giờ tự lên đúng giờ, bản nháp không lộ', async () => {
    await admin.setup();
    let p = (await admin.call('POST', 'content', { kind: 'post', data: { i18n: { vi: { name: 'Mùa vụ', body: '<p>Chào</p><script>alert(1)</script>' } } } })).data;
    expect(p.data.i18n.vi.body).toBe('<p>Chào</p>');
    expect((await admin.call('POST', `content/${p.id}/publish`, { version: p.version, scheduleAt: '2020-01-01T00:00:00Z' })).status).toBe(422);
    p = (await admin.call('POST', `content/${p.id}/publish`, { version: p.version, scheduleAt: '2026-12-22T04:00:00Z' })).data;
    let s = await site();
    expect(await s.find('post', 'mua-vu')).toEqual({}); expect((await s.posts()).items).toHaveLength(0);
    deps.clock.now = new Date('2026-12-22T04:00:01Z');
    await Promise.all([site(), site('en'), site('zh-cn')]);
    s = await site();
    expect((await s.find('post', 'mua-vu')).entry!.publishedAt).toBe('2026-12-22T04:00:00.000Z'); expect((await s.posts()).total).toBe(1);
  });

  it('ảnh: tải lên, từ chối file giả, chặn xóa ảnh đang dùng, thùng rác', async () => {
    await admin.setup();
    const up = await admin.call('POST', 'media?name=Sầu riêng cấp đông.JPG&folder=', tinyWebp());
    expect(up.status).toBe(200); expect(up.data.key).toMatch(/^frozen\/sau-rieng-cap-dong-[0-9a-f]{6}\.webp$/); expect(up.data.url).toBe(`https://img.example.com/${up.data.key}`);
    expect((await deps.media!.get(up.data.key))!.contentType).toBe('image/webp');
    expect((await admin.call('POST', 'media?name=x', new TextEncoder().encode('<svg onload=alert(1)>'))).status).toBe(422);
    expect((await admin.call('POST', 'media?name=x', new Uint8Array(5_000_001))).status).toBe(413);
    const viaPath = await admin.call('POST', 'media?name=../../etc/passwd&folder=../../x', tinyWebp());
    expect(viaPath.data.key).toMatch(/^products\/etc-passwd-/);
    const p = (await admin.call('POST', 'content', { kind: 'product', data: { shared: { image: up.data.key }, i18n: { vi: { name: 'X' } } } })).data;
    expect((await admin.call('POST', 'media/trash', { key: up.data.key })).status).toBe(409);
    await admin.call('PUT', `content/${p.id}`, { data: { i18n: { vi: { name: 'X' } } }, version: 1 });
    expect((await admin.call('POST', 'media/purge', { key: up.data.key })).status).toBe(409);
    expect((await admin.call('POST', 'media/trash', { key: up.data.key })).status).toBe(200);
    expect((await deps.media!.get(up.data.key))).not.toBeNull();
    expect((await admin.call('POST', 'media/purge', { key: up.data.key })).status).toBe(200);
    expect(await deps.media!.get(up.data.key)).toBeNull();
  });

  it('đồng bộ ảnh có sẵn, ảnh đang dùng trên trang chủ không xóa được', async () => {
    await deps.media!.put('warehouse/durian-warehouse-01.webp', tinyWebp(), 'image/webp');
    await admin.setup();
    expect((await admin.call('POST', 'media/sync')).data.count).toBe(1);
    expect((await admin.call('POST', 'media/sync')).data.count).toBe(1);
    expect((await admin.call('GET', 'media?folder=warehouse')).data.items).toHaveLength(1);
    expect((await admin.call('POST', 'media/trash', { key: 'warehouse/durian-warehouse-01.webp' })).data.code).toBe('in_use');
  });

  it('tin tự động: nhập từ news.json, RSS mới, chống trùng, duyệt trước khi đăng', async () => {
    await admin.setup();
    // Mặc định tắt: khách không thấy tin báo chí, cron không đi lấy tin.
    let calls = 0; deps.fetch = (async () => { calls++; return new Response(''); }) as unknown as typeof fetch;
    expect(await (await site()).news(24)).toEqual([]);
    expect((await runScheduled(deps)).news).toEqual([]); expect(calls).toBe(0);
    const st = (await admin.call('GET', 'content/settings')).data;
    const on = (await admin.call('PUT', 'content/settings', { version: st.version, data: { ...st.data, shared: { ...st.data.shared, marketNews: true } } })).data;
    expect((await admin.call('POST', 'content/settings/publish', { version: on.version })).status).toBe(200);
    expect(await (await site()).news(24)).toHaveLength(2);
    expect(await (await site()).news(24)).toHaveLength(2);
    const rss = (t: string, u: string) => `<rss><channel><title>G</title><item><title>${t} - Báo C</title><link>${u}</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate><source>Báo C</source></item><item><title>Giá sầu riêng hôm nay! - Báo C</title><link>https://news.google.com/zz</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate><source>Báo C</source></item></channel></rss>`;
    deps.fetch = (async (u: string) => new Response(rss(`Tin ${new URL(u).searchParams.get('q')}`, `https://news.google.com/${encodeURIComponent(u)}`))) as unknown as typeof fetch;
    const src = (await admin.call('GET', 'news/sources')).data.find((x: any) => x.id === 'google-vi-durian');
    await admin.call('PUT', 'news/sources/google-vi-durian', { ...src, enabled: true, autoPublish: false });
    const run = await runScheduled(deps);
    expect(run.news!.every((r) => r.ok)).toBe(true);
    const list = (await admin.call('GET', 'news?lang=vi')).data.items;
    expect(list.filter((x: any) => /^Giá sầu riêng hôm nay/.test(x.title))).toHaveLength(1);
    const pend = list.filter((x: any) => x.status === 'pending');
    expect(pend).toHaveLength(1);
    expect((await (await site()).news(24)).map((x) => x.title)).not.toContain(pend[0].title);
    await admin.call('POST', 'news/status', { ids: [pend[0].id], status: 'published' });
    expect((await (await site()).news(24)).map((x) => x.title)).toContain(pend[0].title);
    deps.fetch = (async () => new Response('<html>chặn</html>')) as unknown as typeof fetch;
    expect((await runScheduled(deps)).news!.every((r) => !r.ok)).toBe(true);
    expect((await (await site()).news(24)).length).toBeGreaterThan(2);
  });

  it('sao lưu và phục hồi JSON; không kèm mật khẩu, phiên đăng nhập', async () => {
    await admin.setup();
    let p = await newProduct(admin, "O'Durian; DROP TABLE users;\n--");
    p = (await admin.call('POST', `content/${p.id}/publish`, { version: p.version })).data;
    const text = await (await admin.raw('GET', 'backup?format=json')).text();
    expect(text).not.toMatch(/pbkdf2|csrf_token|id_hash/);
    await admin.call('POST', `content/${p.id}/trash`); await admin.call('DELETE', `content/${p.id}`);
    expect((await admin.call('POST', 'restore', { format: 'x' })).status).toBe(422);
    expect((await admin.call('POST', 'restore', JSON.parse(text))).status).toBe(200);
    expect((await site()).products.find((x) => x.id === p.id)!.v.name).toBe("O'Durian; DROP TABLE users; --");
    expect((await admin.call('GET', 'users')).status).toBe(200);
  });

  it('bản sao lưu SQL nhập được vào SQLite mới (chuyển D1 sang VPS)', async () => {
    await admin.setup();
    const p = await newProduct(admin, "Ba'o; cáo\n;\nSELECT 1;");
    const db2 = sqliteDatabase(':memory:');
    db2.raw.exec(await backupService(deps).exportSql(true));
    const d2 = makeDeps(db2, deps.media!);
    expect(await migrate(d2)).toEqual([]);
    const c = new Client(d2);
    expect((await c.login('chu@handi.vn')).status).toBe(200);
    expect((await c.call('GET', `content/${p.id}`)).data.data).toEqual(p.data);
    expect((await c.call('GET', 'media')).status).toBe(200);
  });

  const hit = (b: object, o: { ip?: string; ua?: string; country?: string; cookie?: string; origin?: string; type?: string } = {}) => handleApi(new Request(`${ORIGIN}/api/hit`, {
    method: 'POST', body: JSON.stringify(b), headers: { Origin: o.origin ?? ORIGIN, 'Content-Type': o.type ?? 'application/json', 'cf-ipcountry': o.country ?? 'VN', ...(o.cookie ? { Cookie: o.cookie } : {}) },
  }), deps, { ip: o.ip ?? `198.51.100.${++n % 250}`, userAgent: o.ua ?? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)' }).then((r) => r.status);

  it('bộ đếm: cộng dồn theo ngày, bỏ robot, nhân viên, đường dẫn rác và gửi dồn dập', async () => {
    await admin.setup();
    expect((await admin.call('GET', 'stats')).data).toMatchObject({ ready: true, since: null, days: 28 });
    expect(await hit({ t: 'view', p: '/vi/', r: 'www.google.com' })).toBe(204);
    await hit({ t: 'view', p: '/zh-cn/', r: '' }, { country: 'CN', ua: 'Mozilla/5.0 (Windows NT 10.0)' });
    await hit({ t: 'view', p: '/vi/products/sau-rieng-cap-dong/', r: new URL(ORIGIN).hostname });
    await hit({ t: 'contact', p: '/zh-cn/', c: 'wechat' }, { country: 'CN' });
    // Không được đếm
    await hit({ t: 'view', p: '/vi/' }, { ua: 'Googlebot/2.1' }); await hit({ t: 'view', p: '/vi/' }, { cookie: admin.cookie });
    await hit({ t: 'view', p: '/vi/products/khong-co/' }); await hit({ t: 'view', p: '/wp-login.php' }); await hit({ t: 'contact', p: '/vi/', c: 'x' }); await hit({ t: 'x', p: '/vi/' });
    expect(await hit({ t: 'view', p: '/vi/' }, { origin: 'https://evil.example' })).toBe(403);
    const r = (await admin.call('GET', 'stats?days=7')).data;
    expect(r.totals).toEqual({ views: { now: 3, before: null }, entries: { now: 2, before: null }, contacts: { now: 1, before: null } });
    expect(r.series).toHaveLength(7); expect(r.series[6]).toEqual({ day: '2026-12-22', views: 3, contacts: 1 });
    expect(r.lists.source).toEqual([{ key: 'direct', n: 1 }, { key: 'google', n: 1 }]); expect(r.lists.country).toEqual([{ key: 'CN', n: 1 }, { key: 'VN', n: 1 }]); expect(r.lists.contact_country).toEqual([{ key: 'CN', n: 1 }]);
    expect(r.lists.page).toContainEqual({ key: '/vi/products/sau-rieng-cap-dong/', n: 1, label: 'Sầu riêng cấp đông' });
    // Không có gì gắn với một người trong bảng
    expect(JSON.stringify(await deps.db!.query('SELECT * FROM stats'))).not.toMatch(/198\.51|Mozilla|iPhone/);
    const same = `192.0.2.${++n}`; for (let i = 0; i < 170; i++) await hit({ t: 'contact', p: '/vi/', c: 'call' }, { ip: same });
    expect((await admin.call('GET', 'stats?days=7')).data.lists.contact[0]).toEqual({ key: 'call', n: 150 });
    // So sánh chỉ hiện khi đã đếm trọn kỳ trước
    deps.clock.now = new Date('2027-01-04T03:00:00Z'); await admin.login('chu@handi.vn'); await hit({ t: 'view', p: '/en/' });
    expect((await admin.call('GET', 'stats?days=7')).data.totals.views).toEqual({ now: 1, before: 3 });
    // Sao lưu có số liệu; phục hồi không xóa số liệu mới hơn
    const b = (await admin.call('GET', 'backup')).data; expect(b.tables.stats.length).toBeGreaterThan(5); await hit({ t: 'view', p: '/en/' });
    expect((await admin.call('POST', 'restore', b)).status).toBe(200); expect((await admin.call('GET', 'stats?days=7')).data.totals.views.now).toBe(2);
    deps.clock.now = new Date('2029-06-01T03:00:00Z'); await runScheduled(deps); expect(await deps.db!.query('SELECT COUNT(*) n FROM stats')).toEqual([{ n: 0 }]);
  });

  it('bộ đếm khi chưa cập nhật cơ sở dữ liệu: website không lỗi, Admin bấm bật là chạy', async () => {
    await admin.setup(); await deps.db!.batch([{ sql: 'DROP TABLE stats' }, { sql: "DELETE FROM d1_migrations WHERE name='0003_stats.sql'" }]);
    expect(await hit({ t: 'view', p: '/vi/' })).toBe(204); expect((await admin.call('GET', 'stats')).data.ready).toBe(false); await runScheduled(deps);
    expect((await admin.call('GET', 'backup')).status).toBe(200);
    expect((await admin.call('POST', 'system/migrate')).data.applied).toEqual(['0003_stats.sql']); await hit({ t: 'view', p: '/vi/' });
    expect((await admin.call('GET', 'stats')).data.totals.views.now).toBe(1);
  });

  it('database lỗi: website công khai vẫn trả nội dung', async () => {
    await admin.setup();
    await site();
    deps.db = { query: async () => { throw new Error('D1_ERROR: network'); }, run: async () => { throw new Error('x'); }, batch: async () => { throw new Error('x'); } };
    const s = await site();
    expect(s.home.v.hero_title).toBe('Giải pháp toàn diện về sầu riêng');
  });
});
