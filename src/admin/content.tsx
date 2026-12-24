import { useEffect, useMemo, useState } from 'preact/hooks';
import { KINDS, withDefaults, type Kind } from '../core/schema.ts';
import type { EntryData } from '../core/types.ts';
import { api, ApiError, imgUrl, LANGS, when, type Me } from './api.ts';
import { ask, attempt, Button, Empty, Modal, Page, toast, useLoad } from './ui.tsx';
import { FieldView } from './fields.tsx';
import { AiWriteButton } from './ai.tsx';
import { GroupGuide, GuideButton } from './guide.tsx';

export interface Summary { id: string; kind: string; title: string; image: string; status: 'draft' | 'changed' | 'published'; hidden: boolean; version: number; scheduledAt: string | null; publishedAt: string | null; updatedAt: string; updatedBy: string | null; translations: Record<string, 'full' | 'partial' | 'missing'>; featured: boolean; deletedAt: string | null }
interface Entry extends Summary { data: EntryData; slugs: { lang: string; slug: string }[] }
const LABEL = { draft: 'Bản nháp', changed: 'Có thay đổi chưa xuất bản', published: 'Đã xuất bản' };

export const Badge = ({ e }: { e: Summary }) => <span class="badges"><span class={`badge ${e.status}`}>{LABEL[e.status]}</span>{e.hidden && <span class="badge hidden-b">Đang ẩn</span>}{e.scheduledAt && <span class="badge sched">Hẹn {when(e.scheduledAt)}</span>}</span>;
const Trans = ({ t }: { t: Summary['translations'] }) => <span class="trans">{LANGS.map(([l, n]) => <span class={t[l] ?? 'missing'} title={`${n}: ${{ full: 'đủ', partial: 'thiếu một phần', missing: 'chưa dịch' }[t[l] ?? 'missing']}`}>{l.toUpperCase()}</span>)}</span>;

export function ListPage({ kind, me }: { kind: string; me: Me }) {
  const k = KINDS.find((x) => x.kind === kind)!; const canEdit = me.role !== 'viewer';
  const [trash, setTrash] = useState(false); const [q, setQ] = useState(''); const [filter, setFilter] = useState('');
  const [rows, reload, err] = useLoad<Summary[]>(() => api('GET', `content?kind=${kind}${trash ? '&trash=1' : ''}`), [kind, trash]);
  const [drag, setDrag] = useState<string | null>(null); const [order, setOrder] = useState<Summary[]>([]);
  useEffect(() => { if (rows) setOrder(rows); }, [rows]);
  const act = async (path: string, ok: string, method = 'POST', body?: unknown) => { if (await attempt(() => api(method, path, body), ok)) reload(); };
  const saveOrder = async (l: Summary[]) => { setOrder(l); if (await attempt(() => api('POST', 'content/reorder', { kind, ids: l.map((x) => x.id) }), 'Đã lưu thứ tự.')) reload(); };
  const shift = (i: number, d: number) => { const l = [...order]; const [x] = l.splice(i, 1); l.splice(i + d, 0, x!); void saveOrder(l); };
  const list = order.filter((r) => r.title.toLowerCase().includes(q.toLowerCase()) && (!filter || (filter === 'missing' ? Object.values(r.translations).some((t) => t !== 'full') : filter === 'hidden' ? r.hidden : r.status === filter)));
  const sortable = canEdit && !trash && !q && !filter && kind !== 'post';
  return <Page title={k.plural} actions={<><GuideButton id={kind} /><Button kind="ghost" onClick={() => setTrash(!trash)}>{trash ? 'Về danh sách' : 'Thùng rác'}</Button>{canEdit && kind === 'post' && !trash && <AiWriteButton me={me} />}{canEdit && <a class="btn" href={`#/new/${kind}`}>Thêm {k.label.toLowerCase()}</a>}</>}>
    <div class="filters"><input type="search" placeholder="Tìm theo tên" aria-label="Tìm" value={q} onInput={(e) => setQ(e.currentTarget.value)} /><select aria-label="Lọc trạng thái" value={filter} onChange={(e) => setFilter(e.currentTarget.value)}><option value="">Tất cả trạng thái</option><option value="published">Đã xuất bản</option><option value="changed">Có thay đổi</option><option value="draft">Bản nháp</option><option value="hidden">Đang ẩn</option><option value="missing">Thiếu bản dịch</option></select></div>
    {err && <Empty>{err}</Empty>}{rows && !list.length && <Empty>{trash ? 'Thùng rác trống.' : `Chưa có ${k.label.toLowerCase()} nào.`}</Empty>}
    <ul class="cards">{list.map((r, i) => <li key={r.id} draggable={sortable} class={drag === r.id ? 'dragging' : ''} onDragStart={() => setDrag(r.id)} onDragEnd={() => setDrag(null)} onDragOver={(e) => sortable && e.preventDefault()}
      onDrop={() => { if (!drag || drag === r.id) return; const l = order.filter((x) => x.id !== drag); l.splice(order.findIndex((x) => x.id === r.id), 0, order.find((x) => x.id === drag)!); void saveOrder(l); }}>
      {k.imageField && (r.image ? <img src={imgUrl(r.image)} alt="" loading="lazy" /> : <div class="no-image small" />)}
      <div class="grow"><a class="title" href={trash ? undefined : `#/edit/${r.id}`}>{r.title}</a><div><Badge e={r} />{r.featured && <span class="badge star">Nổi bật</span>} <Trans t={r.translations} /></div><small class="muted">Sửa {when(r.updatedAt)}{r.updatedBy ? ` bởi ${r.updatedBy}` : ''}</small></div>
      {canEdit && <div class="tools">{trash ? <><button type="button" onClick={() => act(`content/${r.id}/untrash`, 'Đã khôi phục về bản nháp.')}>Khôi phục</button>{me.role === 'admin' && <button type="button" class="red" onClick={async () => (await ask(`Xóa vĩnh viễn "${r.title}"? Không thể lấy lại.`, 'Xóa vĩnh viễn', true)) && act(`content/${r.id}`, 'Đã xóa vĩnh viễn.', 'DELETE')}>Xóa vĩnh viễn</button>}</>
        : <>{sortable && <><button type="button" aria-label={`Đưa ${r.title} lên`} disabled={!i} onClick={() => shift(i, -1)}>↑</button><button type="button" aria-label={`Đưa ${r.title} xuống`} disabled={i === list.length - 1} onClick={() => shift(i, 1)}>↓</button></>}
          <button type="button" onClick={() => act(`content/${r.id}/hidden`, r.hidden ? 'Đã hiện trên website.' : 'Đã ẩn khỏi website.', 'POST', { hidden: !r.hidden })}>{r.hidden ? 'Hiện' : 'Ẩn'}</button><button type="button" onClick={() => act(`content/${r.id}/duplicate`, 'Đã tạo bản sao.')}>Nhân bản</button>
          <button type="button" class="red" onClick={async () => (await ask(`Đưa "${r.title}" vào thùng rác? Nội dung sẽ biến mất khỏi website.`, 'Xóa', true)) && act(`content/${r.id}/trash`, 'Đã đưa vào thùng rác.')}>Xóa</button></>}</div>}
    </li>)}</ul></Page>;
}

