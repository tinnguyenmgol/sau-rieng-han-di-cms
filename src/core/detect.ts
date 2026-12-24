// Chọn ngôn ngữ cho khách mở trang gốc. Chỉ dùng cho "/": link cụ thể không bao giờ tự chuyển.
import { DEFAULT_LANG, type Lang } from './languages.ts';

export const LANG_COOKIE = 'hd_lang';
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|zalo.*(preview|share)|lighthouse|preview/i;

/** Đổi mã ngôn ngữ của trình duyệt (en-US, zh-Hant-TW...) sang ngôn ngữ website đang hiển thị. Script trong Site.astro dùng cùng quy tắc. */
export function matchLang(tag: string, live: Lang[]): Lang | null {
  const t = tag.toLowerCase(), base = t.split('-')[0]!;
  const wanted = base === 'zh' ? (/-(tw|hk|mo|hant)/.test(t) ? ['zh-tw', 'zh-cn'] : ['zh-cn', 'zh-tw']) : [t, base === 'tl' ? 'fil' : base];
  return wanted.find((w) => live.includes(w)) ?? null;
}

const tags = (accept: string) => accept.slice(0, 500).split(',')
  .map((x) => { const [tag = '', ...p] = x.trim().split(';'); const q = p.map((s) => /^\s*q=([\d.]+)/.exec(s)?.[1]).find(Boolean); return { tag: tag.trim(), q: q === undefined ? 1 : Number(q) }; })
  .filter((x) => /^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(x.tag) && x.q > 0)
  .sort((a, b) => b.q - a.q).map((x) => x.tag);

export function pickLang(o: { accept?: string | null; country?: string | null; chosen?: string | null; userAgent?: string | null; live: Lang[] }): Lang {
  const { live } = o;
  if (o.chosen && live.includes(o.chosen)) return o.chosen;
  const list = tags(o.accept ?? '');
  if (!list.length || BOT.test(o.userAgent ?? '')) return DEFAULT_LANG;
  const known = list.map((t) => matchLang(t, live)).filter((l) => l !== null);
  // Ở Việt Nam, máy để tiếng Anh nhưng có khai báo thêm tiếng Việt: gần như chắc chắn đọc được tiếng Việt.
  if (o.country === 'VN' && known[0] === 'en' && known.includes(DEFAULT_LANG)) return DEFAULT_LANG;
  return known[0] ?? (live.includes('en') ? 'en' : DEFAULT_LANG);
}
