import type { AppDeps, Database, MediaStorage } from '../src/core/types.ts';
import { handleApi } from '../src/api/handler.ts';
import { readMigrations } from '../server/deps.ts';

/** WebP lossless 1x1 thật. */
export const tinyWebp = () => Uint8Array.from(atob('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='), (c) => c.charCodeAt(0));
export const ORIGIN = 'https://cms.example.com';
export const PW = 'Vuon-sau-rieng-xanh-88';
export const TOKEN = 'bootstrap-token-for-tests-only';

export function memoryStorage(): MediaStorage & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return { name: 'memory', files, async put(k, b) { files.set(k, b); }, async get(k) { const b = files.get(k); return b ? { body: b, contentType: 'image/webp', size: b.length } : null; }, async delete(k) { files.delete(k); },
    async list() { return { items: [...files].map(([key, b]) => ({ key, size: b.length, contentType: 'image/webp' })) }; } };
}
export function makeDeps(db: Database, media: MediaStorage = memoryStorage(), over: Partial<AppDeps> = {}): AppDeps & { clock: { now: Date } } {
  const clock = { now: new Date('2026-12-22T03:00:00Z') };
  return {
    clock, db, media, migrations: readMigrations(), now: () => new Date(clock.now),
    newsSnapshot: { vi: [{ title: 'Giá sầu riêng hôm nay', url: 'https://news.google.com/a', source: 'Báo A', date: '2026-12-21T00:30:00+00:00', category: 0 }, { title: 'Nông sản xuất khẩu', url: 'https://news.google.com/b', source: 'Báo B', date: '2026-12-20T00:30:00+00:00', category: 1 }], en: [], 'zh-cn': [] },
    fetch: (async () => new Response('no network', { status: 500 })) as typeof fetch,
    config: { target: 'node', siteUrl: ORIGIN, mediaBaseUrl: 'https://img.example.com', cmsToken: TOKEN, gtmId: 'GTM-PS5JGD2H', passwordRounds: 1, isPreviewDeployment: false, version: 'test' },
    ...over,
  };
}
export class Client {
  cookie = ''; csrf = '';
  deps: AppDeps; ip: string;
  constructor(deps: AppDeps, ip = '203.0.113.1') { this.deps = deps; this.ip = ip; }
  async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const bin = body instanceof Uint8Array;
    const r = await handleApi(new Request(`${ORIGIN}/api/admin/${path}`, {
      method, body: body === undefined ? undefined : bin ? (body as BodyInit) : JSON.stringify(body),
      headers: { ...(method !== 'GET' ? { Origin: ORIGIN, 'X-CSRF-Token': this.csrf } : {}), ...(body !== undefined && !bin ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers },
    }), this.deps, { ip: this.ip, userAgent: 'test' });
    return r;
  }
  async call(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; data: any; res: Response }> {
    const res = await this.raw(method, path, body, headers);
    const data = await res.clone().json().catch(() => null);
    const c = res.headers.get('set-cookie');
    if (c) this.cookie = c.split(';')[0]!;
    if (data?.csrf) this.csrf = data.csrf;
    return { status: res.status, data, res };
  }
  setup = () => this.call('POST', 'setup', { token: TOKEN, email: 'chu@handi.vn', name: 'Chủ', password: PW });
  login = (email: string, password = PW) => this.call('POST', 'login', { email, password });
}
/** Tạo nhân viên và đăng nhập xong cả bước đổi mật khẩu. */
export async function staff(admin: Client, role: string): Promise<Client> {
  const email = `${role}@handi.vn`;
  await admin.call('POST', 'users', { email, name: role, role, password: 'Mat-ma-tam-thoi-01' });
  const c = new Client(admin.deps);
  await c.login(email, 'Mat-ma-tam-thoi-01');
  await c.call('POST', 'password', { current: 'Mat-ma-tam-thoi-01', password: PW });
  return c;
}
