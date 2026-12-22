// Dịch vụ viết bài bằng AI. Key mã hóa trong meta ("secret:ai"), không bao giờ trả về trình duyệt, không nằm trong sao lưu.
import { AppError, type Actor, type AppDeps, type EntryData } from '../core/types.ts';
import { buildPrompt, chatRequest, isProvider, modelsRequest, parseDraft, PROVIDERS, providerError, readModels, readText, safeBaseUrl, validateWrite, type Connection, type ProviderId } from '../core/ai.ts';
import { readTranslation, translatePrompt, type Item } from '../core/translate.ts';
import { maskSecret, openSecret, sealSecret } from '../core/secret.ts';
import { auditStmt, metaRepo } from '../repositories/misc.ts';
import { requireDb } from './system.ts';
import { contentService } from './content.ts';
import { siteService } from './site.ts';

export const AI_KEY = 'secret:ai', AI_USAGE = 'ai.usage';
interface Stored { provider: ProviderId; model: string; baseUrl: string; key: string; masked: string; dailyLimit: number; enabled: boolean; updatedAt?: string; updatedBy?: string }
export interface AiPublic { provider: ProviderId | ''; model: string; baseUrl: string; hasKey: boolean; masked: string; dailyLimit: number; enabled: boolean; usage: { today: number; month: number }; providers: typeof PROVIDERS; updatedAt?: string; updatedBy?: string }

const TIMEOUT = 150_000;

