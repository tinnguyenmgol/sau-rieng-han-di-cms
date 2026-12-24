import type { FieldValue, Lang } from '../core/types.ts';
import { langInfo, uiOverride } from '../core/languages.ts';
import { builtIn, DICTIONARY, type UiKey } from './dictionary.ts';

export const hreflang = (l: Lang) => langInfo(l).hreflang;
/** Ưu tiên chữ đã sửa trong CMS, rồi chữ gốc trong code, cuối cùng là tiếng Anh. */
export const ui = (lang: Lang) => (k: UiKey): string => uiOverride(lang, k) || (builtIn(lang, k) ?? DICTIONARY[k][1]);

export const phoneHref = (p: unknown) => { const s = String(p ?? ''); return `tel:${s.startsWith('0') ? `+84${s.slice(1)}` : s}`; };
export const phoneText = (p: unknown) => String(p ?? '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
export const zaloHref = (p: unknown) => `https://zalo.me/${String(p ?? '').replace(/^\+?84/, '0').replace(/\D/g, '')}`;
export const whatsappHref = (p: unknown) => `https://wa.me/${String(p ?? '').replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '84')}`;
/** Kênh nhắn tin hiện ở từng ngôn ngữ, kênh khách ngôn ngữ đó hay dùng đứng đầu. */
export type Chat = 'zalo' | 'whatsapp' | 'wechat';
export function chatChannels(v: Record<string, FieldValue>, lang: Lang): Chat[] {
  const on = (audience: unknown) => audience === 'all' || lang !== 'vi';
  const has: Record<Chat, boolean> = { zalo: !!v.zalo, whatsapp: !!v.whatsapp && on(v.whatsappFor), wechat: !!(v.wechatQr || v.wechatId) && on(v.wechatFor) };
  const order: Chat[] = lang === 'vi' ? ['zalo', 'whatsapp', 'wechat'] : lang.startsWith('zh') ? ['wechat', 'whatsapp', 'zalo'] : ['whatsapp', 'wechat', 'zalo'];
  return order.filter((c) => has[c]);
}
export const str = (v: FieldValue | undefined) => (typeof v === 'string' ? v : '');
export type Img = { src: string; alt: Partial<Record<Lang, string>> };
export const images = (v: FieldValue | undefined) => (Array.isArray(v) ? (v as unknown as Img[]) : []);
export const altOf = (i: Img, lang: Lang, fallback = '') => i.alt?.[lang] || i.alt?.vi || fallback;
export const items = (v: FieldValue | undefined) => (Array.isArray(v) ? (v as unknown as Record<string, string>[]) : []);
export const dateText = (s: string | null, lang: Lang) => (s ? new Date(s).toLocaleDateString(hreflang(lang), { timeZone: 'Asia/Ho_Chi_Minh' }) : '');
export function priceText(v: Record<string, FieldValue>, lang: Lang, contact: string) {
  if (v.priceMode !== 'fixed' || typeof v.price !== 'number') return contact;
  return `${new Intl.NumberFormat(hreflang(lang), { style: 'currency', currency: str(v.currency) || 'VND' }).format(v.price)}${v.priceUnit ? ` / ${v.priceUnit}` : ''}`;
}

/** Google Maps nhúng miễn phí, không cần API key. Trả về null nếu tọa độ không hợp lệ hoặc đã tắt bản đồ. */
export function mapLinks(v: Record<string, FieldValue>, lang: Lang) {
  if (v.mapEnabled === false) return null;
  const lat = Number(v.mapLatitude), lng = Number(v.mapLongitude);
  if (v.mapLatitude === null || v.mapLatitude === '' || v.mapLongitude === null || v.mapLongitude === '') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const at = `${lat},${lng}`, hl = hreflang(lang);
  return {
    embed: `https://maps.google.com/maps?q=${encodeURIComponent(at)}&hl=${hl}&z=16&output=embed`,
    open: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(at)}&hl=${hl}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(at)}&hl=${hl}`,
  };
}
