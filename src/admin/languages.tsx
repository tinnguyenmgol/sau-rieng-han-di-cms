// Quản lý ngôn ngữ: thêm, bớt, bật, ẩn, dịch toàn bộ nội dung bằng AI và sửa chữ trên giao diện.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api, ApiError } from './api.ts';
import { ask, attempt, Button, Modal, Page, toast, useLoad } from './ui.tsx';
import { GuideButton } from './guide.tsx';

interface Row { code: string; name: string; native: string; live: boolean; base: boolean; total: number; full: number; missing: number; uiMissing: number }
interface Data { list: Row[]; available: { code: string; name: string; native: string }[] }
interface Task { id: string; label: string; chars: number }
interface Job { lang: Row; total: number; done: number; now: string[]; failed: string[]; notes: string[]; state: 'run' | 'stopping' | 'end' }
type Mode = 'missing' | 'all';
/** Lỗi do cài đặt hoặc tài khoản AI: dừng ngay, không thử tiếp các mục còn lại. */
const FATAL = new Set(['ai_key', 'ai_quota', 'ai_model', 'ai_not_configured', 'ai_disabled', 'ai_network', 'ai_redirect', 'unauthenticated', 'forbidden', 'rate_limited']);

function UiText({ lang, onClose }: { lang: Row; onClose: () => void }) {
  const [rows, setRows] = useState<{ key: string; vi: string; original: string; value: string }[]>(); const [busy, setBusy] = useState(false);
  useEffect(() => { void attempt(async () => setRows(await api('GET', `languages/${lang.code}/ui`))); }, []);
  return <Modal title={`Chữ trên giao diện: ${lang.name}`} onClose={onClose} wide>
    <p class="muted">Các nút, nhãn và thông báo cố định trên website. Để trống thì dùng chữ mặc định.</p>
    {!rows ? <p>Đang tải…</p> : <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await attempt(() => api('PUT', `languages/${lang.code}/ui`, { values: Object.fromEntries(rows.map((x) => [x.key, x.value])) }), 'Đã lưu. Website đã cập nhật.'); setBusy(false); if (r) onClose(); }}>
      <div class="ui-grid">{rows.map((r, i) => <><span id={`ui-${r.key}`}>{r.vi || 'Thông báo khi trang chưa có bản dịch'}</span><input aria-labelledby={`ui-${r.key}`} value={r.value} placeholder={r.original} maxLength={300} onInput={(e) => { const v = e.currentTarget.value; setRows(rows.map((x, j) => (j === i ? { ...x, value: v } : x))); }} /></>)}</div>
      <div class="row end sticky-foot"><Button type="submit" busy={busy}>Lưu</Button></div></form>}
  </Modal>;
}

