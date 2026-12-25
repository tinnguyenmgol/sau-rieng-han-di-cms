// Quy tắc của bộ đếm lượt xem. Không cookie, không lưu IP hay chuỗi trình duyệt: chỉ cộng số tổng theo ngày.
export const CONTACTS = ['call', 'zalo', 'whatsapp', 'wechat', 'email', 'map'] as const;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|preview|python|curl|wget/i;
export const isBot = (ua: string) => !ua || BOT.test(ua);
export const isMobile = (ua: string) => /mobi|android|iphone|ipad/i.test(ua);

const APPS: [RegExp, string][] = [[/zalo/i, 'zalo'], [/micromessenger/i, 'wechat'], [/instagram/i, 'instagram'], [/fban|fbav|fb_iab/i, 'facebook'], [/tiktok|musical_ly|bytedance/i, 'tiktok'], [/\bline\//i, 'line']];
const HOSTS: [RegExp, string][] = [
  [/(^|\.)google\.[a-z.]+$|com\.google\./, 'google'], [/(^|\.)bing\.com$/, 'bing'], [/(^|\.)coccoc\.com$/, 'coccoc'], [/(^|\.)baidu\.com$/, 'baidu'], [/(^|\.)yahoo\./, 'yahoo'], [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)(facebook|messenger|fb)\.(com|me)$/, 'facebook'], [/(^|\.)(zalo\.me|zaloapp\.com)$/, 'zalo'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(wechat|weixin\.qq)\.com$/, 'wechat'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'], [/(^|\.)(chatgpt|openai)\.com$/, 'chatgpt'],
];
/** Khách đến từ đâu. Trả về null khi chỉ là bấm qua lại giữa các trang của website. */
export function sourceOf(o: { referrer?: unknown; utm?: unknown; ua: string; self: string[] }): string | null {
  const host = typeof o.referrer === 'string' && /^[a-z0-9.-]{1,100}$/i.test(o.referrer) ? o.referrer.toLowerCase().replace(/^www\./, '') : '';
  if (host && o.self.includes(host)) return null;
  const named = (h: string) => HOSTS.find(([re]) => re.test(h))?.[1];
  if (typeof o.utm === 'string' && /^[a-z0-9._-]{1,40}$/i.test(o.utm)) return named(`${o.utm.toLowerCase()}.com`) ?? o.utm.toLowerCase();
  return (host && named(host)) || APPS.find(([re]) => re.test(o.ua))?.[1] || host || 'direct';
}

const DAY = 86400_000;
/** Ngày theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè). */
export const vnDay = (d: Date | number) => new Date(+d + 7 * 3600_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export type PageRef = { lang: string; section: string; slug: string };
export function parsePath(path: unknown, live: string[]): PageRef | null {
  if (typeof path !== 'string' || path.length > 300) return null;
  let p: string; try { p = decodeURIComponent(path); } catch { return null; }
  const m = /^\/([a-z-]{2,7})\/(?:(products|services|news)\/(?:([^/\s]{1,150})\/)?|(privacy|complaints)\/)?$/.exec(p);
  return m && live.includes(m[1]!) ? { lang: m[1]!, section: m[2] ?? m[4] ?? '', slug: m[3] ?? '' } : null;
}