function History({ entry, onRestore, onClose }: { entry: Entry; onRestore: (id: string) => void; onClose: () => void }) {
  const [list] = useLoad<any[]>(() => api('GET', `content/${entry.id}/revisions`), []);
  const A: Record<string, string> = { seed: 'Nội dung gốc', create: 'Tạo mới', save: 'Lưu nháp', publish: 'Xuất bản' };
  return <Modal title="Lịch sử phiên bản" onClose={onClose}>{!list ? <p>Đang tải…</p> : <ul class="history">{list.map((r) => <li><div><b>{A[r.action] ?? r.action}</b> · {when(r.created_at)}<br /><small class="muted">{r.user_name ?? 'Hệ thống'}</small></div><Button kind="ghost" onClick={() => onRestore(r.id)}>Khôi phục</Button></li>)}</ul>}
    <p class="muted">Khôi phục sẽ đưa nội dung cũ về bản nháp. Website chỉ đổi khi bạn bấm Xuất bản.</p></Modal>;
}

const localInput = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function EditPage({ id, kind, me }: { id?: string; kind?: string; me: Me }) {
  const [entry, setEntry] = useState<Entry | null>(null); const [data, setData] = useState<EntryData>({ shared: {}, i18n: { vi: {} } });
  const [lang, setLang] = useState('vi'); const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(''); const [errs, setErrs] = useState<{ field: string; lang?: string; message: string }[]>([]);
  const [history, setHistory] = useState(false); const [sched, setSched] = useState(''); const [refs, setRefs] = useState<Record<string, { id: string; title: string }[]>>({}); const [err, setErr] = useState('');
  const k: Kind | undefined = KINDS.find((x) => x.kind === (entry?.kind ?? kind));
  const canEdit = me.role !== 'viewer' && (!k?.adminOnly || me.role === 'admin');
  const accept = (e: Entry) => { setEntry(e); setData(withDefaults(KINDS.find((x) => x.kind === e.kind), e.data)); setDirty(false); setErrs([]); };
  useEffect(() => { setEntry(null); setErr(''); if (id) api<Entry>('GET', `content/${id}`).then(accept, (e) => setErr(e.message)); else setData({ shared: kind === 'product' ? { priceMode: 'contact', currency: 'VND' } : {}, i18n: { vi: {} } }); }, [id, kind]);
  const refKinds = useMemo(() => [...new Set(k?.groups.flatMap((g) => g.shared ?? []).flatMap((f) => (f.ref ? [f.ref] : [])) ?? [])], [k]);
  useEffect(() => { for (const r of refKinds) void attempt(async () => { const l = await api('GET', `content?kind=${r}`); setRefs((x) => ({ ...x, [r]: l })); }); }, [refKinds]);
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; addEventListener('beforeunload', h); (window as any).__dirty = dirty; return () => { removeEventListener('beforeunload', h); (window as any).__dirty = false; }; }, [dirty]);
  if (err) return <Page title="Không mở được nội dung"><Empty>{err}</Empty></Page>;
  if (!k || (id && !entry)) return <Page title="Đang tải…">{null}</Page>;
  const setShared = (n: string, v: any) => { setDirty(true); setData((d) => ({ ...d, shared: { ...d.shared, [n]: v } })); };
  const setI18n = (n: string, v: any) => { setDirty(true); setData((d) => ({ ...d, i18n: { ...d.i18n, [lang]: { ...d.i18n[lang], [n]: v } } })); };

  const guard = async (what: string, fn: () => Promise<Entry | undefined>, ok: string) => {
    setBusy(what);
    try { const e = await fn(); if (e) { accept(e); toast(ok); } return e; }
    catch (e) {
      const x = e as ApiError; toast(x.message, true);
      if (x.code === 'validation' && Array.isArray(x.details)) { setErrs(x.details as any); const f = (x.details as any[])[0]; if (f?.lang) setLang(f.lang); }
      return undefined;
    } finally { setBusy(''); }
  };
  const persist = async (): Promise<Entry | undefined> => {
    if (entry && !dirty) return entry;
    const e = entry ? await api<Entry>('PUT', `content/${entry.id}`, { data, version: entry.version }) : await api<Entry>('POST', 'content', { kind: k.kind, data });
    if (!entry) { (window as any).__dirty = false; history_(`#/edit/${e.id}`); }
    accept(e);
    return e;
  };
  const history_ = (h: string) => window.history.replaceState(null, '', h);
  const save = () => guard('save', persist, 'Đã lưu bản nháp.');
  const publish = (scheduleAt?: string) => guard('publish', async () => { const e = await persist(); return e && api<Entry>('POST', `content/${e.id}/publish`, { version: e.version, scheduleAt }); }, scheduleAt ? 'Đã hẹn giờ xuất bản.' : 'Đã xuất bản. Website đã cập nhật.');
  const preview = async () => {
    const w = window.open('about:blank', '_blank');
    const e = dirty || !entry ? await guard('save', persist, 'Đã lưu bản nháp để xem trước.') : entry;
    if (!e || !w) { w?.close(); return; }
    w.location.href = k.path ? `/${lang}/${k.path}/${e.id}/?preview=1` : `/${lang}/?preview=1`;
  };
  const translate = async (mode: 'missing' | 'all') => {
    if (dirty) return toast('Hãy lưu bản nháp trước khi dịch.', true);
    if (mode === 'all' && !(await ask('Dịch lại cả mục sẽ thay bản dịch hiện có ở ngôn ngữ này, gồm cả phần bạn đã sửa tay. Tiếp tục?', 'Dịch lại', true))) return;
    await guard('ai', async () => { const r = await api<{ translated: number }>('POST', 'ai/translate', { id: entry!.id, lang, mode, publish: false }); if (!r.translated) { toast('Mục này đã dịch đủ.'); return undefined; } return api<Entry>('GET', `content/${entry!.id}`); }, 'Đã dịch vào bản nháp. Hãy đọc lại rồi bấm Xuất bản.');
  };
  const errOf = (f: string, l?: string) => errs.find((x) => x.field === f && (x.lang ?? undefined) === l)?.message;
  const title = entry ? (k.singleton ? k.label : entry.title) : `Thêm ${k.label.toLowerCase()}`;
  const groupBad = (g: (typeof k.groups)[number]) => errs.some((x) => [...(g.shared ?? []), ...(g.i18n ?? [])].some((f) => f.name === x.field));

  return <Page title={title} actions={<><GuideButton id={k.kind} />
    {!k.singleton && <a class="btn ghost" href={`#/list/${k.kind}`}>← Danh sách</a>}
    {entry && <Button kind="ghost" onClick={() => setHistory(true)}>Lịch sử</Button>}</>}>
    {entry && <p><Badge e={entry} /> {dirty && <span class="badge changed">Chưa lưu</span>}</p>}
    <div class="langtabs" role="tablist" aria-label="Ngôn ngữ">{LANGS.map(([l, n]) => <button type="button" role="tab" aria-selected={l === lang} class={l === lang ? 'on' : ''} onClick={() => setLang(l)}>{n}{entry && <i class={entry.translations[l]} aria-hidden="true" />}</button>)}</div>
    {lang !== 'vi' && <div class="row"><p class="muted grow">Ô nào để trống thì website hiện nội dung tiếng Việt (chữ mờ trong ô).</p>{canEdit && entry && <><Button kind="ghost" busy={busy === 'ai'} disabled={!!busy} onClick={() => translate('missing')}>✦ Dịch ô còn trống</Button><Button kind="ghost" disabled={!!busy} onClick={() => translate('all')}>Dịch lại cả mục</Button></>}</div>}
    {k.groups.map((g, gi) => <details class={groupBad(g) ? 'group bad' : 'group'} open={gi === 0 || k.groups.length < 4 && g.id !== 'seo' || groupBad(g)}><summary>{g.label}</summary><div class="group-body">{g.help && <p class="muted">{g.help}</p>}<GroupGuide id={`${k.kind}/${g.id}`} />
      {g.i18n?.length ? <div key={lang}>{g.i18n.map((f) => <FieldView key={f.name} field={f} value={data.i18n[lang]?.[f.name]} hint={lang === 'vi' ? undefined : data.i18n.vi?.[f.name]} onChange={(v) => setI18n(f.name, v)} disabled={!canEdit} folder={k.mediaFolder} refs={refs} error={errOf(f.name, lang)} lang={lang} />)}</div> : null}
      {g.shared?.length ? <div class="shared">{g.i18n?.length ? <p class="tag">Dùng chung cho mọi ngôn ngữ</p> : null}{g.shared.map((f) => <FieldView key={f.name} field={f} value={data.shared[f.name]} onChange={(v) => setShared(f.name, v)} disabled={!canEdit} folder={g.id === 'warehouse' ? 'warehouse' : k.mediaFolder} refs={refs} error={errOf(f.name)} />)}</div> : null}
    </div></details>)}
    {canEdit && <div class="actionbar"><Button kind="ghost" busy={busy === 'save'} disabled={!!busy || (!dirty && !!entry)} onClick={save}>Lưu bản nháp</Button><Button kind="ghost" disabled={!!busy || k.kind.endsWith('_category')} onClick={preview}>Xem trước</Button>
      <Button busy={busy === 'publish'} disabled={!!busy || (entry?.status === 'published' && !dirty)} onClick={() => publish()}>Xuất bản</Button>
      {!k.singleton && !k.kind.endsWith('_category') && <details class="more"><summary class="btn ghost">Thêm</summary><div class="menu">
        <label class="field"><span>Hẹn giờ xuất bản</span><input type="datetime-local" min={localInput(new Date())} value={sched} onInput={(e) => setSched(e.currentTarget.value)} /></label><Button kind="ghost" disabled={!sched || !!busy} onClick={() => publish(new Date(sched).toISOString())}>Hẹn giờ</Button>
        {entry?.scheduledAt && <Button kind="ghost" onClick={() => guard('x', () => api('POST', `content/${entry.id}/unschedule`), 'Đã hủy hẹn giờ.')}>Hủy hẹn giờ</Button>}
        {entry && entry.status !== 'draft' && <Button kind="danger" onClick={async () => (await ask('Gỡ nội dung này khỏi website? Bản nháp vẫn được giữ.', 'Gỡ xuất bản', true)) && guard('x', () => api('POST', `content/${entry.id}/unpublish`), 'Đã gỡ khỏi website.')}>Gỡ xuất bản</Button>}</div></details>}</div>}
    {history && entry && <History entry={entry} onClose={() => setHistory(false)} onRestore={async (rid) => { if (dirty && !(await ask('Các thay đổi chưa lưu sẽ mất. Tiếp tục?', 'Tiếp tục', true))) return; setHistory(false); await guard('x', () => api('POST', `content/${entry.id}/revisions/${rid}/restore`, { version: entry.version }), 'Đã khôi phục về bản nháp.'); }} />}
  </Page>;
}
