// Lọc HTML theo danh sách cho phép bằng thư viện js-xss (kiểm tra cả khi lưu lẫn khi hiển thị).
import * as xssNs from 'xss';
import { safeUrl, isMediaKey } from './util.ts';

const xss = ((xssNs as unknown as { default?: typeof xssNs }).default ?? xssNs) as typeof xssNs;

const filter = new xss.FilterXSS({
  whiteList: {
    p: [], br: [], h2: [], h3: [], strong: [], b: [], em: [], i: [], u: [],
    ul: [], ol: [], li: [], blockquote: [], a: ['href', 'title'], img: ['src', 'alt'],
    table: [], thead: [], tbody: [], tr: [], th: [], td: [],
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript'],
  allowCommentTag: false,
  css: false,
  safeAttrValue(tag, name, value) {
    const v = xss.friendlyAttrValue(value);
    if (tag === 'a' && name === 'href') return xss.escapeAttrValue(safeUrl(v));
    if (tag === 'img' && name === 'src') {
      const ok = /^\/assets\/[\w.-]+$/.test(v) || (v.startsWith('/media/') && isMediaKey(v.slice(7)));
      return ok ? xss.escapeAttrValue(v) : '';
    }
    return xss.escapeAttrValue(v);
  },
});

export const sanitizeHtml = (html: string): string => filter.process(html).replace(/<img(?![^>]*\ssrc="[^"]+")[^>]*>/g, '').trim();

/** Chuyển /media/... sang tên miền ảnh và thêm thuộc tính an toàn cho link ngoài. */
export function renderRichText(html: unknown, mediaBase: string): string {
  if (typeof html !== 'string') return '';
  return sanitizeHtml(html)
    .replace(/src="\/media\//g, `loading="lazy" src="${mediaBase.replace(/\/$/, '')}/`)
    .replace(/<a href="(https?:[^"]*)"/g, '<a href="$1" target="_blank" rel="noopener noreferrer"');
}

export const plainText = (html: unknown) =>
  typeof html === 'string' ? html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : '';
