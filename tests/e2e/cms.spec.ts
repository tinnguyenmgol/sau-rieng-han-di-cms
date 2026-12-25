import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const TOKEN = 'e2e-bootstrap-token-000', PW = 'Vuon-sau-rieng-xanh-88', ADMIN = 'chu@handi.vn';
const cf = process.env.E2E_TARGET === 'cloudflare';
test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ page }) => {
  await page.route(/googletagmanager\.com/, (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__gtm=1' }));
  await page.route(/^https:\/\/(maps|www)\.google\.com\//, (r) => r.fulfill({ contentType: 'text/html', body: '<p>map</p>' }));
});

async function login(page: Page, email = ADMIN, pw = PW) {
  await page.goto('/admin/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(pw);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
}
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();

async function checkOriginal(page: Page) {
  for (const lang of ['vi', 'en', 'zh-cn']) {
    const old = readFileSync(`tests/fixtures/original-${lang}.html`, 'utf8');
    const html = await (await page.request.get(`/${lang}/`)).text();
    const now = decode(html.replace(/<[^>]+>/g, '\n').replace(/\s+/g, ' '));
    for (const raw of old.replace(/<[^>]+>/g, '\n').split('\n').map(decode).filter(Boolean)) {
      const text = raw.replace(/^\d\d \/ (?!HÂN DI$)/, '');
      expect(now, `${lang}: mất nội dung "${raw}"`).toContain(text.replace(/\s+/g, ' '));
    }
    for (const [, src] of old.matchAll(/<img src="([^"]+)"/g)) expect(html, `${lang}: mất ảnh ${src}`).toContain(src!.replace('https://img.saurienghandi.com/', '/media/'));
    expect(html).toContain('tel:+84828691313');
  }
}

test('website chạy trước khi khởi tạo CMS và không mất nội dung cũ', async ({ page }) => { await checkOriginal(page); });

test('bản đồ Google Maps ở phần Liên hệ: 3 ngôn ngữ, lazy, responsive, CSP cho phép', async ({ page }) => {
  const names = { vi: ['Chỉ đường đến cơ sở', 'Mở Google Maps', 'vi'], en: ['Get directions', 'Open in Google Maps', 'en'], 'zh-cn': ['导航到工厂', '在 Google 地图中打开', 'zh-CN'] } as const;
  for (const [lang, [dir, open, hl]] of Object.entries(names)) {
    const res = await page.goto(`/${lang}/`);
    const csp = res!.headers()['content-security-policy'] ?? '';
    expect(csp).not.toMatch(/(^|;)\s*(default-src|frame-src|child-src)\b/);
    const frame = page.locator('#contact .map iframe');
    await expect(frame).toHaveAttribute('loading', 'lazy');
    await expect(frame).toHaveAttribute('src', `https://maps.google.com/maps?q=11.4156996%2C107.6726387&hl=${hl}&z=16&output=embed`);
    await expect(frame).toHaveAttribute('title', /.+/);
    await expect(page.getByRole('link', { name: dir })).toHaveAttribute('href', `https://www.google.com/maps/dir/?api=1&destination=11.4156996%2C107.6726387&hl=${hl}`);
    await expect(page.getByRole('link', { name: open })).toHaveAttribute('href', /maps\/search\/\?api=1&query=11\.4156996%2C107\.6726387/);
    await expect(page.locator('#contact a[href^="tel:+84828691313"]')).toHaveCount(1);
  }
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto('/vi/#contact');
  expect(Math.round((await page.locator('#contact .map iframe').boundingBox())!.height)).toBe(400);
  await page.setViewportSize({ width: 390, height: 800 }); await page.goto('/vi/#contact');
  const box = (await page.locator('#contact .map iframe').boundingBox())!;
  expect(Math.round(box.height)).toBe(280); expect(box.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
});

test('khởi tạo Admin đầu tiên', async ({ page }) => {
  await page.goto('/admin/');
  await page.getByLabel('Mã CMS_TOKEN').fill(TOKEN);
  await page.getByLabel('Họ tên').fill('Chủ Hân Di');
  await page.getByLabel('Email đăng nhập').fill(ADMIN);
  await page.getByLabel('Mật khẩu', { exact: false }).first().fill(PW);
  await page.getByLabel('Nhập lại mật khẩu').fill(PW);
  await page.getByRole('button', { name: 'Tạo tài khoản Admin' }).click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await expect(page.locator('.tile').first()).toContainText('3');
  const cookie = (await page.context().cookies()).find((c) => c.name.endsWith('handi_session'))!;
  expect(cookie.httpOnly).toBe(true); expect(cookie.sameSite).toBe('Lax');
  await checkOriginal(page);
});

test('SEO, GTM, sitemap, robots trên mọi trang', async ({ page }) => {
  const sm = await (await page.request.get('/sitemap.xml')).text();
  const paths = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect(paths.length).toBe(12 + 21 + 6);
  const titles = new Set<string>();
  for (const p of paths) {
    const r = await page.request.get(p), h = await r.text();
    expect(r.status(), p).toBe(200);
    expect(h, p).toContain('GTM-PS5JGD2H'); expect(h, p).not.toContain('<iframe src="https://www.googletagmanager.com');
    expect(h, p).toMatch(/<link rel="canonical" href="http[^"]+"/); expect((h.match(/rel="alternate"/g) ?? []).length, p).toBe(4);
    expect((h.match(/<h1/g) ?? []).length, `${p} h1`).toBe(1); expect(h, p).toContain('og:image');
    for (const [, j] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) expect(() => JSON.parse(j!)).not.toThrow();
    titles.add(`${p.split('/')[1]}${/<title>([^<]+)/.exec(h)?.[1]}`);
  }
  expect(titles.size).toBe(paths.length);
  expect(await (await page.request.get('/robots.txt')).text()).toContain('Sitemap:');
  for (const [from, to] of [['/vi', '/vi/'], ['/en/news', '/en/news/']]) { const r = await page.request.get(from!, { maxRedirects: 0 }); expect(r.status()).toBe(301); expect(r.headers().location).toMatch(new RegExp(`${to}$`)); }
  const nf = await page.request.get('/vi/khong-ton-tai/'); expect(nf.status()).toBe(404); expect(await nf.text()).toContain('Không tìm thấy trang');
  const adm = await page.request.get('/admin/'); expect(adm.headers()['cache-control']).toContain('no-store'); expect(adm.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  // Google chỉ được tải sau khi khách đồng ý
  const gtm = () => page.evaluate(() => (window as any).__gtm), box = page.locator('#cookie-box');
  let hits = 0; page.on('request', (r) => { if (/googletagmanager|google-analytics/.test(r.url())) hits++; });
  await page.goto('/vi/'); await expect(box).toBeVisible(); await page.waitForLoadState('load'); expect(hits).toBe(0);
  await box.getByRole('button', { name: 'Từ chối' }).click(); await expect(box).toBeHidden();
  await page.goto('/vi/products/'); await expect(box).toBeHidden(); expect(hits).toBe(0);
  await page.getByRole('button', { name: 'Lựa chọn cookie' }).click(); await box.getByRole('button', { name: 'Đồng ý' }).click();
  await expect.poll(gtm).toBe(1); await expect(box).toBeHidden();
  await page.goto('/vi/'); await expect.poll(gtm).toBe(1); await expect(box).toBeHidden();
  await page.evaluate(() => { document.cookie = '_ga=GA1.1; path=/'; });
  await page.getByRole('button', { name: 'Lựa chọn cookie' }).click(); await Promise.all([page.waitForEvent('load'), box.getByRole('button', { name: 'Từ chối' }).click()]);
  expect(await gtm()).toBeUndefined(); expect(await page.evaluate(() => document.cookie)).not.toContain('_ga');
});

test('sửa trang chủ: nháp, xem trước, xuất bản lên website', async ({ page, browser }) => {
  await login(page);
  await page.getByRole('link', { name: 'Sửa trang chủ' }).click();
  await page.getByLabel('Tiêu đề lớn').fill('Sầu riêng Hân Di, bản thử');
  await page.getByRole('tab', { name: 'Tiếng Anh' }).click();
  await page.getByLabel('Tiêu đề lớn').fill('Han Di durian test');
  await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(page.getByText('Đã lưu bản nháp.')).toBeVisible();
  const anon = await (await browser.newContext()).newPage();
  await anon.goto('/en/?preview=1');
  await expect(anon.locator('h1')).toHaveText('Integrated durian solutions');
  const [pv] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Xem trước' }).click()]);
  await expect(pv.locator('h1')).toHaveText('Han Di durian test'); await expect(pv.locator('.preview-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  await expect(page.getByText('Website đã cập nhật')).toBeVisible();
  await anon.goto('/en/'); await expect(anon.locator('h1')).toHaveText('Han Di durian test');
  await anon.goto('/vi/'); await expect(anon.locator('h1')).toHaveText('Sầu riêng Hân Di, bản thử');
  await page.getByRole('button', { name: 'Lịch sử' }).click();
  await page.locator('.history li', { hasText: 'Nội dung gốc' }).getByRole('button').click();
  await expect(page.getByText('Đã khôi phục về bản nháp.')).toBeVisible();
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  await expect(page.getByText('Website đã cập nhật')).toBeVisible();
  await anon.goto('/vi/'); await expect(anon.locator('h1')).toHaveText('Giải pháp toàn diện về sầu riêng');
});

test('thêm sản phẩm có ảnh tải lên và mô tả định dạng', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Thêm sản phẩm' }).click();
  await page.getByLabel('Tên sản phẩm').fill('Sầu riêng Ri6 thử nghiệm');
  await page.getByLabel('Mô tả ngắn').fill('Mô tả ngắn của sản phẩm');
  await page.getByRole('textbox', { name: 'Mô tả chi tiết' }).click();
  await page.keyboard.type('Đoạn nội dung chi tiết');
  await page.getByLabel('Sản phẩm nổi bật').check();
  await page.getByRole('button', { name: 'Chọn ảnh', exact: true }).first().click();
  // PNG 2400x1200 sinh trong trình duyệt để kiểm tra thu nhỏ và chuyển WebP
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1200; const g = c.getContext('2d')!; g.fillStyle = '#2a7'; g.fillRect(0, 0, 2400, 1200); g.fillStyle = '#fc0'; g.fillRect(200, 200, 900, 600); return c.toDataURL('image/png').split(',')[1]!; });
  await page.getByTestId('file-input').setInputFiles({ name: 'Sầu Riêng Ri6 (1).png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const img = page.locator('.image-field img').first();
  await expect(img).toHaveAttribute('src', /\/media\/products\/sau-rieng-ri6-1-[0-9a-f]{6}\.webp$/);
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([1600, 800]);
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  await expect(page.getByText('Website đã cập nhật')).toBeVisible();
  await page.goto('/vi/'); await expect(page.locator('#products')).toContainText('Sầu riêng Ri6 thử nghiệm');
  await page.goto('/vi/products/sau-rieng-ri6-thu-nghiem/');
  await expect(page.locator('h1')).toHaveText('Sầu riêng Ri6 thử nghiệm'); await expect(page.locator('.prose')).toContainText('Đoạn nội dung chi tiết'); await expect(page.locator('.detail .price')).toHaveText('Liên hệ báo giá');
  expect(await page.locator('.detail-head img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1600);
  await page.goto('/en/products/sau-rieng-ri6-thu-nghiem/'); await expect(page.locator('.notice')).toBeVisible(); await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/vi\/products\/sau-rieng-ri6-thu-nghiem\/$/);
});

test('Safari: chuyển WebP bằng WASM khi trình duyệt không hỗ trợ', async ({ page }) => {
  await page.addInitScript(() => { const o = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (cb, _t, q) { o.call(this, cb, 'image/png', q); }; });
  await login(page);
  await page.getByRole('link', { name: 'Hình ảnh', exact: false }).first().click();
  await page.getByTestId('file-input').setInputFiles('public/assets/favicon.png');
  await expect(page.getByText('Đã tải lên 1 ảnh.')).toBeVisible();
  await page.locator('.grid-media .thumb', { hasText: 'favicon' }).click();
  await expect(page.locator('.modal')).toContainText('Chưa được dùng ở đâu');
});

test('kéo thả nhiều ảnh vào thư viện', async ({ page }) => {
  await login(page);
  await page.goto('/admin/#/media');
  const files = ['pulp', 'store'].map((n) => ({ n: `${n}.webp`, b: readFileSync(`public/assets/${n}.webp`).toString('base64') }));
  const dt = await page.evaluateHandle((fs) => { const d = new DataTransfer(); for (const f of fs) d.items.add(new File([Uint8Array.from(atob(f.b), (c) => c.charCodeAt(0))], f.n, { type: 'image/webp' })); return d; }, files);
  await page.locator('.drop').dispatchEvent('drop', { dataTransfer: dt });
  await expect(page.getByText('Đã tải lên 2 ảnh.')).toBeVisible();
});

test('phân quyền: Viewer chỉ xem, phải đổi mật khẩu lần đầu', async ({ page, browser }) => {
  await login(page);
  await page.getByRole('link', { name: 'Nhân viên' }).click();
  await page.getByRole('button', { name: 'Thêm nhân viên' }).click();
  await page.getByLabel('Họ tên').fill('Nhân viên xem'); await page.getByLabel('Email').fill('xem@handi.vn'); await page.getByLabel('Mật khẩu tạm').fill('Mat-ma-tam-thoi-01');
  await page.locator('.modal').getByLabel('Vai trò').selectOption('viewer'); await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.locator('.cards')).toContainText('xem@handi.vn');
  const v = await (await browser.newContext()).newPage();
  await login(v, 'xem@handi.vn', 'Mat-ma-tam-thoi-01');
  await v.getByLabel('Mật khẩu tạm được cấp').fill('Mat-ma-tam-thoi-01'); await v.getByLabel('Mật khẩu mới', { exact: false }).first().fill(PW); await v.getByLabel('Nhập lại mật khẩu mới').fill(PW);
  await v.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(v.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await expect(v.getByRole('link', { name: 'Nhân viên', exact: true })).toHaveCount(0);
  await v.goto('/admin/#/edit/home'); await expect(v.getByLabel('Tiêu đề lớn')).toBeDisabled(); await expect(v.getByRole('button', { name: 'Xuất bản' })).toHaveCount(0);
  await v.getByRole('button', { name: 'Đăng xuất' }).click(); await expect(v.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
});

test('thêm ngôn ngữ, dịch toàn bộ bằng AI, bật lên website rồi ẩn', async ({ page, browser }) => {
  test.skip(cf, 'AI giả chỉ chạy trong máy chủ Node');
  await login(page);
  await page.goto('/admin/#/ai');
  await page.getByLabel('Nhà cung cấp').selectOption('openrouter'); await page.getByLabel('API key').fill('sk-or-v1-chi-de-kiem-thu'); await page.locator('input[list=ai-models]').fill('a/b');
  await page.getByRole('button', { name: 'Lưu cài đặt' }).click(); await expect(page.getByText('Đã lưu cài đặt AI.')).toBeVisible();
  await page.getByRole('link', { name: 'Ngôn ngữ', exact: true }).click();
  await page.getByLabel('Chọn ngôn ngữ').selectOption('ko'); await page.getByRole('button', { name: 'Thêm và dịch bằng AI' }).click();
  const anon = await (await browser.newContext()).newPage();
  expect((await anon.request.get('/ko/', { maxRedirects: 0 })).status()).toBe(302);
  await page.getByRole('button', { name: 'Bắt đầu dịch' }).click();
  await expect(page.getByRole('heading', { name: 'Đã dịch xong: Tiếng Hàn' })).toBeVisible({ timeout: 40_000 });
  await page.locator('.lang-row', { hasText: 'Tiếng Hàn' }).getByRole('button', { name: 'Bật hiển thị' }).click();
  await page.locator('.modal').getByRole('button', { name: 'Bật' }).click(); await expect(page.getByText('Đã bật trên website.')).toBeVisible();
  await anon.goto('/ko/'); await expect(anon.locator('h1')).toHaveText('KR Giải pháp toàn diện về sầu riêng'); await expect(anon.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(anon.locator('link[hreflang=ko]')).toHaveCount(1); await expect(anon.locator('#products')).toContainText('KR Xem tất cả sản phẩm');
  await anon.goto('/vi/'); await expect(anon.locator('.langs a')).toHaveCount(4);
  await page.getByLabel('Chọn ngôn ngữ').selectOption('ja'); await page.getByRole('button', { name: 'Thêm và dịch bằng AI' }).click(); await page.getByRole('button', { name: 'Bắt đầu dịch' }).click();
  await expect(page.getByRole('heading', { name: 'Đã dịch xong: Tiếng Nhật' })).toBeVisible({ timeout: 40_000 });
  await page.locator('.lang-row', { hasText: 'Tiếng Nhật' }).getByRole('button', { name: 'Bật hiển thị' }).click(); await page.locator('.modal').getByRole('button', { name: 'Bật' }).click();
  await expect(page.locator('.lang-row', { hasText: 'Tiếng Nhật' })).toContainText('Đang hiển thị');
  for (const width of [1280, 360]) {
    await anon.setViewportSize({ width, height: 800 }); await anon.goto('/ko/products/');
    await anon.locator('.lang-menu summary').click(); await expect(anon.locator('.lang-menu a')).toHaveCount(5); await expect(anon.locator('.lang-menu a').last()).toBeInViewport();
    expect(await anon.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await anon.screenshot({ path: `${process.env.SHOTS}/menu-${width}.png` });
  }
  await anon.locator('.lang-menu a', { hasText: '日本語' }).click(); await expect(anon).toHaveURL(/\/ja\/products\/$/);
  if (process.env.SHOTS) { await page.screenshot({ path: `${process.env.SHOTS}/langs.png` }); await page.goto('/admin/#/edit/product-fresh'); await page.getByRole('tab', { name: 'Tiếng Hàn' }).click(); await page.screenshot({ path: `${process.env.SHOTS}/edit.png` }); await page.goto('/admin/#/languages'); }
  for (const n of ['Tiếng Hàn', 'Tiếng Nhật']) { await page.locator('.lang-row', { hasText: n }).getByRole('button', { name: 'Bỏ' }).click(); await page.locator('.modal').getByRole('button', { name: 'Bỏ ngôn ngữ' }).click(); await expect(page.locator('.lang-row', { hasText: n })).toHaveCount(0); }
  const old = await anon.request.get('/ko/products/abc/', { maxRedirects: 0 }); expect(old.status()).toBe(302); expect(old.headers().location).toMatch(/\/vi\/products\/$/);
  await page.goto('/admin/#/ai'); await page.getByRole('button', { name: 'Xóa key' }).click(); await page.locator('.modal').getByRole('button', { name: 'Xóa key' }).click(); await expect(page.getByText('Đã xóa API key.')).toBeVisible();
});

test('sao lưu, phục hồi qua giao diện', async ({ page }) => {
  await login(page);
  await page.goto('/admin/#/backup');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải JSON' }).click()]);
  const file = await d.path();
  expect(readFileSync(file, 'utf8')).not.toContain('pbkdf2');
  await page.getByLabel('File sao lưu').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(file) });
  await page.getByRole('button', { name: 'Phục hồi từ file' }).click();
  await page.locator('.modal').getByRole('button', { name: 'Phục hồi' }).click();
  await expect(page.getByText('Đã phục hồi dữ liệu.')).toBeVisible({ timeout: 20_000 });
  await page.goto('/vi/'); await expect(page.locator('#products')).toContainText('Ri6 thử nghiệm');
});

test('pháp lý: tin báo chí tắt sẵn, có trang chính sách và link ở chân trang', async ({ page }) => {
  await page.goto('/vi/'); await expect(page.locator('[data-market-news]')).toHaveCount(0);
  await expect(page.locator('footer')).toContainText('Trang thông tin điện tử nội bộ');
  await page.goto('/vi/news/'); await expect(page.locator('[data-market-news]')).toHaveCount(0); await expect(page.locator('h1')).toHaveCount(1);
  await page.locator('footer').getByRole('link', { name: 'Chính sách bảo vệ thông tin cá nhân' }).click();
  await expect(page.locator('h1')).toHaveText('Chính sách bảo vệ thông tin cá nhân'); await expect(page.locator('.prose')).toContainText('5801569566');
  await page.goto('/zh-cn/complaints/'); await expect(page.locator('h1')).toHaveText('投诉受理');
  expect(await (await page.request.get('/sitemap.xml')).text()).toContain('/vi/privacy/');
});

test('tự chọn ngôn ngữ: trang gốc theo máy, link cụ thể chỉ gợi ý, nhớ lựa chọn', async ({ browser }) => {
  const open = async (locale: string, timezoneId: string) => { const c = await browser.newContext({ locale, timezoneId }); await c.route(/google|gstatic/, (r) => r.fulfill({ body: '' })); return c.newPage(); };
  const us = await open('en-US', 'America/New_York'), tip = us.locator('#lang-tip');
  const r = await us.request.get('/?utm_source=x', { maxRedirects: 0, headers: { 'Accept-Language': 'en-US,en;q=0.9' } }); expect(r.status()).toBe(302); expect(r.headers()['cache-control']).toContain('no-store'); expect(r.headers().location).toBe('/en/?utm_source=x');
  await us.goto('/'); await expect(us).toHaveURL(/\/en\/$/); await expect(tip).toBeHidden();
  await us.goto('/vi/products/'); await expect(us).toHaveURL(/\/vi\/products\/$/); await expect(tip).toHaveText(/View this page in English/);
  await tip.getByRole('link').click(); await expect(us).toHaveURL(/\/en\/products\/$/); await expect(tip).toBeHidden();
  await us.locator('.langs a[data-lang=zh-cn]').click(); await expect(us).toHaveURL(/\/zh-cn\/products\/$/); await us.goto('/'); await expect(us).toHaveURL(/\/zh-cn\/$/); await expect(tip).toBeHidden();
  const cn = await open('zh-CN', 'Asia/Shanghai'); await cn.goto('/'); await expect(cn).toHaveURL(/\/zh-cn\/$/);
  await cn.goto('/vi/'); await cn.locator('#lang-tip button').click(); await cn.reload(); await expect(cn.locator('#lang-tip')).toBeHidden();
  const kr = await open('ko-KR', 'Asia/Seoul'); await kr.goto('/'); await expect(kr).toHaveURL(/\/en\/$/);
  const vn = await open('en-US', 'Asia/Saigon'); await vn.goto('/'); await expect(vn).toHaveURL(/\/en\/$/); await expect(vn.locator('#lang-tip')).toContainText('Xem trang này bằng tiếng Việt');
  const v = await open('vi-VN', 'Asia/Saigon'); await v.goto('/'); await expect(v).toHaveURL(/\/vi\/$/); await expect(v.locator('#lang-tip')).toBeHidden();
});

test('WhatsApp và WeChat: cài trong CMS, hiện đúng ngôn ngữ, mở mã QR', async ({ page, browser }) => {
  await login(page); await page.goto('/admin/#/edit/settings'); const g = page.locator('.group', { has: page.locator('summary', { hasText: /^Liên hệ$/ }) }); await g.locator('summary').first().click();
  await g.getByLabel('Số WhatsApp').fill('0828 691 313'); await g.getByLabel('WeChat ID', { exact: true }).fill('handi-test'); await g.getByLabel('Link WeChat').fill('https://u.wechat.com/abc?s=2');
  await g.locator('.field', { hasText: 'Mã QR WeChat' }).getByRole('button', { name: 'Chọn ảnh' }).click(); await page.getByTestId('file-input').setInputFiles('public/assets/logo.webp'); await expect(g.locator('.field', { hasText: 'Mã QR WeChat' }).locator('img')).toBeVisible();
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click(); await expect(page.getByText('Đã xuất bản. Website đã cập nhật.')).toBeVisible();
  const a = await (await browser.newContext({ viewport: { width: 375, height: 760 } })).newPage(); await a.route(/google|gstatic/, (r) => r.fulfill({ body: '' }));
  await a.goto('/vi/'); await expect(a.locator('[data-wechat]')).toHaveCount(0); await expect(a.locator('a[href*="wa.me"]')).toHaveCount(0);
  await a.goto('/en/'); await expect(a.locator('.float-cta a[href="https://wa.me/84828691313"]')).toBeVisible(); await expect(a.locator('#contact [data-wechat]')).toHaveText('WeChat · handi-test');
  await a.goto('/zh-cn/products/'); await a.locator('.float-cta [data-wechat]').click(); const d = a.locator('#wechat-box'); await expect(d).toBeVisible(); await expect(d.locator('img')).toBeVisible(); await expect(d).toContainText('handi-test');
  await expect(d.getByRole('link', { name: '打开微信' })).toHaveAttribute('href', 'https://u.wechat.com/abc?s=2'); await d.locator('.wechat-close').click(); await expect(d).toBeHidden();
  expect(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('thống kê: đếm lượt xem và lượt bấm liên hệ mà không đặt cookie', async ({ page, browser }) => {
  const c = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', viewport: { width: 390, height: 800 } }); await c.route(/google|gstatic/, (r) => r.fulfill({ body: '' })); const v = await c.newPage();
  const sent = (t: string) => v.waitForResponse((r) => r.url().endsWith('/api/hit') && (r.request().postData() ?? '').includes(`"${t}"`));
  await Promise.all([sent('view'), v.goto('/vi/?utm_source=nhom-zalo-tet')]); expect((await c.cookies()).length).toBe(0);
  await v.evaluate(() => document.addEventListener('click', (e) => e.preventDefault())); await Promise.all([sent('contact'), v.locator('.float-cta a[href^="tel:"]').click()]);
  await Promise.all([sent('view'), v.goto('/vi/products/sau-rieng-cap-dong/')]);
  await login(page); await page.getByRole('link', { name: 'Thống kê', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Lượt xem mỗi ngày' })).toBeVisible();
  await expect(page.locator('.rank')).toContainText(['Gọi điện']); await expect(page.locator('.panel', { hasText: 'Khách vào từ đâu' })).toContainText('nhom-zalo-tet'); await expect(page.locator('.panel', { hasText: 'Trang được xem nhiều' })).toContainText('Sầu riêng cấp đông');
  await page.locator('.chart g').last().hover(); await expect(page.locator('.chart .tooltip')).toContainText('lượt xem');
  await page.setViewportSize({ width: 360, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('hướng dẫn: nút ở từng màn hình, ghi chú từng phần, tìm không dấu', async ({ page }) => {
  await login(page); await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  for (const [hash, title] of [['#/stats', 'Thống kê'], ['#/list/product', 'Sản phẩm'], ['#/list/post', 'Bài viết'], ['#/media', 'Hình ảnh'], ['#/news', 'Tin thị trường'], ['#/languages', 'Ngôn ngữ'], ['#/theme', 'Giao diện'], ['#/ai', 'Viết bài bằng AI'], ['#/users', 'Nhân viên'], ['#/audit', 'Nhật ký'], ['#/backup', 'Sao lưu'], ['#/edit/settings', 'Cài đặt doanh nghiệp']]) {
    await page.goto(`/admin/${hash}`); await page.getByRole('button', { name: '? Hướng dẫn' }).click(); await expect(page.locator('.modal h2')).toHaveText(`Hướng dẫn: ${title}`); await page.getByRole('button', { name: 'Đóng' }).click();
  }
  await page.goto('/admin/#/edit/home'); await page.locator('.group').first().getByText('Hướng dẫn phần này').click(); await expect(page.locator('.tip').first()).toContainText('Khối đầu tiên khách nhìn thấy');
  await page.getByRole('link', { name: 'Hướng dẫn', exact: true }).click(); await page.getByLabel('Tìm trong hướng dẫn').fill('doi so dien thoai');
  await expect(page.locator('.guide h3', { hasText: 'Đổi số điện thoại hoặc Zalo' })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('responsive: không tràn ngang, menu điện thoại, ảnh tải được, không lỗi JavaScript', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const p of ['/vi/', '/zh-cn/', '/vi/news/', '/vi/privacy/', '/en/complaints/', '/vi/products/', '/vi/products/sau-rieng-trai-tuoi/', '/vi/services/cap-dong/']) {
      await page.goto(p);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${p} ${width}px`).toBeLessThanOrEqual(0);
      if (!cf) expect(await page.evaluate(async () => { const l = [...document.images]; for (const i of l) i.loading = 'eager'; await Promise.all(l.map((i) => i.decode().catch(() => 0))); return l.filter((i) => !i.naturalWidth).map((i) => i.src); }), p).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 360, height: 800 }); await page.goto('/vi/');
  await expect(page.locator('.nav-links')).toBeHidden(); await page.locator('.menu-button').click(); await expect(page.locator('.nav-links')).toBeVisible();
  await login(page); await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  for (const h of ['#/', '#/list/product', '#/edit/home', '#/edit/settings', '#/media', '#/news', '#/users', '#/languages', '#/backup', '#/account', '#/audit']) {
    await page.goto(`/admin/${h}`); await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `admin ${h}`).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test('giao diện: Admin xem trước, áp dụng, tùy chỉnh; khách chỉ thấy giao diện đã áp dụng', async ({ page, browser }) => {
  const visitor = await browser.newPage();
  await visitor.route(/googletagmanager\.com|fonts\.(googleapis|gstatic)\.com|^https:\/\/(maps|www)\.google\.com\//, (r) => r.fulfill({ body: '' }));
  const errors: string[] = []; visitor.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  await page.getByRole('link', { name: 'Giao diện' }).click();
  await expect(page.getByRole('heading', { name: 'Giao diện', exact: true })).toBeVisible();
  await expect(page.locator('.themes li')).toHaveCount(4);
  await expect(page.locator('.themes li.on')).toContainText('Cổ điển');
  for (const id of ['classic', 'a', 'b', 'c']) expect((await page.request.get(`/themes/thumb-${id}.webp`)).status()).toBe(200);
  // Xem trước: người đăng nhập thấy giao diện B, khách vẫn thấy cổ điển.
  await expect(page.locator('.themes li').nth(2).getByRole('link', { name: /Xem trước/ })).toHaveAttribute('href', '/vi/?preview=1&theme=b');
  const pv = await page.context().newPage(); await pv.route(/googletagmanager|fonts\.g|google\.com/, (r) => r.fulfill({ body: '' }));
  await pv.goto('/vi/?preview=1&theme=b'); await expect(pv.locator('html')).toHaveClass(/theme-b/); await pv.close();
  await visitor.goto('/vi/?preview=1&theme=b'); await expect(visitor.locator('html')).toHaveClass(/theme-classic/);
  await expect(visitor.locator('link[href^="/themes/"]')).toHaveCount(0);
  // Áp dụng A: khách thấy ngay, có CSS giao diện, banner 3 ảnh, biểu tượng, ảnh phóng to được.
  await page.locator('.themes li').nth(1).getByRole('button', { name: 'Áp dụng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page.locator('.themes li.on')).toContainText('Sang trọng');
  await visitor.goto('/vi/');
  await expect(visitor.locator('html')).toHaveClass(/theme-a/); await expect(visitor.locator('html')).toHaveClass(/motion/);
  for (const href of await visitor.locator('link[href^="/themes/"]').evaluateAll((l) => l.map((x) => (x as HTMLLinkElement).getAttribute('href')!))) expect((await visitor.request.get(href)).status()).toBe(200);
  await expect(visitor.locator('.hero-slides img')).toHaveCount(3);
  await expect(visitor.locator('.chain .step-icon').first()).toBeVisible(); await expect(visitor.locator('.partners .partner-icon').first()).toBeVisible();
  await expect(visitor.locator('.stats')).toHaveCount(0); // chưa nhập số liệu thật thì không hiện
  await visitor.locator('.gallery a[data-lightbox]').first().click();
  await expect(visitor.locator('dialog.lightbox')).toBeVisible(); await visitor.locator('.lightbox-close').click(); await expect(visitor.locator('dialog.lightbox')).toBeHidden();
  await visitor.goto('/en/products/'); await expect(visitor.locator('html')).toHaveClass(/theme-a/);
  // Tùy chỉnh: màu nhấn + tắt hiệu ứng.
  await page.getByLabel('Mã màu').fill('#2266aa'); await page.getByText('Bật hiệu ứng chuyển động').click();
  await page.getByRole('button', { name: 'Lưu tùy chỉnh' }).click(); await expect(page.getByText('Đã lưu tùy chỉnh giao diện.')).toBeVisible();
  await visitor.goto('/zh-cn/');
  expect(await visitor.locator('html').getAttribute('style')).toContain('--accent:#2266aa');
  await expect(visitor.locator('html')).not.toHaveClass(/motion/); await expect(visitor.locator('.hero-slides img')).toHaveCount(1);
  // B và C trên điện thoại: không tràn ngang, không lỗi JavaScript.
  for (const [i, id] of [[2, 'b'], [3, 'c']] as const) {
    await page.locator('.themes li').nth(i).getByRole('button', { name: 'Áp dụng' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Áp dụng' }).click();
    await expect(page.locator('.themes li').nth(i)).toHaveClass(/on/);
    for (const w of [390, 1280]) {
      await visitor.setViewportSize({ width: w, height: 900 }); await visitor.goto('/vi/');
      await expect(visitor.locator('html')).toHaveClass(new RegExp(`theme-${id}`));
      expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${id} ${w}px tràn ngang`).toBe(true);
    }
  }
  // Quay về cổ điển: trang như ban đầu.
  await page.locator('.themes li').nth(0).getByRole('button', { name: 'Áp dụng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page.locator('.themes li.on')).toContainText('Cổ điển');
  await visitor.goto('/vi/'); await expect(visitor.locator('html')).toHaveClass(/theme-classic/); await expect(visitor.locator('.hero-slides')).toHaveCount(0);
  await page.getByRole('link', { name: 'Nhật ký' }).click(); await expect(page.getByText(/đổi giao diện website/).first()).toBeVisible();
  expect(errors).toEqual([]); await visitor.close();
});

test('viết bài AI: Admin dán key (không hiện lại), nút Viết bằng AI trong Bài viết', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Bài viết', exact: true }).click();
  await page.getByRole('button', { name: '✦ Viết bằng AI' }).click();
  await expect(page.getByText('Chưa cài API key.')).toBeVisible();
  await page.getByRole('link', { name: 'Mở cài đặt Viết bài bằng AI' }).click();
  await expect(page.getByRole('heading', { name: 'Viết bài bằng AI' })).toBeVisible();
  await page.getByLabel('Nhà cung cấp').selectOption('openrouter');
  await page.getByLabel('API key').fill('sk-or-v1-e2e-SECRET-key-4321');
  await page.getByRole('combobox', { name: /^Model/ }).fill('anthropic/claude-sonnet-5-5');
  await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
  await expect(page.getByText('Đã lưu cài đặt AI.')).toBeVisible();
  await expect(page.getByLabel('API key')).toHaveValue('');
  await expect(page.getByText(/Key: sk-…4321/)).toBeVisible();
  expect(await page.content()).not.toContain('SECRET');
  await page.getByRole('link', { name: 'Bài viết', exact: true }).click();
  await page.getByRole('button', { name: '✦ Viết bằng AI' }).click();
  await expect(page.getByLabel('Chủ đề bài viết *')).toBeVisible();
  await expect(page.getByText(/bản nháp/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Hủy' }).click();
  await page.getByRole('link', { name: 'Viết bài bằng AI' }).click();
  await page.getByRole('button', { name: 'Xóa key' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa key' }).click();
  await expect(page.getByText('Đã xóa API key.')).toBeVisible();
});
