import { describe, expect, it } from 'vitest';
import { buildPrompt, chatRequest, modelsRequest, parseDraft, providerError, readModels, readText, safeBaseUrl, validateWrite } from '../../src/core/ai.ts';
import { maskSecret, openSecret, sealSecret } from '../../src/core/secret.ts';

const T = 'test-token-0123456789abcdef';
describe('mã hóa API key', () => {
  it('mã hóa rồi giải mã đúng; mỗi lần ra chuỗi khác; sai token thì không mở được', async () => {
    const a = await sealSecret('sk-ant-secret-ABCD1234', T), b = await sealSecret('sk-ant-secret-ABCD1234', T);
    expect(a).not.toContain('secret'); expect(a).not.toBe(b);
    expect(await openSecret(a, T)).toBe('sk-ant-secret-ABCD1234');
    await expect(openSecret(a, 'another-token-0123456789')).rejects.toMatchObject({ code: 'ai_key' });
    await expect(sealSecret('x', 'short')).rejects.toMatchObject({ status: 503 });
    expect(maskSecret('sk-ant-secret-ABCD1234')).toBe('sk-…1234');
  });
});

describe('nhà cung cấp AI', () => {
  const c = (provider: any, extra = {}) => ({ provider, model: 'm1', apiKey: 'KEY', ...extra });
  it('dựng đúng yêu cầu cho từng nhà cung cấp', () => {
    const an = chatRequest(c('anthropic'), 'S', 'U');
    expect(an.url).toBe('https://api.anthropic.com/v1/messages');
    expect(an.init.headers).toMatchObject({ 'x-api-key': 'KEY', 'anthropic-version': '2023-06-01' });
    expect(JSON.parse(String(an.init.body))).toMatchObject({ model: 'm1', system: 'S', messages: [{ role: 'user', content: 'U' }] });
    expect(chatRequest(c('openai'), 'S', 'U').url).toBe('https://api.openai.com/v1/chat/completions');
    const or = chatRequest(c('openrouter'), 'S', 'U');
    expect(or.url).toBe('https://openrouter.ai/api/v1/chat/completions'); expect(or.init.headers).toMatchObject({ Authorization: 'Bearer KEY', 'X-Title': 'Han Di CMS' });
    const g = chatRequest(c('gemini', { model: 'models/gemini-x' }), 'S', 'U');
    expect(g.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent'); expect(g.init.headers).toMatchObject({ 'x-goog-api-key': 'KEY' });
    expect(chatRequest(c('custom', { baseUrl: 'https://api.deepseek.com/v1/' }), 'S', 'U').url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(modelsRequest(c('gemini')).url).toContain('/v1beta/models');
  });
  it('địa chỉ tùy chỉnh chỉ nhận https công khai', () => {
    expect(safeBaseUrl('https://api.groq.com/openai/v1/chat/completions')).toBe('https://api.groq.com/openai/v1');
    for (const bad of ['http://api.x.ai/v1', 'https://localhost/v1', 'https://127.0.0.1/v1', 'https://a:b@api.x.ai', 'https://api.x.ai:8443/v1', 'https://db.internal/v1', 'https://[::1]/v1', 'nope']) expect(() => safeBaseUrl(bad)).toThrow();
  });
  it('đọc kết quả và danh sách model', () => {
    expect(readText('anthropic', { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] })).toBe('ab');
    expect(readText('openai', { choices: [{ message: { content: 'x' } }] })).toBe('x');
    expect(readText('gemini', { candidates: [{ content: { parts: [{ text: 'g' }] } }] })).toBe('g');
    expect(readModels('gemini', { models: [{ name: 'models/b', supportedGenerationMethods: ['generateContent'] }, { name: 'models/emb', supportedGenerationMethods: ['embedContent'] }] })).toEqual(['b']);
    expect(readModels('openai', { data: [{ id: 'z' }, { id: 'a' }, { id: '<bad>' }] })).toEqual(['a', 'z']);
  });
  it('lỗi dễ hiểu theo mã', () => {
    expect(providerError(401, {}).code).toBe('ai_key');
    expect(providerError(400, { error: { message: 'Your credit balance is too low' } }).code).toBe('ai_quota');
    expect(providerError(404, {}).code).toBe('ai_model');
    expect(providerError(429, {}).status).toBe(429);
  });
});

describe('lời nhắc và bài nháp', () => {
  it('validate đầu vào; luôn có tiếng Việt', () => {
    expect(() => validateWrite({ topic: 'ab' })).toThrow();
    expect(validateWrite({ topic: 'Chọn sầu riêng', langs: ['en'], length: 'huge', tone: 'x' })).toMatchObject({ langs: ['vi', 'en'], length: 'medium', tone: 'friendly' });
  });
  it('lời nhắc cấm bịa thông tin doanh nghiệp', () => {
    const { system, user } = buildPrompt(validateWrite({ topic: 'Bảo quản sầu riêng cấp đông' }), { name: 'Hân Di', address: '', services: ['Cấp đông'] });
    expect(system).toMatch(/KHÔNG bịa giá/); expect(system).toContain('[CẦN BỔ SUNG]');
    expect(user).toContain('Bảo quản sầu riêng cấp đông'); expect(user).toContain('"zh-cn"');
  });
  it('đọc JSON kể cả khi bọc ```; cắt độ dài; slug chuẩn', () => {
    const d = parseDraft('Đây:\n```json\n{"vi":{"name":"Cách chọn sầu riêng","summary":"s","body":"<h2>A</h2><p>b</p>","slug":"","metaTitle":"t","metaDescription":"d"},"en":{"name":""},"imageSuggestion":"ảnh vườn"}\n```', ['vi', 'en']);
    expect(d.i18n.vi).toMatchObject({ name: 'Cách chọn sầu riêng', slug: 'cach-chon-sau-rieng' });
    expect(d.i18n.en).toBeUndefined(); expect(d.imageSuggestion).toBe('ảnh vườn');
    expect(() => parseDraft('xin lỗi', ['vi'])).toThrow(); expect(() => parseDraft('{"en":{"name":"x"}}', ['vi', 'en'])).toThrow();
  });
});
