// Viết bài bằng AI: trang cài đặt (Admin) và hộp "Viết bằng AI" trong mục Bài viết (Editor trở lên).
import { useEffect, useState } from 'preact/hooks';
import { api, LANGS, type Me } from './api.ts';
import { attempt, ask, Button, Input, Modal, Page, toast } from './ui.tsx';
import { GuideButton } from './guide.tsx';

interface Provider { id: string; name: string; keyHint: string; modelHint: string; defaultModel: string; docs: string }
interface Cfg { provider: string; model: string; baseUrl: string; hasKey: boolean; masked: string; dailyLimit: number; enabled: boolean; usage: { today: number; month: number }; providers: Provider[]; updatedAt?: string; updatedBy?: string }
const when = (s?: string) => (s ? new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '');

export function AiSettingsPage() {
  const [cfg, setCfg] = useState<Cfg>(); const [v, set] = useState({ provider: '', model: '', baseUrl: '', apiKey: '', dailyLimit: 20, enabled: true });
  const [models, setModels] = useState<string[]>([]); const [busy, setBusy] = useState('');
  const take = (c: Cfg) => { setCfg(c); set({ provider: c.provider || 'anthropic', model: c.model || (c.provider ? '' : 'claude-sonnet-5-5'), baseUrl: c.baseUrl, apiKey: '', dailyLimit: c.dailyLimit, enabled: c.enabled }); };
  useEffect(() => { void attempt(() => api<Cfg>('GET', 'ai')).then((c) => c && take(c)); }, []);
  if (!cfg) return <Page title="Viết bài bằng AI">{<p>Đang tải…</p>}</Page>;
  const p = cfg.providers.find((x) => x.id === v.provider) ?? cfg.providers[0]!;
  const sameProvider = cfg.hasKey && cfg.provider === v.provider && (v.provider !== 'custom' || cfg.baseUrl === v.baseUrl);
  const save = async () => { setBusy('save'); const c = await attempt(() => api<Cfg>('PUT', 'ai', v), 'Đã lưu cài đặt AI.'); setBusy(''); if (c) { take(c); } };
  const test = async () => { setBusy('test'); const r = await attempt(() => api<{ models: string[] }>('POST', 'ai/test')); setBusy(''); if (r) { setModels(r.models); toast(`Key dùng được. Có ${r.models.length} model để chọn.`); } };
  const remove = async () => { if (!(await ask('Xóa API key đã lưu? Chức năng viết bài AI sẽ ngừng cho đến khi dán key mới.', 'Xóa key', true))) return; const c = await attempt(() => api<Cfg>('DELETE', 'ai'), 'Đã xóa API key.'); if (c) { take(c); setModels([]); } };
  return <Page title="Viết bài bằng AI" actions={<GuideButton id="ai" />}>
    <p class="muted">Dán API key của nhà cung cấp AI để nhân viên bấm "Viết bằng AI" trong mục Bài viết. Bài AI viết luôn là <b>bản nháp</b>: phải đọc, sửa và tự bấm Xuất bản. AI được dặn không bịa giá, sản lượng, chứng nhận; chỗ thiếu thông tin sẽ ghi [CẦN BỔ SUNG].</p>
    <div class="ai-form">
      <label class="field"><span>Nhà cung cấp</span><select value={v.provider} onChange={(e) => { const id = e.currentTarget.value; const np = cfg.providers.find((x) => x.id === id)!; set({ ...v, provider: id, model: id === cfg.provider ? cfg.model : np.defaultModel, apiKey: '' }); setModels([]); }}>{cfg.providers.map((x) => <option value={x.id}>{x.name}</option>)}</select></label>
      {v.provider === 'custom' && <Input label="Địa chỉ API (chuẩn OpenAI)" help="Ví dụ https://api.deepseek.com/v1 · https://api.groq.com/openai/v1 · https://api.mistral.ai/v1 · https://api.x.ai/v1" value={v.baseUrl} onInput={(e: any) => set({ ...v, baseUrl: e.currentTarget.value.trim() })} />}
      <Input label="API key" type="password" autocomplete="off" placeholder={sameProvider ? `Đã lưu: ${cfg.masked} (để trống nếu không đổi)` : p.keyHint} help={p.docs ? `Lấy key tại ${p.docs}` : 'Key được mã hóa trước khi lưu, không hiện lại và không nằm trong file sao lưu.'} value={v.apiKey} onInput={(e: any) => set({ ...v, apiKey: e.currentTarget.value.trim() })} />
      <label class="field"><span>Model</span><input list="ai-models" value={v.model} placeholder={p.modelHint} onInput={(e) => set({ ...v, model: e.currentTarget.value.trim() })} /><datalist id="ai-models">{models.map((m) => <option value={m} />)}</datalist><small class="muted">{models.length ? `Gõ để lọc trong ${models.length} model của key này.` : 'Lưu key rồi bấm "Kiểm tra key" để lấy danh sách model.'}</small></label>
      <Input label="Giới hạn số bài mỗi ngày" type="number" min="1" max="500" value={String(v.dailyLimit)} onInput={(e: any) => set({ ...v, dailyLimit: Number(e.currentTarget.value) })} help={`Hôm nay đã viết ${cfg.usage.today} bài · tháng này ${cfg.usage.month} bài.`} />
      <label class="check"><input type="checkbox" checked={v.enabled} onChange={(e) => set({ ...v, enabled: e.currentTarget.checked })} /> Bật chức năng viết bài bằng AI</label>
      <div class="actions"><Button busy={busy === 'save'} onClick={save}>Lưu cài đặt</Button><Button kind="ghost" busy={busy === 'test'} disabled={!cfg.hasKey} onClick={test}>Kiểm tra key</Button>{cfg.hasKey && <Button kind="ghost" onClick={remove}>Xóa key</Button>}</div>
      {cfg.updatedAt && <p class="muted">Cập nhật: {when(cfg.updatedAt)}{cfg.updatedBy ? ` · ${cfg.updatedBy}` : ''}{cfg.hasKey ? ` · Key: ${cfg.masked}` : ''}</p>}
    </div>
  </Page>;
}

