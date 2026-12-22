import { AppError, LANGS, type EntryData, type FieldValue, type Lang } from './types.ts';
import { isKnownLang } from './languages.ts';
import { i18nFields, sharedFields, type Field, type Kind } from './schema.ts';
import { sanitizeHtml, plainText } from './richtext.ts';
import { isMediaKey, isSlug, safeUrl, slugify } from './util.ts';

export interface FieldProblem { field: string; lang?: Lang; message: string }

// eslint-disable-next-line no-control-regex
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
export const isImageRef = (v: string) => /^\/assets\/[\w.-]+\.(webp|png|jpg|jpeg)$/.test(v) || isMediaKey(v);

function normalize(f: Field, value: unknown, problem: (m: string) => void): FieldValue {
  const str = typeof value === 'string' ? clean(value) : '';
  const tooLong = (s: string) => {
    if (f.max && s.length > f.max) problem(`"${f.label}" dài quá ${f.max} ký tự.`);
    return s;
  };
  switch (f.type) {
    case 'text': return tooLong(str.replace(/\s*\n\s*/g, ' '));
    case 'textarea': return tooLong(str);
    case 'richtext': return tooLong(sanitizeHtml(str));
    case 'bool': return value === true;
    case 'number': {
      if (value === '' || value === null || value === undefined) return null;
      const n = Number(value);
      const min = f.min ?? 0;
      if (!Number.isFinite(n) || n < min) { problem(min === 0 ? `"${f.label}" phải là số không âm.` : `"${f.label}" tối thiểu ${min}.`); return null; }
      if (f.max && n > f.max) problem(`"${f.label}" tối đa ${f.max}.`);
      return n;
    }
    case 'select':
      return f.options!.some((o) => o.value === str) ? str : f.options![0]!.value;
    case 'image':
      if (str && !isImageRef(str)) { problem(`"${f.label}" không hợp lệ, hãy chọn lại ảnh từ thư viện.`); return ''; }
      return str;
    case 'gallery': {
      const list = Array.isArray(value) ? value : [];
      if (f.max && list.length > f.max) problem(`"${f.label}" tối đa ${f.max} ảnh.`);
      return list.flatMap((it) => {
        const src = typeof it?.src === 'string' ? it.src : '';
        if (!isImageRef(src)) { problem(`"${f.label}" có ảnh không hợp lệ.`); return []; }
        const alt: Record<string, string> = {};
        for (const l of Object.keys(it?.alt ?? {}).filter(isKnownLang)) if (typeof it.alt[l] === 'string') alt[l] = clean(it.alt[l]).slice(0, 300);
        return [{ src, alt }];
      });
    }
    case 'url': {
      if (!str) return '';
      const u = safeUrl(str);
      if (!/^https?:\/\//.test(u)) { problem(`"${f.label}" phải là địa chỉ bắt đầu bằng https://`); return ''; }
      return u;
    }
    case 'phone': {
      const p = str.replace(/[^\d+]/g, '');
      if (p && !/^\+?\d{8,15}$/.test(p)) problem(`"${f.label}" không đúng dạng số điện thoại.`);
      return p;
    }
    case 'email':
      if (str && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(str)) problem(`"${f.label}" không đúng dạng email.`);
      return str;
    case 'gtm':
      if (str && !/^GTM-[A-Z0-9]{4,12}$/.test(str)) problem('Mã Google Tag Manager phải có dạng GTM-XXXXXXX.');
      return str;
    case 'slug': {
      if (!str) return '';
      const s = slugify(str, 100);
      if (!isSlug(s)) problem('Đường dẫn chỉ gồm chữ, số và dấu gạch ngang.');
      return s;
    }
    case 'ref': return /^[\w-]{1,64}$/.test(str) ? str : '';
    case 'list': {
      const list = Array.isArray(value) ? value : [];
      if (f.max && list.length > f.max) problem(`"${f.label}" tối đa ${f.max} dòng.`);
      return list.map((it) => Object.fromEntries(f.fields!.map((sub) => [sub.name, normalize(sub, it?.[sub.name], problem)])));
    }
  }
}

/** Kiểm tra và chuẩn hóa. Trường lạ bị bỏ, không bao giờ lưu nguyên dữ liệu client gửi. */
export function normalizeEntry(kind: Kind, input: unknown): { data: EntryData; problems: FieldProblem[] } {
  const src = (input ?? {}) as Partial<EntryData>;
  const problems: FieldProblem[] = [];
  const data: EntryData = { shared: {}, i18n: {} };
  for (const f of sharedFields(kind)) {
    const raw = src.shared?.[f.name];
    data.shared[f.name] = normalize(f, raw === undefined && f.default !== undefined ? f.default : raw, (message) => problems.push({ field: f.name, message }));
  }
  // Giữ cả bản dịch của ngôn ngữ đang tắt, để bật lại không phải dịch lại.
  const langs = [...new Set([...LANGS, ...Object.keys(src.i18n ?? {}).filter(isKnownLang)])];
  for (const lang of langs) {
    const out: Record<string, FieldValue> = {};
    for (const f of i18nFields(kind)) {
      out[f.name] = normalize(f, src.i18n?.[lang]?.[f.name], (message) => problems.push({ field: f.name, lang, message }));
    }
    data.i18n[lang] = out;
  }
  // Slug tự sinh từ tên nếu bỏ trống
  if (kind.path) {
    for (const lang of langs) {
      const l = data.i18n[lang]!;
      if (!l.slug && l[kind.titleField]) l.slug = slugify(String(l[kind.titleField]));
    }
  }
  return { data, problems };
}

/** Điều kiện để xuất bản: bản tiếng Việt phải có đủ trường bắt buộc. */
export function publishProblems(kind: Kind, data: EntryData): FieldProblem[] {
  const out: FieldProblem[] = [];
  for (const f of sharedFields(kind)) if (f.required && !data.shared[f.name]) out.push({ field: f.name, message: `Cần điền "${f.label}".` });
  for (const f of i18nFields(kind)) if (f.required && !data.i18n.vi?.[f.name]) out.push({ field: f.name, lang: 'vi', message: `Cần điền "${f.label}" (tiếng Việt).` });
  if (kind.path && !data.i18n.vi?.slug) out.push({ field: 'slug', lang: 'vi', message: 'Cần có đường dẫn (slug) tiếng Việt.' });
  return out;
}

const MAIN_TYPES = new Set(['text', 'textarea', 'richtext', 'list']);
const isEmpty = (v: FieldValue | undefined) => v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'string' && !plainText(v));

/** full: đủ như bản tiếng Việt, partial: thiếu một phần, missing: chưa có tiêu đề. */
export function translationStatus(kind: Kind, data: EntryData): Record<Lang, 'full' | 'partial' | 'missing'> {
  const seoNames = new Set(['metaTitle', 'metaDescription', 'canonical', 'slug']);
  const fields = i18nFields(kind).filter((f) => MAIN_TYPES.has(f.type) && !seoNames.has(f.name));
  return Object.fromEntries(LANGS.map((lang) => {
    const l = data.i18n[lang] ?? {};
    if (isEmpty(l[kind.titleField])) return [lang, 'missing'];
    return [lang, fields.some((f) => !isEmpty(data.i18n.vi?.[f.name]) && isEmpty(l[f.name])) ? 'partial' : 'full'];
  })) as Record<Lang, 'full' | 'partial' | 'missing'>;
}

export function assertNoProblems(problems: FieldProblem[]) {
  if (problems.length) throw new AppError(422, problems[0]!.message, 'validation', problems);
}
