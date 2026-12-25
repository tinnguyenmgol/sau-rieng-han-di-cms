// API dạng fetch thuần, không phụ thuộc hosting. Mỗi route khai báo quyền tối thiểu ngay trong bảng.
import { AppError, type AppDeps, type Role } from '../core/types.ts';
import { KINDS } from '../core/schema.ts';
import { authService, publicUser, SESSION_MAX, type ClientInfo, type Session } from '../services/auth.ts';
import { backupService } from '../services/backup.ts';
import { contentService } from '../services/content.ts';
import { BUILTIN, MAX_UPLOAD, mediaService } from '../services/media.ts';
import { langState, languageService, syncLanguages } from '../services/languages.ts';
import { newsService } from '../services/news.ts';
import { statsService } from '../services/stats.ts';
import { runScheduled } from '../services/cron.ts';
import { isSeeded, migrate, pendingMigrations } from '../services/system.ts';
import { auditRepo, auditStmt, metaRepo } from '../repositories/misc.ts';
import { parseTheme, THEMES, validateTheme } from '../core/theme.ts';
import { aiService } from '../services/ai.ts';
import { usersRepo } from '../repositories/users.ts';

interface Ctx { req: Request; url: URL; deps: AppDeps; client: ClientInfo; session: Session; params: string[]; body: Record<string, unknown> }
type Access = 'public' | 'session' | Role;
interface Route { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: RegExp; access: Access; raw?: boolean; maxBody?: number; run: (c: Ctx) => Promise<unknown> }
const RANK: Record<Role, number> = { viewer: 1, editor: 2, admin: 3 };