export function aiService(deps: AppDeps) {
  const db = requireDb(deps), meta = metaRepo(db);
  const day = () => deps.now().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const read = async (): Promise<Stored | null> => { const r = await meta.get(AI_KEY); if (!r) return null; try { return JSON.parse(r) as Stored; } catch { return null; } };
  const usage = async () => { const u = JSON.parse((await meta.get(AI_USAGE)) || '{}') as { day?: string; today?: number; month?: string; monthCount?: number }; const d = day();
    return { day: d, today: u.day === d ? u.today ?? 0 : 0, month: d.slice(0, 7), monthCount: u.month === d.slice(0, 7) ? u.monthCount ?? 0 : 0 }; };
  async function call(c: Connection, req: { url: string; init: RequestInit }) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT);
    let res: Response;
    try { res = await deps.fetch(req.url, { ...req.init, signal: ctl.signal, redirect: 'manual' }); }
    catch (e) { if (!ctl.signal.aborted) console.error('CMS AI: không gọi được', new URL(req.url).hostname, e instanceof Error ? e.message : e); throw new AppError(504, ctl.signal.aborted ? 'AI phản hồi quá lâu. Thử độ dài ngắn hơn hoặc thử lại.' : 'Không kết nối được nhà cung cấp AI.', 'ai_network'); }
    finally { clearTimeout(t); }
    // Workers không hỗ trợ redirect 'error', nên tự chặn: không bao giờ gửi API key sang địa chỉ khác.
    if (res.status >= 300 && res.status < 400) throw new AppError(502, 'Nhà cung cấp AI chuyển hướng sang địa chỉ khác. Kiểm tra lại địa chỉ API.', 'ai_redirect');
    const body = await res.json().catch(() => null);
    if (!res.ok) throw providerError(res.status, body);
    void c; return body;
  }
  async function connection(): Promise<Connection & { s: Stored }> {
    const s = await read();
    if (!s || !s.key) throw new AppError(409, 'Chưa cài API key. Admin vào Quản trị → Viết bài bằng AI để dán key.', 'ai_not_configured');
    if (!s.enabled) throw new AppError(409, 'Chức năng viết bài bằng AI đang tắt.', 'ai_disabled');
    if (!s.model) throw new AppError(409, 'Chưa chọn model AI. Admin vào Viết bài bằng AI để chọn.', 'ai_model');
    return { provider: s.provider, model: s.model, baseUrl: s.baseUrl, apiKey: await openSecret(s.key, deps.config.cmsToken), s };
  }

  const self = {
    async getPublic(): Promise<AiPublic> {
      const s = await read(), u = await usage();
      return { provider: s?.provider ?? '', model: s?.model ?? '', baseUrl: s?.baseUrl ?? '', hasKey: !!s?.key, masked: s?.masked ?? '', dailyLimit: s?.dailyLimit ?? 20, enabled: s?.enabled ?? true,
        usage: { today: u.today, month: u.monthCount }, providers: PROVIDERS, ...(s?.updatedAt ? { updatedAt: s.updatedAt, updatedBy: s.updatedBy } : {}) };
    },
    /** Lưu cấu hình. apiKey rỗng = giữ key cũ (khi cùng nhà cung cấp). */
    async save(b: Record<string, unknown>, actor: Actor): Promise<AiPublic> {
      if (!isProvider(b.provider)) throw new AppError(422, 'Chọn nhà cung cấp AI.', 'validation');
      const old = await read(), provider = b.provider;
      const baseUrl = provider === 'custom' ? safeBaseUrl(b.baseUrl) : '';
      const model = typeof b.model === 'string' ? b.model.trim().slice(0, 120) : '';
      if (model && !/^[\w.:/@-]+$/.test(model)) throw new AppError(422, 'Tên model không hợp lệ.', 'validation');
      const dailyLimit = Math.max(1, Math.min(500, Math.floor(Number(b.dailyLimit) || 20)));
      const raw = typeof b.apiKey === 'string' ? b.apiKey.trim() : '';
      if (raw && (raw.length < 10 || raw.length > 400 || /\s/.test(raw))) throw new AppError(422, 'API key không đúng dạng (dán nguyên key, không có khoảng trắng).', 'validation');
      let key = old?.key ?? '', masked = old?.masked ?? '';
      if (raw) { key = await sealSecret(raw, deps.config.cmsToken); masked = maskSecret(raw); }
      else if (!old?.key || old.provider !== provider || (provider === 'custom' && old.baseUrl !== baseUrl)) throw new AppError(422, 'Dán API key của nhà cung cấp này.', 'validation');
      const at = deps.now().toISOString();
      const next: Stored = { provider, model, baseUrl, key, masked, dailyLimit, enabled: b.enabled !== false, updatedAt: at, updatedBy: actor.name };
      await db.batch([meta.setStmt(AI_KEY, JSON.stringify(next)), auditStmt(at, actor, 'ai.settings', 'ai', provider, `${provider}${model ? ` · ${model}` : ''}${raw ? ' · đổi key' : ''}${next.enabled ? '' : ' · tắt'}`)]);
      return self.getPublic();
    },
    async remove(actor: Actor) {
      await db.batch([{ sql: 'DELETE FROM meta WHERE key=?', params: [AI_KEY] }, auditStmt(deps.now().toISOString(), actor, 'ai.settings', 'ai', '', 'xóa API key')]);
      return self.getPublic();
    },
    /** Kiểm tra key bằng cách lấy danh sách model (không tốn lượt viết). */
    async test(): Promise<{ ok: true; models: string[] }> {
      const s = await read();
      if (!s?.key) throw new AppError(409, 'Lưu API key trước rồi bấm Kiểm tra.', 'ai_not_configured');
      const c = { provider: s.provider, baseUrl: s.baseUrl, apiKey: await openSecret(s.key, deps.config.cmsToken), model: s.model };
      return { ok: true, models: readModels(s.provider, await call(c, modelsRequest(c))) };
    },
    /** Dịch một gói chữ. Thử lại một lần khi AI trả kết quả hỏng. */
    async translate(items: Item[], lang: string): Promise<Record<string, string>> {
      const c = await connection(), { system, user } = translatePrompt(items, lang, 'Hân Di');
      const once = async () => readTranslation(readText(c.provider, await call(c, chatRequest(c, system, user, 16000))), items);
      try { return await once(); } catch (e) { if (e instanceof AppError && e.code === 'ai_parse') return once(); throw e; }
    },
    /** Viết một bài nháp. Không bao giờ tự xuất bản. */
    async write(b: Record<string, unknown>, actor: Actor) {
      const w = validateWrite(b), c = await connection(), u = await usage();
      if (u.today >= c.s.dailyLimit) throw new AppError(429, `Đã dùng hết ${c.s.dailyLimit} lượt viết bài AI hôm nay. Admin có thể tăng giới hạn ở mục Viết bài bằng AI.`, 'ai_limit');
      await meta.set(AI_USAGE, JSON.stringify({ day: u.day, today: u.today + 1, month: u.month, monthCount: u.monthCount + 1 }));
      const site = await siteService(deps).load('vi');
      const { system, user } = buildPrompt(w, { name: String(site.settings.companyName || 'Hân Di'), address: String(site.settings.address || ''), services: site.services.map((x) => String(x.v.name)).filter(Boolean) });
      let draft;
      try { draft = parseDraft(readText(c.provider, await call(c, chatRequest(c, system, user))), w.langs); }
      catch (e) { const n = await usage(); await meta.set(AI_USAGE, JSON.stringify({ day: n.day, today: Math.max(0, n.today - 1), month: n.month, monthCount: Math.max(0, n.monthCount - 1) })); throw e; }
      const data: EntryData = { shared: { image: '', category: w.category, sourceName: '', sourceUrl: '', ogImage: '', noindex: false }, i18n: {} };
      for (const [l, x] of Object.entries(draft.i18n)) data.i18n[l as keyof typeof data.i18n] = { ...x, author: '', canonical: '' };
      const entry = await contentService(deps).create('post', data, actor);
      await db.batch([auditStmt(deps.now().toISOString(), actor, 'ai.generate', 'post', entry.id, `${c.provider} · ${c.model} · ${w.topic.slice(0, 120)}`)]);
      return { id: entry.id, imageSuggestion: draft.imageSuggestion, langs: Object.keys(draft.i18n), missing: Object.values(draft.i18n).some((x) => /\[CẦN BỔ SUNG\]/.test((x?.body ?? '') + (x?.summary ?? ''))) };
    },
  };
  return self;
}
