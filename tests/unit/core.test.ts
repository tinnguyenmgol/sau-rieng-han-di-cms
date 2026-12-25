import { describe, expect, it } from 'vitest';
import { hashPassword, passwordProblem, verifyPassword } from '../../src/core/password.ts';
import { renderRichText, sanitizeHtml } from '../../src/core/richtext.ts';
import { isMediaKey, jsonForScript, safeUrl, slugify, splitSql } from '../../src/core/util.ts';
import { normalizeEntry, publishProblems, translationStatus } from '../../src/core/validate.ts';
import { KINDS, kindOf, MAP_DEFAULT, withDefaults } from '../../src/core/schema.ts';
import { chatChannels, mapLinks, whatsappHref } from '../../src/i18n/ui.ts';
import { cspAllowsFrame, PUBLIC_CSP } from '../../src/core/csp.ts';
import { onAccent, parseTheme, THEMES, validateTheme } from '../../src/core/theme.ts';
import { pickLang } from '../../src/core/detect.ts';
import { addDays, parsePath, sourceOf, vnDay } from '../../src/core/stats.ts';
import { SEED } from '../../src/core/seed.ts';
import { inspectWebp, pickFolder } from '../../src/services/media.ts';
import { assertPublicUrl, parseRss, titleKey } from '../../src/services/news.ts';
import { tinyWebp } from '../helpers.ts';

describe('tiện ích', () => {
  it('slug tiếng Việt và tiếng Trung', () => {
    expect(slugify('Sầu riêng Đắk Lắk — cấp đông!')).toBe('sau-rieng-dak-lak-cap-dong');
    expect(slugify('冷冻 榴莲')).toBe('冷冻-榴莲');
  });
  it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', '//evil.test', 'https://a b', '/\\evil.test', ' java\tscript:x', 'vbscript:x'])('chặn URL nguy hiểm %s', (u) => expect(safeUrl(u)).toBe(''));
  it.each(['/vi/', '#contact', 'tel:+84828691313', 'https://zalo.me/1', 'mailto:a@b.vn'])('cho phép %s', (u) => expect(safeUrl(u)).toBe(u));
  it.each(['../x.webp', '/x.webp', 'a/../b.webp', 'a//b.webp', 'a/b.svg', 'a/b.webp/../../c', 'a\\b.webp', 'a/%2e%2e/b.webp'])('chặn khóa ảnh %s', (k) => expect(isMediaKey(k)).toBe(false));
  it('JSON-LD không thoát khỏi thẻ script', () => expect(jsonForScript({ a: '</script><script>alert(1)</script>' })).not.toContain('</script'));
  it('tách SQL và bỏ chú thích', () => expect(splitSql('-- x\nCREATE TABLE a (b);\nSELECT 1;')).toEqual(['CREATE TABLE a (b)', 'SELECT 1']));
});

