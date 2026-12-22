export const newId = () => crypto.randomUUID();

export function slugify(input: string, max = 80): string {
  const s = input
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, max).replace(/-+$/, '');
}

export const isSlug = (s: string) => /^[a-z0-9\u4e00-\u9fff]+(?:-[a-z0-9\u4e00-\u9fff]+)*$/.test(s) && s.length <= 100;

/** Chỉ cho phép URL an toàn: http(s), tel, mailto, neo trang và đường dẫn nội bộ. */
export function safeUrl(v: string): string {
  const s = v.trim();
  if (!s) return '';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0020<>"'`\\]/.test(s)) return '';
  if (s.startsWith('#')) return s;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (/^(https?:\/\/|tel:|mailto:)/i.test(s)) {
    try { new URL(s); return s; } catch { return ''; }
  }
  return '';
}

/** Khóa ảnh hợp lệ: thu-muc/ten-file.webp — không có "..", không tuyệt đối. */
export function isMediaKey(v: string): boolean {
  return v.length <= 200 && /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(webp|jpg|jpeg|png)$/.test(v);
}

export function imageUrl(value: unknown, base: string): string {
  if (typeof value !== 'string' || !value) return '';
  if (value.startsWith('/assets/') || /^https:\/\//.test(value)) return value;
  return base.replace(/\/$/, '') + '/' + value.split('/').map(encodeURIComponent).join('/');
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const h = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export function randomToken(bytes = 32): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** JSON-LD an toàn trong thẻ script. */
export const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export const splitSql = (sql: string): string[] =>
  sql.replace(/^\s*--.*$/gm, '').split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
