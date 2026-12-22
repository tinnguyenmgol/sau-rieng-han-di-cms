// Viết bài bằng AI: nhà cung cấp, lời nhắc và đọc kết quả. Không phụ thuộc hosting (chỉ dùng fetch).
// Nguyên tắc: bài AI viết luôn là BẢN NHÁP; không bịa giá, sản lượng, chứng nhận hay thông tin công ty.
import { AppError, LANGS, type Lang } from './types.ts';
import { slugify } from './util.ts';

export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'openrouter' | 'custom';
export interface ProviderInfo { id: ProviderId; name: string; keyHint: string; modelHint: string; defaultModel: string; docs: string }
export const PROVIDERS: ProviderInfo[] = [
  { id: 'anthropic', name: 'Anthropic (Claude)', keyHint: 'sk-ant-…', modelHint: 'ví dụ claude-sonnet-5-5', defaultModel: 'claude-sonnet-5-5', docs: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai', name: 'OpenAI (ChatGPT)', keyHint: 'sk-…', modelHint: 'bấm "Kiểm tra key" để chọn model', defaultModel: '', docs: 'https://platform.openai.com/api-keys' },
  { id: 'gemini', name: 'Google Gemini', keyHint: 'AIza…', modelHint: 'bấm "Kiểm tra key" để chọn model', defaultModel: '', docs: 'https://aistudio.google.com/apikey' },
  { id: 'openrouter', name: 'OpenRouter (nhiều model)', keyHint: 'sk-or-…', modelHint: 'ví dụ anthropic/claude-sonnet-5-5', defaultModel: '', docs: 'https://openrouter.ai/keys' },
  { id: 'custom', name: 'Tùy chỉnh (chuẩn OpenAI: DeepSeek, Groq, Mistral, xAI…)', keyHint: 'API key của nhà cung cấp', modelHint: 'tên model của nhà cung cấp', defaultModel: '', docs: '' },
];
export const isProvider = (v: unknown): v is ProviderId => typeof v === 'string' && PROVIDERS.some((p) => p.id === v);

/** Địa chỉ API tùy chỉnh: chỉ https công khai (chặn gọi vào mạng nội bộ). Trả về gốc .../v1 không có dấu / cuối. */
export function safeBaseUrl(raw: unknown): string {
  let u: URL;
  try { u = new URL(String(raw ?? '').trim()); } catch { throw new AppError(422, 'Địa chỉ API không hợp lệ (ví dụ https://api.deepseek.com/v1).', 'validation'); }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash || !/\.[a-z][a-z0-9-]+$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|arpa|test|invalid)$/.test(h) || /^[\d.]+$/.test(h) || h.includes(':')) {
    throw new AppError(422, 'Địa chỉ API phải là link https công khai, ví dụ https://api.deepseek.com/v1.', 'validation');
  }
  return u.toString().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
}

export interface Connection { provider: ProviderId; model: string; apiKey: string; baseUrl?: string }
interface Req { url: string; init: RequestInit }
const J = { 'Content-Type': 'application/json' };
const SITE = { 'HTTP-Referer': 'https://saurienghandi.com', 'X-Title': 'Han Di CMS' };

function openaiBase(c: Connection) { return c.provider === 'openai' ? 'https://api.openai.com/v1' : c.provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : safeBaseUrl(c.baseUrl); }

