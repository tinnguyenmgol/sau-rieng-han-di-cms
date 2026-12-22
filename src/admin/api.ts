export interface Me { id: string; email: string; name: string; role: 'admin' | 'editor' | 'viewer'; mustChangePassword: boolean }
export interface State { ready: boolean; reason?: string; needsSetup?: boolean; user?: Me | null; csrf?: string; mediaBaseUrl?: string; languages?: { code: string; name: string }[]; preview?: boolean }
export const session: { csrf: string; mediaBase: string; onExpired: () => void } = { csrf: '', mediaBase: '/media', onExpired: () => {} };

export class ApiError extends Error { code: string; status: number; details: unknown; constructor(m: string, code: string, status: number, details: unknown) { super(m); this.code = code; this.status = status; this.details = details; } }

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Blob;
  let r: Response;
  try {
    r = await fetch(`/api/admin/${path}`, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: { ...(method !== 'GET' ? { 'X-CSRF-Token': session.csrf } : {}), ...(body !== undefined ? { 'Content-Type': raw ? 'image/webp' : 'application/json' } : {}) },
      body: body === undefined ? undefined : raw ? (body as Blob) : JSON.stringify(body),
    });
  } catch { throw new ApiError('Mất kết nối mạng. Hãy kiểm tra Internet rồi thử lại.', 'network', 0, null); }
  const data = await r.json().catch(() => ({ error: `Máy chủ trả lỗi ${r.status}.` }));
  if (!r.ok) {
    if (data.code === 'unauthenticated') session.onExpired();
    throw new ApiError(data.error ?? 'Có lỗi xảy ra.', data.code ?? '', r.status, data.details);
  }
  return data as T;
}
export const imgUrl = (v: unknown) => typeof v !== 'string' || !v ? '' : v.startsWith('/') || v.startsWith('https://') ? v : `${session.mediaBase}/${v.split('/').map(encodeURIComponent).join('/')}`;
export const when = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '');
export const bytes = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);
/** Danh sách ngôn ngữ đang quản lý, nạp từ máy chủ khi mở trang và sau mỗi lần thay đổi. */
export const LANGS: [string, string][] = [['vi', 'Tiếng Việt']];
export const setLangs = (l: { code: string; name: string }[] = []) => { if (l.length) LANGS.splice(0, LANGS.length, ...l.map((x) => [x.code, x.name] as [string, string])); };