describe('chọn ngôn ngữ ở trang gốc', () => {
  const live = ['vi', 'en', 'zh-cn'], UA = 'Mozilla/5.0 (iPhone)';
  const go = (accept: string | null, country: string | null = null, x = {}) => pickLang({ accept, country, userAgent: UA, live, ...x });
  it.each([
    ['vi-VN,vi;q=0.9,en;q=0.8', 'VN', 'vi'], ['vi-VN', 'CN', 'vi'], ['en-US,en;q=0.9', 'VN', 'en'], ['en-US,en;q=0.9,vi;q=0.8', 'VN', 'vi'], ['en-US,en;q=0.9,vi;q=0.8', 'US', 'en'],
    ['zh-CN,zh;q=0.9,en;q=0.8', 'CN', 'zh-cn'], ['zh-CN', 'VN', 'zh-cn'], ['zh-TW,zh;q=0.9', 'TW', 'zh-cn'], ['ko-KR,ko;q=0.9', 'KR', 'en'], ['ko-KR,ko;q=0.9,en;q=0.8', null, 'en'],
    [null, 'US', 'vi'], ['*', 'US', 'vi'], ['rác;;q=x,,', 'VN', 'vi'], ['en;q=0.1,zh-CN;q=0.9', 'US', 'zh-cn'], ['vi;q=0,en', 'US', 'en'],
  ])('%s ở %s → %s', (a, c, want) => expect(go(a, c)).toBe(want));
  it('lựa chọn của khách thắng, trừ khi ngôn ngữ đó đã ẩn hoặc không hợp lệ', () => {
    expect(go('vi', 'VN', { chosen: 'zh-cn' })).toBe('zh-cn'); expect(go('en', 'US', { chosen: 'ko' })).toBe('en'); expect(go('en', 'US', { chosen: '//evil.test' })).toBe('en');
  });
  it('Google và máy tạo ảnh xem trước nhận tiếng Việt', () => expect(go('en-US', 'US', { userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1)' })).toBe('vi'));
  it('ngôn ngữ mới bật được áp dụng ngay', () => { expect(go('ko-KR', 'KR', { live: [...live, 'ko'] })).toBe('ko'); expect(go('zh-HK', 'HK', { live: [...live, 'zh-tw'] })).toBe('zh-tw'); });
});

describe('kênh nhắn tin', () => {
  const v = { zalo: '0783126831', whatsapp: '0828691313', wechatQr: 'banners/qr.webp', wechatId: '' };
  it.each([['vi', ['zalo']], ['en', ['whatsapp', 'wechat', 'zalo']], ['zh-cn', ['wechat', 'whatsapp', 'zalo']]])('%s', (l, want) => expect(chatChannels(v, l)).toEqual(want));
  it('bật cho mọi ngôn ngữ hoặc để trống', () => { expect(chatChannels({ ...v, whatsappFor: 'all' }, 'vi')).toEqual(['zalo', 'whatsapp']); expect(chatChannels({}, 'en')).toEqual([]); });
  it.each([['0828691313', '84828691313'], ['+84828691313', '84828691313'], ['+8613800138000', '8613800138000'], ['008613800138000', '8613800138000']])('wa.me %s', (a, b) => expect(whatsappHref(a)).toBe(`https://wa.me/${b}`));
});

describe('bộ đếm lượt xem', () => {
  const ua = 'Mozilla/5.0 (iPhone)', self = ['saurienghandi.com'];
  it.each([['www.google.com.vn', 'google'], ['l.facebook.com', 'facebook'], ['zalo.me', 'zalo'], ['', 'direct'], ['blog.example.com', 'blog.example.com'], ['www.saurienghandi.com', null], ['evilgoogle.com', 'evilgoogle.com'], ['<script>', 'direct']])('nguồn %s → %s', (r, want) => expect(sourceOf({ referrer: r, ua, self })).toBe(want));
  it('utm và trình duyệt trong ứng dụng', () => { expect(sourceOf({ utm: 'Nhom-Zalo', referrer: 'l.facebook.com', ua, self })).toBe('nhom-zalo'); expect(sourceOf({ utm: 'facebook', ua, self })).toBe('facebook'); expect(sourceOf({ referrer: '', ua: `${ua} Zalo iOS`, self })).toBe('zalo'); expect(sourceOf({ ua: `${ua} MicroMessenger/8`, self })).toBe('wechat'); });
  it('đường dẫn', () => { expect(parsePath('/vi/products/ri6/', ['vi'])).toEqual({ lang: 'vi', section: 'products', slug: 'ri6' }); for (const p of ['/', '/ko/', '/vi/admin/', '/vi/products/a/b/', '/vi/%', null]) expect(parsePath(p, ['vi'])).toBeNull(); });
  it('ngày theo giờ Việt Nam', () => { expect(vnDay(new Date('2026-12-24T16:59:00Z'))).toBe('2026-12-24'); expect(vnDay(new Date('2026-12-24T17:00:00Z'))).toBe('2026-12-25'); expect(addDays('2026-03-01', -1)).toBe('2026-02-28'); });
});

describe('mật khẩu', () => {
  it('hash có muối, kiểm tra đúng sai', async () => {
    const a = await hashPassword('Durian-Farm-2026', 1), b = await hashPassword('Durian-Farm-2026', 1);
    expect(a).not.toBe(b);
    expect(await verifyPassword('Durian-Farm-2026', a)).toBe(true);
    expect(await verifyPassword('durian-farm-2026', a)).toBe(false);
    expect(await verifyPassword('x', 'hỏng')).toBe(false);
  });
  it('hash 2 lượt tạo ở Node vẫn kiểm tra được', async () => expect(await verifyPassword('Durian-Farm-2026', await hashPassword('Durian-Farm-2026', 2))).toBe(true));
  it('từ chối mật khẩu yếu', () => {
    expect(passwordProblem('ngan')).toBeTruthy(); expect(passwordProblem('aaaaaaaaaaaaaaa')).toBeTruthy(); expect(passwordProblem('password1234')).toBeTruthy();
    expect(passwordProblem('tinnguyen-2026x', 'tinnguyen@x.vn')).toBeTruthy(); expect(passwordProblem('Vuon-sau-rieng-xanh-88')).toBeNull();
  });
});

describe('lọc HTML', () => {
  it.each([
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<a href="javascript:alert(1)">x</a>', '<svg onload=alert(1)>', '<iframe src="https://x"></iframe>',
    '<p onclick="x()">a</p>', '<a href="java&#115;cript:alert(1)">x</a>', '<img src="https://evil.test/x.png">', '<math><mi xlink:href="javascript:x">', '<p style="background:url(javascript:x)">a</p>', '<img src="/media/../x.webp" onerror="x">',
  ])('làm sạch %s', (h) => { const o = sanitizeHtml(h); expect(o).not.toMatch(/<script|<svg|<iframe|<img|onerror=|onclick=|javascript:|style=/i); });
  it('giữ định dạng hợp lệ', () => { const h = '<h2>Tiêu đề</h2><p><strong>Đậm</strong> <a href="https://a.vn">link</a></p><img src="/media/news/a.webp" alt="x">'; expect(sanitizeHtml(h)).toBe(h); });
  it('đổi ảnh sang tên miền ảnh', () => expect(renderRichText('<img src="/media/news/a.webp" alt="">', 'https://img.x.vn')).toContain('src="https://img.x.vn/news/a.webp"'));
});

describe('dữ liệu nội dung', () => {
  it('toàn bộ nội dung gốc hợp lệ và xuất bản được', () => {
    for (const s of SEED) {
      const { data, problems } = normalizeEntry(kindOf(s.kind)!, s.data);
      expect(problems).toEqual([]);
      expect(publishProblems(kindOf(s.kind)!, data)).toEqual([]);
      expect(data).toEqual(s.data);
      expect(translationStatus(kindOf(s.kind)!, data)).toEqual({ vi: 'full', en: 'full', 'zh-cn': 'full' });
    }
  });
  it('tên trường không trùng trong một loại', () => { for (const k of KINDS) { const n = k.groups.flatMap((g) => [...(g.shared ?? []), ...(g.i18n ?? [])]).map((f) => f.name); expect(new Set(n).size).toBe(n.length); } });
  it('bỏ trường lạ, báo lỗi giá trị sai', () => {
    const { data, problems } = normalizeEntry(kindOf('product')!, { shared: { hack: 1, price: -5, image: 'http://evil/x.svg' }, i18n: { vi: { name: 'Ri6', evil: 'x' } } });
    expect(data.shared).not.toHaveProperty('hack'); expect(data.i18n.vi).not.toHaveProperty('evil');
    expect(problems.map((p) => p.field).sort()).toEqual(['image', 'price']); expect(data.i18n.vi!.slug).toBe('ri6');
  });
  it('phát hiện thiếu bản dịch', () => expect(translationStatus(kindOf('product')!, normalizeEntry(kindOf('product')!, { i18n: { vi: { name: 'A', summary: 'b' }, en: { name: 'A' } } }).data)).toEqual({ vi: 'full', en: 'partial', 'zh-cn': 'missing' }));
});

describe('ảnh', () => {
  it('đọc kích thước WebP', () => expect(inspectWebp(tinyWebp())).toEqual({ width: 1, height: 1 }));
  it('từ chối file giả, file ghép thêm dữ liệu', () => {
    expect(inspectWebp(new TextEncoder().encode('RIFF0000WEBP<script>alert(1)</script>........'))).toBeNull();
    const w = tinyWebp(), j = new Uint8Array(w.length + 20); j.set(w); expect(inspectWebp(j)).toBeNull();
    expect(inspectWebp(new Uint8Array())).toBeNull();
  });
  it('tự chọn thư mục', () => { expect(pickFolder('news', 'x')).toBe('news'); expect(pickFolder('../etc', 'sau-rieng-cap-dong')).toBe('frozen'); expect(pickFolder('', 'kho-lanh-1')).toBe('warehouse'); expect(pickFolder('', 'ri6')).toBe('products'); });
});

describe('tin tức', () => {
  const now = new Date('2026-12-22T03:00:00Z');
  const item = (t: string, u: string, d = 'Mon, 21 Dec 2026 00:30:00 GMT') => `<item><title>${t}</title><link>${u}</link><pubDate>${d}</pubDate><source url="x">Báo A</source></item>`;
  it('đọc RSS, giải mã, bỏ tên báo ở cuối tiêu đề', () => {
    const r = parseRss(`<rss><channel><title>G</title>${item('Gi&#225; s&amp;p - Báo A', 'https://news.google.com/1')}${item('<![CDATA[Tin <b>hai</b>]]>', 'https://news.google.com/2')}${item('cũ', 'https://news.google.com/3', 'Mon, 02 Nov 2026 00:00:00 GMT')}${item('xấu', 'javascript:alert(1)')}</channel></rss>`, now);
    expect(r.map((x) => x.title)).toEqual(['Giá s&p', 'Tin hai']); expect(r[0]!.source).toBe('Báo A');
  });
  it('báo lỗi khi không phải RSS', () => expect(() => parseRss('<html>captcha</html>', now)).toThrow());
  it('khóa chống trùng bỏ qua dấu câu, hoa thường', () => expect(titleKey('Giá Sầu Riêng: “tăng”!')).toBe(titleKey('giá sầu riêng tăng')));
  it.each(['http://a.vn/rss', 'https://localhost/x', 'https://127.0.0.1/', 'https://[::1]/', 'https://metadata.internal/', 'https://10.0.0.1/', 'https://a.vn:8080/', 'https://u:p@a.vn/', 'https://2130706433/', 'file:///etc/passwd'])('chặn SSRF %s', (u) => expect(() => assertPublicUrl(u)).toThrow());
});

describe('bản đồ Google Maps', () => {
  const settingsKind = kindOf('settings')!;
  it('tọa độ mặc định đúng cơ sở Hân Di, có trong dữ liệu gốc', () => {
    expect(MAP_DEFAULT).toEqual({ lat: 11.4156996, lng: 107.6726387 });
    expect(SEED.find((x) => x.id === 'settings')!.data.shared).toMatchObject({ mapEnabled: true, mapLatitude: 11.4156996, mapLongitude: 107.6726387 });
  });
  it('database đã khởi tạo (thiếu trường mới) vẫn nhận mặc định, không đụng giá trị đã có', () => {
    const old = { shared: { hotline: '0828691313', zalo: '' }, i18n: {} };
    const filled = withDefaults(settingsKind, old);
    expect(filled.shared).toMatchObject({ hotline: '0828691313', mapEnabled: true, mapLatitude: 11.4156996, mapLongitude: 107.6726387 });
    expect(old.shared).not.toHaveProperty('mapEnabled');
    expect(withDefaults(settingsKind, { shared: { mapEnabled: false, mapLatitude: 10.5 }, i18n: {} }).shared).toMatchObject({ mapEnabled: false, mapLatitude: 10.5 });
  });
  it('lưu cài đặt từ dữ liệu cũ không tắt bản đồ; kiểm tra phạm vi tọa độ', () => {
    const base = structuredClone(SEED.find((x) => x.id === 'settings')!.data);
    for (const k of ['mapEnabled', 'mapLatitude', 'mapLongitude']) delete (base.shared as Record<string, unknown>)[k];
    const { data, problems } = normalizeEntry(settingsKind, base);
    expect(problems).toEqual([]);
    expect(data.shared).toMatchObject({ mapEnabled: true, mapLatitude: 11.4156996, mapLongitude: 107.6726387 });
    const bad = normalizeEntry(settingsKind, { ...base, shared: { ...base.shared, mapLatitude: 95, mapLongitude: -200 } });
    expect(bad.problems.map((p) => p.field).sort()).toEqual(['mapLatitude', 'mapLongitude']);
    expect(normalizeEntry(settingsKind, { ...base, shared: { ...base.shared, mapLatitude: -33.8, mapLongitude: -70.6 } }).problems).toEqual([]);
    expect(normalizeEntry(settingsKind, { ...base, shared: { ...base.shared, newsLimit: -1 } }).problems[0]?.message).toContain('không âm');
  });
  it.each([['vi', 'vi'], ['en', 'en'], ['zh-cn', 'zh-CN']] as const)('link nhúng, mở bản đồ, chỉ đường theo ngôn ngữ %s', (lang, hl) => {
    const m = mapLinks({ mapEnabled: true, mapLatitude: 11.4156996, mapLongitude: 107.6726387 }, lang)!;
    expect(m.embed).toBe(`https://maps.google.com/maps?q=11.4156996%2C107.6726387&hl=${hl}&z=16&output=embed`);
    expect(m.open).toBe(`https://www.google.com/maps/search/?api=1&query=11.4156996%2C107.6726387&hl=${hl}`);
    expect(m.directions).toBe(`https://www.google.com/maps/dir/?api=1&destination=11.4156996%2C107.6726387&hl=${hl}`);
    expect(m.embed).not.toMatch(/key=/);
  });
  it('tắt bản đồ hoặc tọa độ hỏng thì không hiện', () => {
    expect(mapLinks({ mapEnabled: false, mapLatitude: 11.4, mapLongitude: 107.6 }, 'vi')).toBeNull();
    expect(mapLinks({ mapEnabled: true, mapLatitude: null, mapLongitude: 107.6 }, 'vi')).toBeNull();
    expect(mapLinks({ mapEnabled: true, mapLatitude: 'x', mapLongitude: 107.6 }, 'vi')).toBeNull();
    expect(mapLinks({ mapEnabled: true, mapLatitude: 91, mapLongitude: 107.6 }, 'vi')).toBeNull();
  });
  it('CSP trang công khai cho phép iframe Google Maps, vẫn chặn object và nhúng ngược', () => {
    for (const o of ['https://maps.google.com', 'https://www.google.com']) expect(cspAllowsFrame(PUBLIC_CSP, o)).toBe(true);
    expect(PUBLIC_CSP).toContain("object-src 'none'");
    expect(PUBLIC_CSP).toContain("frame-ancestors 'self'");
    expect(cspAllowsFrame("default-src 'self'", 'https://maps.google.com')).toBe(false);
  });
});

describe('giao diện website', () => {
  it('4 giao diện, mặc định cổ điển; giá trị hỏng quay về cổ điển', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['classic', 'a', 'b', 'c']);
    expect(parseTheme(undefined)).toEqual({ id: 'classic', accent: '', motion: true });
    expect(parseTheme('{hỏng')).toMatchObject({ id: 'classic' });
    expect(parseTheme(JSON.stringify({ id: 'x', accent: 'red', motion: 'no' }))).toEqual({ id: 'classic', accent: '', motion: true });
    expect(parseTheme(JSON.stringify({ id: 'b', accent: '#ABCDEF', motion: false }))).toEqual({ id: 'b', accent: '#abcdef', motion: false });
  });
  it('kiểm tra dữ liệu Admin gửi lên', () => {
    expect(validateTheme({ id: 'c', accent: '#F5C400' })).toEqual({ id: 'c', accent: '#f5c400', motion: true });
    expect(() => validateTheme({ id: 'z' })).toThrow('Giao diện');
    expect(() => validateTheme({ id: 'a', accent: 'url(x)' })).toThrow('Màu nhấn');
    expect(() => validateTheme({ id: 'a', accent: '#fff;}body{' })).toThrow('Màu nhấn');
  });
  it('màu chữ trên nút đủ tương phản với màu nhấn', () => {
    expect(onAccent('#f5c400')).toBe('#111a15'); expect(onAccent('#2266aa')).toBe('#ffffff'); expect(onAccent('#2f7a35')).toBe('#ffffff');
  });
  it('mỗi giao diện có font tiếng Việt, không cần API key', () => {
    for (const t of THEMES.filter((x) => x.id !== 'classic')) { expect(t.fonts).toMatch(/Be\+Vietnam\+Pro/); expect(t.fonts).not.toMatch(/key=/); }
  });
});
