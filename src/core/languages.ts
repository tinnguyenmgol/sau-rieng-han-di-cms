// Danh mục ngôn ngữ và trạng thái ngôn ngữ của website. Thêm ngôn ngữ mới vào danh mục: chỉ sửa file này.
export type Lang = string;
export interface LangInfo {
  code: Lang; name: string; native: string; label: string; hreflang: string; og: string;
  /** Tham số Google News: hl, gl, ceid */
  news: [string, string, string];
}
const L = (code: string, name: string, native: string, label: string, hreflang: string, og: string, gl: string, hl = hreflang, ceid = `${gl}:${hl}`): LangInfo => ({ code, name, native, label, hreflang, og, news: [hl, gl, ceid] });
export const CATALOG: LangInfo[] = [
  L('vi', 'Tiếng Việt', 'Tiếng Việt', 'VI', 'vi', 'vi_VN', 'VN'),
  L('en', 'Tiếng Anh', 'English', 'EN', 'en', 'en_US', 'US', 'en-US', 'US:en'),
  L('zh-cn', 'Tiếng Trung giản thể', '简体中文', '中文', 'zh-CN', 'zh_CN', 'CN', 'zh-CN', 'CN:zh-Hans'),
  L('zh-tw', 'Tiếng Trung phồn thể', '繁體中文', '繁中', 'zh-TW', 'zh_TW', 'TW', 'zh-TW', 'TW:zh-Hant'),
  L('ko', 'Tiếng Hàn', '한국어', '한국어', 'ko', 'ko_KR', 'KR'),
  L('ja', 'Tiếng Nhật', '日本語', '日本語', 'ja', 'ja_JP', 'JP'),
  L('th', 'Tiếng Thái', 'ไทย', 'ไทย', 'th', 'th_TH', 'TH'),
  L('id', 'Tiếng Indonesia', 'Bahasa Indonesia', 'ID', 'id', 'id_ID', 'ID'),
  L('ms', 'Tiếng Mã Lai', 'Bahasa Melayu', 'MS', 'ms', 'ms_MY', 'MY'),
  L('km', 'Tiếng Khmer', 'ខ្មែរ', 'ខ្មែរ', 'km', 'km_KH', 'KH'),
  L('lo', 'Tiếng Lào', 'ລາວ', 'ລາວ', 'lo', 'lo_LA', 'LA'),
  L('my', 'Tiếng Myanmar', 'မြန်မာ', 'MY', 'my', 'my_MM', 'MM'),
  L('fil', 'Tiếng Philippines', 'Filipino', 'FIL', 'fil', 'tl_PH', 'PH'),
  L('hi', 'Tiếng Hindi', 'हिन्दी', 'हिन्दी', 'hi', 'hi_IN', 'IN'),
  L('ru', 'Tiếng Nga', 'Русский', 'RU', 'ru', 'ru_RU', 'RU'),
  L('fr', 'Tiếng Pháp', 'Français', 'FR', 'fr', 'fr_FR', 'FR'),
  L('de', 'Tiếng Đức', 'Deutsch', 'DE', 'de', 'de_DE', 'DE'),
  L('es', 'Tiếng Tây Ban Nha', 'Español', 'ES', 'es', 'es_ES', 'ES'),
  L('pt', 'Tiếng Bồ Đào Nha', 'Português', 'PT', 'pt', 'pt_BR', 'BR'),
  L('it', 'Tiếng Ý', 'Italiano', 'IT', 'it', 'it_IT', 'IT'),
  L('nl', 'Tiếng Hà Lan', 'Nederlands', 'NL', 'nl', 'nl_NL', 'NL'),
  L('pl', 'Tiếng Ba Lan', 'Polski', 'PL', 'pl', 'pl_PL', 'PL'),
  L('tr', 'Tiếng Thổ Nhĩ Kỳ', 'Türkçe', 'TR', 'tr', 'tr_TR', 'TR'),
];
export const langInfo = (code: Lang): LangInfo => CATALOG.find((l) => l.code === code) ?? L(code, code, code, code.toUpperCase(), code, code, 'US');
export const isKnownLang = (v: unknown): v is Lang => typeof v === 'string' && CATALOG.some((l) => l.code === v);

/** Ngôn ngữ gốc: mọi bản dịch xuất phát từ đây, không xóa hay ẩn được. */
export const DEFAULT_LANG: Lang = 'vi';
export interface LangConfig { list: { code: Lang; live: boolean }[]; past: Lang[] }
export const DEFAULT_CONFIG: LangConfig = { list: [{ code: 'vi', live: true }, { code: 'en', live: true }, { code: 'zh-cn', live: true }], past: [] };

/** Mọi ngôn ngữ đang quản lý trong CMS. Mảng được cập nhật tại chỗ từ database ở đầu mỗi request. */
export const LANGS: Lang[] = DEFAULT_CONFIG.list.map((l) => l.code);
/** Ngôn ngữ khách và Google nhìn thấy. */
export const PUBLIC_LANGS: Lang[] = [...LANGS];
const past = new Set<Lang>();
const overrides = new Map<Lang, Record<string, string>>();

export function parseLangConfig(raw: string | undefined): LangConfig {
  try {
    const o = JSON.parse(raw ?? '') as LangConfig, seen = new Set<string>();
    const list = o.list.filter((l) => isKnownLang(l?.code) && !seen.has(l.code) && seen.add(l.code)).map((l) => ({ code: l.code, live: l.code === DEFAULT_LANG || l.live === true }));
    if (!seen.has(DEFAULT_LANG)) list.unshift({ code: DEFAULT_LANG, live: true });
    return { list, past: (Array.isArray(o.past) ? o.past : []).filter((c) => isKnownLang(c) && !seen.has(c)) };
  } catch { return structuredClone(DEFAULT_CONFIG); }
}
export function applyLanguages(c: LangConfig, ui: Record<Lang, Record<string, string>> = {}) {
  LANGS.splice(0, LANGS.length, ...c.list.map((l) => l.code));
  PUBLIC_LANGS.splice(0, PUBLIC_LANGS.length, ...c.list.filter((l) => l.live).map((l) => l.code));
  past.clear(); for (const p of c.past) past.add(p);
  overrides.clear(); for (const [l, m] of Object.entries(ui)) overrides.set(l, m);
}
export const uiOverride = (lang: Lang, key: string) => overrides.get(lang)?.[key];
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && LANGS.includes(v);
/** Trang công khai chỉ mở với ngôn ngữ đang hiển thị; người đăng nhập xem trước được cả ngôn ngữ đang chuẩn bị. */
export const isVisibleLang = (v: unknown, preview = false): v is Lang => typeof v === 'string' && (PUBLIC_LANGS.includes(v) || (preview && LANGS.includes(v)));
/** Ngôn ngữ từng có trên website nhưng đang ẩn hoặc đã bỏ: link cũ chuyển về tiếng Việt thay vì báo lỗi. */
export const isRetiredLang = (v: unknown) => typeof v === 'string' && !PUBLIC_LANGS.includes(v) && (LANGS.includes(v) || past.has(v));