/** Nút + hộp "Viết bằng AI" trong danh sách Bài viết. */
export function AiWriteButton({ me }: { me: Me }) {
  const [open, setOpen] = useState(false); const [st, setSt] = useState<{ hasKey: boolean; enabled: boolean; model: string; usage: { today: number }; dailyLimit: number }>();
  const [cats, setCats] = useState<{ id: string; title: string }[]>([]); const [busy, setBusy] = useState(false);
  const [v, set] = useState({ topic: '', keywords: '', length: 'medium', tone: 'friendly', notes: '', langs: LANGS.slice(0, 3).map(([l]) => l), category: '' });
  useEffect(() => { void api('GET', 'ai').then(setSt, () => {}); }, []);
  if (me.role === 'viewer' || !st) return null;
  const ready = st.hasKey && st.enabled && !!st.model;
  const go = async () => {
    setBusy(true);
    const r = await attempt(() => api<{ id: string; imageSuggestion: string; missing: boolean }>('POST', 'ai/write', v));
    setBusy(false);
    if (!r) return;
    toast(`AI đã viết xong bản nháp.${r.missing ? ' Có chỗ [CẦN BỔ SUNG] cần bạn điền.' : ''}${r.imageSuggestion ? ` Gợi ý ảnh: ${r.imageSuggestion}` : ''}`);
    setOpen(false); location.hash = `#/edit/${r.id}`;
  };
  const openBox = async () => { setOpen(true); if (!cats.length) void api('GET', 'content?kind=post_category').then((l: any[]) => setCats(l.map((x) => ({ id: x.id, title: x.title }))), () => {}); };
  return <>
    <Button kind="ghost" onClick={openBox}>✦ Viết bằng AI</Button>
    {open && <Modal title="Viết bài bằng AI" onClose={() => !busy && setOpen(false)} wide>
      {!ready ? <p>{!st.hasKey ? 'Chưa cài API key. ' : !st.enabled ? 'Chức năng đang tắt. ' : 'Chưa chọn model. '}{me.role === 'admin' ? <a href="#/ai">Mở cài đặt Viết bài bằng AI</a> : 'Nhờ Admin vào Quản trị → Viết bài bằng AI để cài đặt.'}</p> : <form class="ai-write" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <Input label="Chủ đề bài viết *" required minLength={5} maxLength={300} placeholder="Ví dụ: Cách chọn sầu riêng Ri6 chín tự nhiên" value={v.topic} onInput={(e: any) => set({ ...v, topic: e.currentTarget.value })} />
        <Input label="Từ khóa SEO" maxLength={300} placeholder="sầu riêng Ri6, chọn sầu riêng ngon" value={v.keywords} onInput={(e: any) => set({ ...v, keywords: e.currentTarget.value })} />
        <div class="row">
          <label class="field"><span>Độ dài</span><select value={v.length} onChange={(e) => set({ ...v, length: e.currentTarget.value })}><option value="short">Ngắn (~500 từ)</option><option value="medium">Vừa (~900 từ)</option><option value="long">Dài (~1500 từ)</option></select></label>
          <label class="field"><span>Giọng văn</span><select value={v.tone} onChange={(e) => set({ ...v, tone: e.currentTarget.value })}><option value="friendly">Gần gũi</option><option value="expert">Chuyên môn (đối tác)</option><option value="news">Tin tức</option></select></label>
          <label class="field"><span>Danh mục</span><select value={v.category} onChange={(e) => set({ ...v, category: e.currentTarget.value })}><option value="">(không chọn)</option>{cats.map((c) => <option value={c.id}>{c.title}</option>)}</select></label>
        </div>
        <fieldset class="langs-pick"><legend>Ngôn ngữ (nên chọn tối đa 3, ngôn ngữ khác dịch sau bằng nút Dịch)</legend>{LANGS.map(([l, n]) => <label class="check"><input type="checkbox" checked={v.langs.includes(l)} disabled={l === 'vi'} onChange={(e) => set({ ...v, langs: e.currentTarget.checked ? [...v.langs, l] : v.langs.filter((x) => x !== l) })} /> {n}</label>)}</fieldset>
        <label class="field"><span>Thông tin thật của Hân Di muốn đưa vào (tùy chọn)</span><textarea rows={4} maxLength={4000} placeholder="Ví dụ: Hân Di thu mua tại vườn ở Đạ Huoai; cấp đông theo lô; liên hệ hotline 0828 691 313. AI chỉ dùng thông tin bạn ghi ở đây, không tự bịa." value={v.notes} onInput={(e) => set({ ...v, notes: e.currentTarget.value })} /></label>
        <p class="muted">Bài sẽ lưu dạng <b>bản nháp</b> để bạn đọc và sửa trước khi xuất bản. Chọn ảnh đại diện từ thư viện ảnh thật. Thường mất 20–90 giây. Hôm nay còn {Math.max(0, st.dailyLimit - st.usage.today)} lượt.</p>
        <div class="actions"><Button type="submit" busy={busy}>{busy ? 'AI đang viết…' : 'Viết bài nháp'}</Button><Button kind="ghost" type="button" disabled={busy} onClick={() => setOpen(false)}>Hủy</Button></div>
      </form>}
    </Modal>}
  </>;
}