export function LanguagesPage({ onChange }: { onChange: () => Promise<unknown> }) {
  const [d, reload, err] = useLoad<Data>(() => api('GET', 'languages'), []);
  const [pick, setPick] = useState(''); const [ui, setUi] = useState<Row | null>(null); const [job, setJob] = useState<Job | null>(null); const [busy, setBusy] = useState('');
  const [start, setStart] = useState<{ lang: Row; mode: Mode; items: Task[]; ui: number } | null>(null); const [publish, setPublish] = useState(true);
  const stop = useRef(false);
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (job && job.state !== 'end') e.preventDefault(); }; addEventListener('beforeunload', h); (window as any).__dirty = !!job && job.state !== 'end'; return () => { removeEventListener('beforeunload', h); }; }, [job]);
  useEffect(() => () => { stop.current = true; (window as any).__dirty = false; }, []);
  const change = async (method: string, path: string, body: unknown, ok: string) => { setBusy(path); const r = await attempt(() => api(method, path, body), ok); if (r) { await onChange(); reload(); } setBusy(''); return r as Data | undefined; };

  const prepare = async (lang: Row, mode: Mode) => {
    setBusy(`plan${lang.code}`);
    const p = await attempt(() => api<{ items: Task[]; ui: number }>('GET', `languages/${lang.code}/plan?mode=${mode}`));
    setBusy('');
    if (!p) return;
    if (!p.items.length && !p.ui) return toast(`${lang.name} đã dịch đủ.`);
    setPublish(true); setStart({ lang, mode, ...p });
  };
  const run = async () => {
    const { lang, mode, items, ui: uiCount } = start!;
    setStart(null); stop.current = false;
    const tasks = [...(uiCount ? [{ id: '', label: 'Chữ trên giao diện' }] : []), ...items.map(({ id, label }) => ({ id, label }))];
    let j: Job = { lang, total: tasks.length, done: 0, now: [], failed: [], notes: [], state: 'run' };
    const put = (x: Partial<Job>) => { j = { ...j, ...x }; setJob(j.state === 'run' && stop.current ? { ...j, state: 'stopping' } : j); };
    put({});
    const worker = async () => {
      for (let t = tasks.shift(); t && !stop.current; t = tasks.shift()) {
        const cur = t; put({ now: [...j.now, cur.label] });
        try {
          const r = cur.id ? await api('POST', 'ai/translate', { id: cur.id, lang: lang.code, mode, publish }) : await api('POST', `languages/${lang.code}/ui/translate`, { mode });
          if (r.note) put({ notes: [...j.notes, `${cur.label}: ${r.note}`] });
          put({ done: j.done + 1 });
        } catch (e) {
          put({ failed: [...j.failed, `${cur.label}: ${e instanceof Error ? e.message : e}`] });
          if (e instanceof ApiError && FATAL.has(e.code)) stop.current = true;
        }
        put({ now: j.now.filter((x) => x !== cur.label) });
      }
    };
    await Promise.all([worker(), worker()]);
    put({ state: 'end', now: [] });
    reload();
  };

  if (!d) return <Page title="Ngôn ngữ"><p>{err || 'Đang tải…'}</p></Page>;
  const running = !!job && job.state !== 'end';
  const chars = start ? start.items.reduce((n, i) => n + i.chars, 0) : 0;
  const move = (i: number, by: number) => { const c = d.list.map((l) => l.code); const [x] = c.splice(i, 1); c.splice(i + by, 0, x!); void change('POST', 'languages/reorder', { codes: c }, 'Đã lưu thứ tự.'); };
  return <Page title="Ngôn ngữ" actions={<GuideButton id="languages" />}>
    <p class="muted">Tiếng Việt là bản gốc. Ngôn ngữ mới ở trạng thái <b>Đang chuẩn bị</b>: khách và Google chưa thấy cho đến khi bạn bật.</p>
    {job && <section class="panel job" aria-live="polite"><h2>{running ? 'Đang dịch' : job.failed.length || job.done < job.total ? 'Đã dừng dịch' : 'Đã dịch xong'}: {job.lang.name}</h2>
      <div class="meter" role="progressbar" aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={job.done}><i style={`width:${(job.done / job.total) * 100}%`} /></div>
      <p>{job.done}/{job.total} mục{job.now.length ? ` · đang dịch ${job.now.join(', ')}` : ''}</p>
      {job.failed.length > 0 && <><p class="err">{job.failed.length} mục lỗi:</p><ul class="plain">{job.failed.map((f) => <li>{f}</li>)}</ul></>}{job.notes.length > 0 && <ul class="plain">{job.notes.map((f) => <li>{f}</li>)}</ul>}
      {running ? <><p class="muted">Giữ trang này mở. Nếu lỡ đóng, mở lại và bấm Dịch: phần đã dịch không mất.</p><Button kind="ghost" disabled={job.state === 'stopping'} onClick={() => { stop.current = true; setJob({ ...job, state: 'stopping' }); }}>{job.state === 'stopping' ? 'Đang dừng…' : 'Dừng'}</Button></>
        : <div class="row"><Button kind="ghost" onClick={() => setJob(null)}>Đóng</Button>{(job.failed.length > 0 || job.done < job.total) && <Button onClick={() => prepare(job.lang, 'missing')}>Dịch tiếp phần còn thiếu</Button>}<a class="btn ghost" href={`/${job.lang.code}/?preview=1`} target="_blank" rel="noopener">Xem trước</a></div>}</section>}
    <ul class="cards">{d.list.map((l, i) => <li class="lang-row" key={l.code}><div class="grow"><b>{l.name}</b> <span class="muted">{l.native} · /{l.code}/</span>
      <div>{l.base ? <span class="badge published">Bản gốc</span> : <span class={`badge ${l.live ? 'published' : 'changed'}`}>{l.live ? 'Đang hiển thị' : 'Đang chuẩn bị'}</span>}{!l.base && <small class="muted">Dịch đủ {l.full}/{l.total} mục{l.uiMissing ? ' · thiếu chữ giao diện' : ''}</small>}</div>
      {!l.base && <div class="meter"><i style={`width:${(l.full / Math.max(1, l.total)) * 100}%`} /></div>}</div>
      <div class="tools">{!l.base && <><button type="button" disabled={running || !!busy} onClick={() => prepare(l, 'missing')}>✦ Dịch phần còn thiếu</button><button type="button" disabled={running || !!busy} onClick={() => prepare(l, 'all')}>Dịch lại tất cả</button>
        <button type="button" disabled={running || !!busy} onClick={async () => { if (l.live ? await ask(`Ẩn ${l.name}? Khách mở link cũ sẽ được chuyển về trang tiếng Việt. Bản dịch vẫn giữ.`, 'Ẩn') : await ask(`Bật ${l.name} trên website? Khách và Google sẽ thấy ngay. Bạn nên bấm Xem trước để đọc lại bản dịch.`, 'Bật')) await change('PUT', `languages/${l.code}`, { live: !l.live }, l.live ? 'Đã ẩn.' : 'Đã bật trên website.'); }}>{l.live ? 'Ẩn' : 'Bật hiển thị'}</button>
        <a class="btn ghost" href={`/${l.code}/?preview=1`} target="_blank" rel="noopener">Xem trước</a></>}
        <button type="button" onClick={() => setUi(l)}>Chữ giao diện</button>
        {!l.base && <><button type="button" aria-label={`Đưa ${l.name} lên`} disabled={i < 2 || running} onClick={() => move(i, -1)}>↑</button><button type="button" aria-label={`Đưa ${l.name} xuống`} disabled={i === d.list.length - 1 || running} onClick={() => move(i, 1)}>↓</button>
          <button type="button" class="red" disabled={running} onClick={async () => (await ask(`Bỏ ${l.name} khỏi website? Bản dịch vẫn được giữ, thêm lại sẽ dùng tiếp.`, 'Bỏ ngôn ngữ', true)) && change('DELETE', `languages/${l.code}`, undefined, 'Đã bỏ ngôn ngữ.')}>Bỏ</button></>}</div></li>)}</ul>
    <section class="panel"><h2>Thêm ngôn ngữ</h2><div class="row"><select aria-label="Chọn ngôn ngữ" value={pick} onChange={(e) => setPick(e.currentTarget.value)} style="max-width:320px"><option value="">Chọn ngôn ngữ…</option>{d.available.map((a) => <option value={a.code}>{a.name} ({a.native})</option>)}</select>
      <Button disabled={!pick || running} busy={busy === 'languages'} onClick={async () => { const code = pick, r = await change('POST', 'languages', { code }, 'Đã thêm ngôn ngữ, đang ở trạng thái chuẩn bị.'); if (r) { setPick(''); await prepare(r.list.find((l) => l.code === code)!, 'missing'); } }}>Thêm và dịch bằng AI</Button></div></section>
    {start && <Modal title={`Dịch sang ${start.lang.name} bằng AI`} onClose={() => setStart(null)}>
      <p>Sẽ dịch <b>{start.items.length + (start.ui ? 1 : 0)} mục</b>, khoảng {new Intl.NumberFormat('vi-VN').format(chars)} ký tự, bằng model đã chọn ở <a href="#/ai">Viết bài bằng AI</a>. Nhà cung cấp AI tính phí theo tài khoản của bạn.</p>
      {start.mode === 'all' && <p class="err">Bản dịch hiện có, gồm cả phần bạn đã sửa tay, sẽ bị thay. Bản cũ vẫn xem lại được trong Lịch sử của từng mục.</p>}
      <label class="check"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.currentTarget.checked)} /> Xuất bản luôn bản dịch của các mục đang công khai</label>
      <p class="muted">{start.lang.live ? 'Ngôn ngữ này đang hiển thị nên bản dịch sẽ lên website ngay khi xuất bản.' : 'Ngôn ngữ này chưa bật nên khách chưa thấy gì cho đến khi bạn bấm Bật hiển thị.'}</p>
      <div class="row end"><Button kind="ghost" onClick={() => setStart(null)}>Để sau</Button><Button onClick={run}>Bắt đầu dịch</Button></div></Modal>}
    {ui && <UiText lang={ui} onClose={() => { setUi(null); reload(); }} />}
  </Page>;
}