/** Yêu cầu sinh văn bản (trả về JSON) theo từng nhà cung cấp. */
export function chatRequest(c: Connection, system: string, user: string, maxTokens = 12000): Req {
  if (c.provider === 'anthropic') return { url: 'https://api.anthropic.com/v1/messages', init: { method: 'POST', headers: { ...J, 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: c.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }) } };
  if (c.provider === 'gemini') return { url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model.replace(/^models\//, ''))}:generateContent`, init: { method: 'POST', headers: { ...J, 'x-goog-api-key': c.apiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { maxOutputTokens: maxTokens, responseMimeType: 'application/json' } }) } };
  return { url: `${openaiBase(c)}/chat/completions`, init: { method: 'POST', headers: { ...J, Authorization: `Bearer ${c.apiKey}`, ...(c.provider === 'openrouter' ? SITE : {}) },
    body: JSON.stringify({ model: c.model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) } };
}
/** Danh sách model (dùng để kiểm tra key). */
export function modelsRequest(c: Omit<Connection, 'model'>): Req {
  if (c.provider === 'anthropic') return { url: 'https://api.anthropic.com/v1/models?limit=100', init: { headers: { 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01' } } };
  if (c.provider === 'gemini') return { url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', init: { headers: { 'x-goog-api-key': c.apiKey } } };
  return { url: `${openaiBase(c as Connection)}/models`, init: { headers: { Authorization: `Bearer ${c.apiKey}`, ...(c.provider === 'openrouter' ? SITE : {}) } } };
}
export function readModels(provider: ProviderId, body: any): string[] {
  const list: string[] = provider === 'gemini'
    ? (body?.models ?? []).filter((m: any) => (m?.supportedGenerationMethods ?? ['generateContent']).includes('generateContent')).map((m: any) => String(m?.name ?? '').replace(/^models\//, ''))
    : (body?.data ?? []).map((m: any) => String(m?.id ?? ''));
  return [...new Set(list.filter((x) => /^[\w.:/@-]{1,120}$/.test(x)))].sort().slice(0, 400);
}
export function readText(provider: ProviderId, body: any): string {
  if (provider === 'anthropic') return (body?.content ?? []).filter((p: any) => p?.type === 'text').map((p: any) => p.text).join('');
  if (provider === 'gemini') return (body?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p?.text ?? '').join('');
  const m = body?.choices?.[0]?.message?.content;
  return typeof m === 'string' ? m : Array.isArray(m) ? m.map((p: any) => p?.text ?? '').join('') : '';
}
/** Thông báo lỗi dễ hiểu, không lộ key. */
export function providerError(status: number, body: unknown): AppError {
  const raw = JSON.stringify(body ?? '').toLowerCase();
  if (status === 401 || status === 403 || /invalid.{0,20}(api.?key|x-api-key|authentication)|api key not valid|incorrect api key/.test(raw)) return new AppError(422, 'API key không đúng hoặc đã bị thu hồi. Kiểm tra lại key ở mục Viết bài bằng AI.', 'ai_key');
  if (status === 402 || /insufficient|credit|quota|billing|balance/.test(raw)) return new AppError(422, 'Tài khoản AI hết hạn mức hoặc chưa nạp tiền. Kiểm tra trang thanh toán của nhà cung cấp.', 'ai_quota');
  if (status === 404 || /model.{0,40}(not found|does not exist|not supported)|unknown model/.test(raw)) return new AppError(422, 'Không tìm thấy model này. Bấm "Kiểm tra key" để chọn model có sẵn.', 'ai_model');
  if (status === 429) return new AppError(429, 'Nhà cung cấp AI đang giới hạn tốc độ. Thử lại sau ít phút.', 'ai_rate');
  return new AppError(502, `Nhà cung cấp AI báo lỗi (mã ${status}). Thử lại sau.`, 'ai_error');
}

export const LENGTHS = { short: 'khoảng 500 từ', medium: 'khoảng 900 từ', long: 'khoảng 1500 từ' } as const;
export const TONES = { friendly: 'gần gũi, dễ hiểu cho người mua và nhà vườn', expert: 'chuyên môn, chính xác, cho đối tác và nhà nhập khẩu', news: 'tin tức, khách quan, súc tích' } as const;
export interface WriteInput { topic: string; keywords: string; length: keyof typeof LENGTHS; tone: keyof typeof TONES; notes: string; langs: Lang[]; category: string }

export function validateWrite(b: Record<string, unknown>): WriteInput {
  const s = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '');
  const topic = s(b.topic, 300);
  if (topic.length < 5) throw new AppError(422, 'Nhập chủ đề bài viết (ít nhất 5 ký tự).', 'validation');
  const langs = Array.isArray(b.langs) ? LANGS.filter((l) => (b.langs as unknown[]).includes(l)) : [...LANGS];
  if (!langs.includes('vi')) langs.unshift('vi');
  return { topic, keywords: s(b.keywords, 300), length: (b.length as keyof typeof LENGTHS) in LENGTHS ? (b.length as keyof typeof LENGTHS) : 'medium',
    tone: (b.tone as keyof typeof TONES) in TONES ? (b.tone as keyof typeof TONES) : 'friendly', notes: s(b.notes, 4000), langs, category: s(b.category, 64) };
}

const LANG_NAME: Record<Lang, string> = { vi: 'tiếng Việt', en: 'tiếng Anh (English)', 'zh-cn': 'tiếng Trung giản thể (简体中文)' };
export const MISSING = '[CẦN BỔ SUNG]';

export function buildPrompt(w: WriteInput, company: { name: string; services: string[]; address: string }) {
  const system = [
    `Bạn là biên tập viên nội dung cho website của ${company.name || 'Hân Di'}, doanh nghiệp sầu riêng tại Việt Nam${company.address ? ` (${company.address})` : ''}.`,
    company.services.length ? `Dịch vụ của doanh nghiệp: ${company.services.join('; ')}.` : '',
    'QUY TẮC BẮT BUỘC:',
    `1. KHÔNG bịa giá, sản lượng, công suất, số năm hoạt động, số khách hàng, chứng nhận, giải thưởng, tên đối tác hay bất kỳ thông tin nào về doanh nghiệp. Chỉ dùng thông tin trong phần "Thông tin thật từ doanh nghiệp". Chỗ cần số liệu hay thông tin doanh nghiệp mà không được cung cấp thì ghi đúng "${MISSING}".`,
    '2. Kiến thức chung về sầu riêng, nông nghiệp, bảo quản được viết, nhưng không khẳng định số liệu thị trường cụ thể nếu không chắc chắn; không trích dẫn nguồn không có thật.',
    '3. Viết mới bằng lời của mình, không sao chép bài của nơi khác. Có ích cho người đọc, tối ưu SEO tự nhiên (không nhồi từ khóa).',
    '4. Nội dung (body) là HTML đơn giản, chỉ dùng các thẻ: h2, h3, p, ul, ol, li, strong, em, blockquote. Không dùng h1, ảnh, link, script, style.',
    '5. Bản dịch giữ đúng ý bản tiếng Việt, tự nhiên với người bản ngữ; giữ nguyên "' + MISSING + '" ở chỗ thiếu thông tin.',
    '6. Chỉ trả về MỘT đối tượng JSON hợp lệ, không thêm chữ nào khác, không bọc trong ```.',
  ].filter(Boolean).join('\n');
  const shape = Object.fromEntries(w.langs.map((l) => [l, { name: 'tiêu đề', summary: 'tóm tắt 1-2 câu', body: '<h2>…</h2><p>…</p>', slug: 'duong-dan-khong-dau', metaTitle: 'tối đa 60 ký tự', metaDescription: 'tối đa 155 ký tự' }]));
  const user = [
    `Chủ đề: ${w.topic}`, w.keywords ? `Từ khóa SEO: ${w.keywords}` : '', `Độ dài bản tiếng Việt: ${LENGTHS[w.length]}.`, `Giọng văn: ${TONES[w.tone]}.`,
    `Ngôn ngữ cần viết: ${w.langs.map((l) => LANG_NAME[l]).join(', ')}.`,
    `Thông tin thật từ doanh nghiệp: ${w.notes || '(không có — mọi chỗ cần thông tin doanh nghiệp ghi ' + MISSING + ')'}`,
    'Thêm khóa "imageSuggestion" (tiếng Việt): mô tả ngắn loại ảnh thật của doanh nghiệp nên dùng làm ảnh đại diện.',
    `Trả về JSON đúng dạng: ${JSON.stringify({ ...shape, imageSuggestion: '…' })}`,
  ].filter(Boolean).join('\n');
  return { system, user };
}

export interface Draft { i18n: Partial<Record<Lang, { name: string; summary: string; body: string; slug: string; metaTitle: string; metaDescription: string }>>; imageSuggestion: string }

/** Đọc JSON từ câu trả lời của AI (chịu được ```json … ``` và chữ thừa hai đầu). */
export function parseDraft(text: string, langs: Lang[]): Draft {
  let t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new AppError(502, 'AI trả về kết quả không đọc được. Thử lại hoặc chọn model khác.', 'ai_parse');
  t = t.slice(a, b + 1);
  let o: any;
  try { o = JSON.parse(t); } catch { throw new AppError(502, 'AI trả về kết quả không đọc được (bài quá dài hoặc bị cắt). Thử độ dài ngắn hơn hoặc model khác.', 'ai_parse'); }
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const i18n: Draft['i18n'] = {};
  for (const l of langs) {
    const x = o?.[l];
    if (!x || !str(x.name, 200)) continue;
    const name = str(x.name, 200);
    i18n[l] = { name, summary: str(x.summary, 600), body: str(x.body, 100000), slug: slugify(str(x.slug, 100) || name).slice(0, 100),
      metaTitle: str(x.metaTitle, 120), metaDescription: str(x.metaDescription, 320) };
  }
  if (!i18n.vi) throw new AppError(502, 'AI chưa viết được bản tiếng Việt. Thử lại.', 'ai_parse');
  return { i18n, imageSuggestion: str(o?.imageSuggestion, 300) };
}