const json = (v: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', ...headers } });
const download = (body: string, name: string, type: string) =>
  new Response(body, { headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' } });

const secure = (c: { url: URL; deps: AppDeps }) => c.url.protocol === 'https:' || c.deps.config.siteUrl.startsWith('https://');
export const cookieName = (isSecure: boolean) => (isSecure ? '__Host-handi_session' : 'handi_session');
const sessionCookie = (isSecure: boolean, token: string, maxAge: number) =>
  `${cookieName(isSecure)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isSecure ? '; Secure' : ''}`;
export function readSessionToken(req: Request, isSecure: boolean): string | undefined {
  const name = cookieName(isSecure);
  for (const p of (req.headers.get('cookie') ?? '').split(';')) { const i = p.indexOf('='); if (p.slice(0, i).trim() === name) return p.slice(i + 1).trim(); }
  return undefined;
}
const opened = (c: Ctx, r: { token: string; csrf: string; user: unknown }) =>
  json({ user: r.user, csrf: r.csrf }, 200, { 'Set-Cookie': sessionCookie(secure(c), r.token, SESSION_MAX / 1000) });

const content = (c: Ctx) => contentService(c.deps);
const media = (c: Ctx) => mediaService(c.deps);
const news = (c: Ctx) => newsService(c.deps);
const auth = (c: Ctx) => authService(c.deps);
const page = (c: Ctx) => Math.max(0, Math.min(10000, Number(c.url.searchParams.get('page')) || 0));
const q = (c: Ctx, k: string) => (c.url.searchParams.get(k) ?? '').slice(0, 200);
const ver = (c: Ctx) => { if (typeof c.body.version !== 'number') throw new AppError(400, 'Thiếu số phiên bản.'); return c.body.version; };
const stamp = (c: Ctx) => c.deps.now().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const mode = (v: unknown): 'all' | 'missing' => (v === 'all' ? 'all' : 'missing');
const ID = '([\\w-]{1,64})';
const re = (s: string) => new RegExp(`^/api/admin/${s}$`);

export const ROUTES: Route[] = [
  { method: 'GET', path: re('state'), access: 'public', run: async (c) => {
    if (!c.deps.db) return { ready: false, reason: 'no_database', preview: c.deps.config.isPreviewDeployment };
    const setup = (await usersRepo(c.deps.db).count().catch((e) => { if (/no such table/i.test(String(e))) return 0; throw e; })) === 0;
    const s = setup ? null : await authService(c.deps).authenticate(readSessionToken(c.req, secure(c)));
    return { ready: true, needsSetup: setup, user: s ? publicUser(s.user) : null, csrf: s?.row.csrf_token, mediaBaseUrl: c.deps.config.mediaBaseUrl, languages: s ? langState() : [], preview: c.deps.config.isPreviewDeployment };
  } },
  { method: 'POST', path: re('setup'), access: 'public', run: async (c) => opened(c, await auth(c).setup(c.body, c.client)) },
  { method: 'POST', path: re('login'), access: 'public', run: async (c) => opened(c, await auth(c).login(c.body, c.client)) },
  { method: 'POST', path: re('logout'), access: 'session', run: async (c) => { await auth(c).logout(c.session); return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(secure(c), '', 0), 'Clear-Site-Data': '"cache"' }); } },
  { method: 'POST', path: re('password'), access: 'session', run: async (c) => { await auth(c).changePassword(c.session, c.body); return { ok: true }; } },
  { method: 'GET', path: re('sessions'), access: 'viewer', run: (c) => auth(c).mySessions(c.session) },
  { method: 'POST', path: re('sessions/revoke-others'), access: 'viewer', run: async (c) => { await auth(c).revokeOthers(c.session); return { ok: true }; } },

  { method: 'GET', path: re('dashboard'), access: 'viewer', run: async (c) => {
    const db = c.deps.db!;
    const [counts, m, n, missing, activity, sources, pending, meta] = await Promise.all([
      content(c).counts(), media(c).stats(), news(c).counts(), content(c).missingTranslations(), auditRepo(db).list(15), news(c).sources(), pendingMigrations(c.deps), metaRepo(db).all(),
    ]);
    let storage = 'chưa cấu hình';
    if (c.deps.media) storage = await c.deps.media.list().then(() => 'hoạt động', () => 'lỗi kết nối');
    return {
      counts, media: m, news: n, missing: missing.slice(0, 12), missingTotal: missing.length, activity: activity.filter((a) => c.session.actor.role === 'admin' || !/^(auth|user)\./.test(a.action)),
      system: { database: 'hoạt động', storage, storageName: c.deps.media?.name ?? '', target: c.deps.config.target, version: c.deps.config.version, pendingMigrations: pending, lastCron: meta.last_cron ?? null, sourcesFailing: sources.filter((s) => s.last_status?.startsWith('lỗi')).map((s) => s.name) },
    };
  } },

  // Bộ đếm lượt xem trên website công khai: luôn trả 204, không đặt cookie, không lưu IP.
  { method: 'POST', path: /^\/api\/hit$/, access: 'public', maxBody: 2000, run: async (c) => {
    const bare = (h: string) => h.replace(/^www\./, '');
    if (c.deps.db) await statsService(c.deps).hit({
      body: c.body, ip: c.client.ip, userAgent: c.client.userAgent, country: c.req.headers.get('cf-ipcountry'), staff: !!readSessionToken(c.req, secure(c)),
      hosts: [bare(c.url.hostname), ...(c.deps.config.siteUrl ? [bare(new URL(c.deps.config.siteUrl).hostname)] : [])],
    });
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } },
  { method: 'GET', path: re('stats'), access: 'viewer', run: (c) => statsService(c.deps).report(Number(q(c, 'days'))) },
  { method: 'GET', path: re('schema'), access: 'viewer', run: async () => KINDS },
  // Viết bài bằng AI: Admin cài key; Editor trở lên viết bài nháp. Key không bao giờ trả về trình duyệt.
  { method: 'GET', path: re('ai'), access: 'editor', run: async (c) => { const p = await aiService(c.deps).getPublic(); return c.session.actor.role === 'admin' ? p : { hasKey: p.hasKey, enabled: p.enabled, model: p.model, provider: p.provider, usage: p.usage, dailyLimit: p.dailyLimit }; } },
  { method: 'PUT', path: re('ai'), access: 'admin', run: (c) => aiService(c.deps).save(c.body, c.session.actor) },
  { method: 'DELETE', path: re('ai'), access: 'admin', run: (c) => aiService(c.deps).remove(c.session.actor) },
  { method: 'POST', path: re('ai/test'), access: 'admin', run: async (c) => { await auth(c).limit(`ai-test:${c.session.actor.id}`, 20, 10); return aiService(c.deps).test(); } },
  { method: 'POST', path: re('ai/write'), access: 'editor', run: async (c) => { await auth(c).limit(`ai-write:${c.session.actor.id}`, 10, 10); return aiService(c.deps).write(c.body, c.session.actor); } },
  // Giao diện website: chỉ Admin đổi; ghi nhật ký.
  { method: 'GET', path: re('theme'), access: 'admin', run: async (c) => ({ current: parseTheme(await metaRepo(c.deps.db!).get('theme')), themes: THEMES }) },
  { method: 'PUT', path: re('theme'), access: 'admin', run: async (c) => {
    const db = c.deps.db!, before = parseTheme(await metaRepo(db).get('theme'));
    const next = { ...validateTheme(c.body), updatedAt: c.deps.now().toISOString(), updatedBy: c.session.actor.name };
    await db.batch([metaRepo(db).setStmt('theme', JSON.stringify(next)), auditStmt(next.updatedAt, c.session.actor, 'theme.apply', 'theme', next.id, `${before.id} → ${next.id}${next.accent ? ` · màu ${next.accent}` : ''}${next.motion ? '' : ' · tắt hiệu ứng'}`)]);
    return { current: next, themes: THEMES };
  } },
  { method: 'GET', path: re('content'), access: 'viewer', run: (c) => content(c).list(q(c, 'kind'), q(c, 'trash') === '1') },
  { method: 'POST', path: re('content'), access: 'editor', run: (c) => content(c).create(String(c.body.kind), c.body.data, c.session.actor) },
  { method: 'POST', path: re('content/reorder'), access: 'editor', run: async (c) => { await content(c).reorder(String(c.body.kind), c.body.ids, c.session.actor); return { ok: true }; } },
  { method: 'GET', path: re(`content/${ID}`), access: 'viewer', run: (c) => content(c).get(c.params[0]!) },
  { method: 'PUT', path: re(`content/${ID}`), access: 'editor', run: (c) => content(c).save(c.params[0]!, c.body.data, ver(c), c.session.actor) },
  { method: 'POST', path: re(`content/${ID}/publish`), access: 'editor', run: (c) => content(c).publish(c.params[0]!, ver(c), typeof c.body.scheduleAt === 'string' ? c.body.scheduleAt : null, c.session.actor) },
  { method: 'POST', path: re(`content/${ID}/unschedule`), access: 'editor', run: (c) => content(c).unschedule(c.params[0]!, c.session.actor) },
  { method: 'POST', path: re(`content/${ID}/unpublish`), access: 'editor', run: (c) => content(c).unpublish(c.params[0]!, c.session.actor) },
  { method: 'POST', path: re(`content/${ID}/hidden`), access: 'editor', run: (c) => content(c).setHidden(c.params[0]!, c.body.hidden === true, c.session.actor) },
  { method: 'POST', path: re(`content/${ID}/duplicate`), access: 'editor', run: (c) => content(c).duplicate(c.params[0]!, c.session.actor) },
  { method: 'POST', path: re(`content/${ID}/trash`), access: 'editor', run: async (c) => { await content(c).trash(c.params[0]!, c.session.actor); return { ok: true }; } },
  { method: 'POST', path: re(`content/${ID}/untrash`), access: 'editor', run: (c) => content(c).restoreFromTrash(c.params[0]!, c.session.actor) },
  { method: 'DELETE', path: re(`content/${ID}`), access: 'admin', run: async (c) => { await content(c).purge(c.params[0]!, c.session.actor); return { ok: true }; } },
  { method: 'GET', path: re(`content/${ID}/revisions`), access: 'viewer', run: (c) => content(c).revisions(c.params[0]!) },
  { method: 'GET', path: re(`content/${ID}/revisions/${ID}`), access: 'viewer', run: (c) => content(c).revision(c.params[0]!, c.params[1]!) },
  { method: 'POST', path: re(`content/${ID}/revisions/${ID}/restore`), access: 'editor', run: (c) => content(c).restoreRevision(c.params[0]!, c.params[1]!, ver(c), c.session.actor) },

  { method: 'GET', path: re('media'), access: 'viewer', run: async (c) => ({ ...(await media(c).list({ folder: q(c, 'folder'), q: q(c, 'q'), trash: q(c, 'trash') === '1' }, page(c))), builtin: BUILTIN }) },
  { method: 'POST', path: re('media'), access: 'editor', raw: true, maxBody: MAX_UPLOAD, run: async (c) => {
    await auth(c).limit(`upload:${c.session.actor.id}`, 300, 10);
    return media(c).upload(await readBytes(c.req, MAX_UPLOAD), { name: q(c, 'name'), folder: q(c, 'folder'), alt: q(c, 'alt') }, c.session.actor);
  } },
  { method: 'POST', path: re('media/sync'), access: 'editor', run: async (c) => ({ count: await media(c).sync(c.session.actor) }) },
  { method: 'GET', path: re('media/usage'), access: 'viewer', run: (c) => media(c).usage(q(c, 'key')) },
  { method: 'PUT', path: re('media/alt'), access: 'editor', run: (c) => media(c).setAlt(String(c.body.key), c.body.alt, c.session.actor) },
  { method: 'POST', path: re('media/trash'), access: 'editor', run: async (c) => { await media(c).trash(String(c.body.key), c.session.actor); return { ok: true }; } },
  { method: 'POST', path: re('media/restore'), access: 'editor', run: async (c) => { await media(c).restore(String(c.body.key), c.session.actor); return { ok: true }; } },
  { method: 'POST', path: re('media/purge'), access: 'admin', run: async (c) => { await media(c).purge(String(c.body.key), c.session.actor); return { ok: true }; } },

  { method: 'GET', path: re('news'), access: 'viewer', run: async (c) => ({ items: await news(c).list({ lang: q(c, 'lang'), status: q(c, 'status'), q: q(c, 'q') }, page(c)), counts: await news(c).counts() }) },
  { method: 'POST', path: re('news/status'), access: 'editor', run: async (c) => { await news(c).setStatus(c.body.ids, c.body.status, c.session.actor); return { ok: true }; } },
  { method: 'POST', path: re('news/refresh'), access: 'editor', run: async (c) => { await auth(c).limit('news-refresh', 10, 10); return news(c).refresh(typeof c.body.id === 'string' ? c.body.id : undefined); } },
  { method: 'GET', path: re('news/sources'), access: 'viewer', run: (c) => news(c).sources() },
  { method: 'POST', path: re('news/sources'), access: 'admin', run: (c) => news(c).saveSource(null, c.body, c.session.actor) },
  { method: 'PUT', path: re(`news/sources/${ID}`), access: 'admin', run: (c) => news(c).saveSource(c.params[0]!, c.body, c.session.actor) },
  { method: 'DELETE', path: re(`news/sources/${ID}`), access: 'admin', run: async (c) => { await news(c).deleteSource(c.params[0]!, c.session.actor); return { ok: true }; } },

  { method: 'GET', path: re('languages'), access: 'viewer', run: (c) => languageService(c.deps).get() },
  { method: 'POST', path: re('languages'), access: 'admin', run: (c) => languageService(c.deps).add(c.body.code, c.session.actor) },
  { method: 'POST', path: re('languages/reorder'), access: 'admin', run: (c) => languageService(c.deps).reorder(c.body.codes, c.session.actor) },
  { method: 'PUT', path: re(`languages/${ID}`), access: 'admin', run: (c) => languageService(c.deps).setLive(c.params[0]!, c.body.live === true, c.session.actor) },
  { method: 'DELETE', path: re(`languages/${ID}`), access: 'admin', run: (c) => languageService(c.deps).remove(c.params[0]!, c.session.actor) },
  { method: 'GET', path: re(`languages/${ID}/plan`), access: 'admin', run: (c) => languageService(c.deps).plan(c.params[0]!, mode(q(c, 'mode'))) },
  { method: 'GET', path: re(`languages/${ID}/ui`), access: 'admin', run: (c) => languageService(c.deps).getUi(c.params[0]!) },
  { method: 'PUT', path: re(`languages/${ID}/ui`), access: 'admin', run: (c) => languageService(c.deps).saveUi(c.params[0]!, c.body.values, c.session.actor) },
  { method: 'POST', path: re(`languages/${ID}/ui/translate`), access: 'admin', run: async (c) => { await auth(c).limit(`ai-tr:${c.session.actor.id}`, 400, 10); return languageService(c.deps).translateUi(c.params[0]!, mode(c.body.mode), c.session.actor); } },
  { method: 'POST', path: re('ai/translate'), access: 'editor', run: async (c) => { await auth(c).limit(`ai-tr:${c.session.actor.id}`, 400, 10); return languageService(c.deps).translateEntry(String(c.body.id), String(c.body.lang), mode(c.body.mode), c.body.publish === true, c.session.actor); } },

  { method: 'GET', path: re('users'), access: 'admin', run: (c) => auth(c).listUsers() },
  { method: 'POST', path: re('users'), access: 'admin', run: (c) => auth(c).createUser(c.body, c.session.actor) },
  { method: 'PUT', path: re(`users/${ID}`), access: 'admin', run: (c) => auth(c).updateUser(c.params[0]!, c.body, c.session.actor) },
  { method: 'POST', path: re(`users/${ID}/password`), access: 'admin', run: async (c) => { await auth(c).resetPassword(c.params[0]!, c.body, c.session.actor); return { ok: true }; } },
  { method: 'GET', path: re('audit'), access: 'admin', run: (c) => auditRepo(c.deps.db!).list(100, q(c, 'before') || undefined) },

  { method: 'GET', path: re('backup'), access: 'admin', run: async (c) => {
    const users = q(c, 'users') === '1', sql = q(c, 'format') === 'sql';
    await auditRepo(c.deps.db!).add(c.deps.now().toISOString(), c.session.actor, 'system.backup', 'system', '', `${sql ? 'SQL' : 'JSON'}${users ? ', kèm tài khoản' : ''}`);
    return sql ? download(await backupService(c.deps).exportSql(users), `handi-cms-${stamp(c)}.sql`, 'application/sql; charset=utf-8')
      : download(JSON.stringify(await backupService(c.deps).exportJson(users)), `handi-cms-${stamp(c)}.json`, 'application/json; charset=utf-8');
  } },
  { method: 'POST', path: re('restore'), access: 'admin', maxBody: 50_000_000, run: (c) => backupService(c.deps).restore(c.body, c.session.actor) },
  { method: 'POST', path: re('system/migrate'), access: 'admin', run: async (c) => ({ applied: await migrate(c.deps) }) },
  { method: 'POST', path: re('system/cron'), access: 'admin', run: (c) => runScheduled(c.deps) },
];

async function readBytes(req: Request, max: number): Promise<Uint8Array> {
  if (Number(req.headers.get('content-length') ?? 0) > max) throw new AppError(413, 'Dữ liệu gửi lên quá lớn.');
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { await reader.cancel(); throw new AppError(413, 'Dữ liệu gửi lên quá lớn.'); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function assertSameOrigin(req: Request, url: URL, deps: AppDeps) {
  const origin = req.headers.get('origin');
  const site = req.headers.get('sec-fetch-site');
  const ok = new Set([url.origin, deps.config.siteUrl ? new URL(deps.config.siteUrl).origin : url.origin]);
  if (!origin || !ok.has(origin) || (site && site !== 'same-origin')) throw new AppError(403, 'Yêu cầu không đến từ trang quản trị.', 'bad_origin');
}

export async function handleApi(req: Request, deps: AppDeps, client: ClientInfo): Promise<Response> {
  const url = new URL(req.url);
  try {
    const route = ROUTES.find((r) => r.method === req.method && r.path.test(url.pathname));
    if (!route) return json({ error: 'Không có chức năng này.', code: 'not_found' }, ROUTES.some((r) => r.path.test(url.pathname)) ? 405 : 404);
    if (req.method !== 'GET') assertSameOrigin(req, url, deps);
    const ctx = { req, url, deps, client, params: route.path.exec(url.pathname)!.slice(1), body: {} } as unknown as Ctx;
    if (route.access !== 'public') {
      const s = deps.db && (await isSeeded(deps.db).catch(() => false)) ? await authService(deps).authenticate(readSessionToken(req, secure(ctx))) : null;
      if (!s) throw new AppError(401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.', 'unauthenticated');
      if (req.method !== 'GET' && req.headers.get('x-csrf-token') !== s.row.csrf_token) throw new AppError(403, 'Mã bảo vệ phiên không khớp. Hãy tải lại trang.', 'bad_csrf');
      if (route.access !== 'session') {
        if (s.user.must_change_password) throw new AppError(403, 'Hãy đổi mật khẩu trước khi tiếp tục.', 'must_change_password');
        if (RANK[s.actor.role] < RANK[route.access]) throw new AppError(403, 'Tài khoản của bạn không có quyền này.', 'forbidden');
      }
      ctx.session = s;
    }
    if (req.method !== 'GET' && !route.raw) {
      const bytes = await readBytes(req, route.maxBody ?? 1_500_000);
      if (bytes.length) {
        if (!(req.headers.get('content-type') ?? '').startsWith('application/json')) throw new AppError(415, 'Định dạng dữ liệu không được hỗ trợ.');
        let body: unknown;
        try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new AppError(400, 'Dữ liệu không đọc được.'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AppError(400, 'Dữ liệu không hợp lệ.');
        ctx.body = body as Record<string, unknown>;
      }
    }
    await syncLanguages(deps.db);
    const out = await route.run(ctx);
    return out instanceof Response ? out : json(out ?? { ok: true });
  } catch (e) {
    if (e instanceof AppError) return json({ error: e.message, code: e.code, details: e.details }, e.status);
    console.error('CMS API lỗi', url.pathname, e);
    return json({ error: 'Hệ thống gặp lỗi. Vui lòng thử lại.', code: 'internal' }, 500);
  }
}
