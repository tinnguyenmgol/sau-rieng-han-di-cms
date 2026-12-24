import { useEffect, useRef, useState } from 'preact/hooks';
import { api, bytes, imgUrl, LANGS, when } from './api.ts';
import { ask, attempt, Button, Empty, Modal, Page, toast } from './ui.tsx';
import { GuideButton } from './guide.tsx';
import { uploadImage, type MediaItem } from './image-tools.ts';

export const FOLDER_LABEL: Record<string, string> = { products: 'Sản phẩm', frozen: 'Cấp đông', processing: 'Gia công', warehouse: 'Kho hàng', orchard: 'Vườn', news: 'Tin tức', banners: 'Banner', other: 'Khác' };

export function Uploader({ folder, onDone }: { folder: string; onDone: (items: MediaItem[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false); const [status, setStatus] = useState('');
  const run = async (files: File[]) => {
    const done: MediaItem[] = [];
    for (const [i, f] of files.entries()) {
      setStatus(`Đang tối ưu và tải ${i + 1}/${files.length}: ${f.name}`);
      const r = await attempt(() => uploadImage(f, folder));
      if (r) done.push(r);
    }
    setStatus('');
    if (done.length) { toast(`Đã tải lên ${done.length} ảnh.`); onDone(done); }
  };
  return <div class={over ? 'drop over' : 'drop'} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
    onDrop={(e) => { e.preventDefault(); setOver(false); if (!status) void run([...(e.dataTransfer?.files ?? [])]); }}>
    {status ? <p role="status">{status}</p> : <><p>Kéo thả ảnh vào đây hoặc</p><Button onClick={() => input.current!.click()}>Chọn ảnh từ máy</Button><small>Ảnh tự thu về tối đa 1600 px và chuyển sang WebP.</small></>}
    <input ref={input} type="file" accept="image/*" multiple hidden data-testid="file-input" onChange={(e) => { const t = e.currentTarget; void run([...(t.files ?? [])]).then(() => { t.value = ''; }); }} />
  </div>;
}

function useMedia(trash: boolean) {
  const [items, setItems] = useState<MediaItem[]>([]); const [builtin, setBuiltin] = useState<string[]>([]);
  const [folder, setFolder] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(0); const [more, setMore] = useState(false); const [n, setN] = useState(0);
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => attempt(async () => {
      const r = await api('GET', `media?${new URLSearchParams({ folder, q, page: String(page), trash: trash ? '1' : '' })}`);
      if (!on) return;
      setItems((old) => (page ? [...old, ...r.items] : r.items)); setMore(r.more); setBuiltin(r.builtin);
    }), 200);
    return () => { on = false; clearTimeout(t); };
  }, [folder, q, page, trash, n]);
  const reset = () => { setPage(0); setN((x) => x + 1); };
  const filters = <div class="filters">
    <input type="search" placeholder="Tìm theo tên ảnh" aria-label="Tìm ảnh" value={q} onInput={(e) => { setPage(0); setQ(e.currentTarget.value); }} />
    <select aria-label="Lọc thư mục" value={folder} onChange={(e) => { setPage(0); setFolder(e.currentTarget.value); }}><option value="">Tất cả thư mục</option>{Object.entries(FOLDER_LABEL).map(([k, l]) => <option value={k}>{l}</option>)}</select></div>;
  return { items, builtin: !q && !folder && !trash ? builtin : [], more, next: () => setPage((p) => p + 1), reset, filters, folder };
}

export function MediaPicker({ folder, multiple, onPick, onClose }: { folder: string; multiple?: boolean; onPick: (keys: string[]) => void; onClose: () => void }) {
  const m = useMedia(false); const [sel, setSel] = useState<string[]>([]);
  const pick = (k: string) => (multiple ? setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k])) : onPick([k]));
  return <Modal title="Chọn ảnh" onClose={onClose} wide>
    <Uploader folder={folder} onDone={(l) => (multiple ? (setSel((s) => [...s, ...l.map((x) => x.key)]), m.reset()) : onPick([l[0]!.key]))} />
    {m.filters}
    <div class="grid-media">{[...m.items.map((i) => i.key), ...m.builtin].map((k) => <button type="button" key={k} class={sel.includes(k) ? 'thumb on' : 'thumb'} aria-pressed={sel.includes(k)} onClick={() => pick(k)}><img src={imgUrl(k)} alt="" loading="lazy" /><span>{k.split('/').pop()}</span></button>)}</div>
    {m.more && <Button kind="ghost" onClick={m.next}>Xem thêm ảnh</Button>}
    {multiple && <div class="row end sticky-foot"><Button disabled={!sel.length} onClick={() => onPick(sel)}>Thêm {sel.length} ảnh</Button></div>}
  </Modal>;
}

function Detail({ item, canEdit, isAdmin, onClose, onChange }: { item: MediaItem; canEdit: boolean; isAdmin: boolean; onClose: () => void; onChange: () => void }) {
  const [alt, setAlt] = useState(item.alt); const [usage, setUsage] = useState<{ id: string; title: string; kindLabel: string }[]>();
  useEffect(() => { void attempt(async () => setUsage(await api('GET', `media/usage?key=${encodeURIComponent(item.key)}`))); }, []);
  const url = new URL(item.url, location.origin).href;
  const act = async (path: string, ok: string, question?: string) => { if (question && !(await ask(question, 'Xóa', true))) return; if (await attempt(() => api('POST', `media/${path}`, { key: item.key }), ok)) { onChange(); onClose(); } };
  return <Modal title={item.key.split('/').pop()!} onClose={onClose} wide><div class="media-detail"><img src={item.url} alt={alt.vi ?? ''} />
    <div><p class="muted">{FOLDER_LABEL[item.folder] ?? item.folder} · {bytes(item.size)}{item.width ? ` · ${item.width}×${item.height}` : ''} · {when(item.createdAt)}</p>
      <div class="row"><input readOnly value={url} aria-label="URL ảnh" onFocus={(e) => e.currentTarget.select()} /><Button kind="ghost" onClick={() => attempt(() => navigator.clipboard.writeText(url), 'Đã sao chép URL.')}>Sao chép URL</Button></div>
      {LANGS.map(([l, n]) => <label class="field"><span>Mô tả ảnh (alt) · {n}</span><input value={alt[l] ?? ''} disabled={!canEdit} onInput={(e) => setAlt({ ...alt, [l]: e.currentTarget.value })} /></label>)}
      <h3>Đang dùng ở</h3>{!usage ? <p>Đang kiểm tra…</p> : usage.length ? <ul>{usage.map((u) => <li><a href={`#/edit/${u.id}`} onClick={onClose}>{u.kindLabel}: {u.title}</a></li>)}</ul> : <p class="muted">Chưa được dùng ở đâu.</p>}
      {canEdit && <div class="row">{item.deletedAt ? <><Button onClick={() => act('restore', 'Đã khôi phục ảnh.')}>Khôi phục</Button>{isAdmin && <Button kind="danger" onClick={() => act('purge', 'Đã xóa vĩnh viễn.', 'Xóa vĩnh viễn ảnh này? Không thể lấy lại.')}>Xóa vĩnh viễn</Button>}</>
        : <><Button onClick={async () => { if (await attempt(() => api('PUT', 'media/alt', { key: item.key, alt }), 'Đã lưu mô tả.')) onChange(); }}>Lưu mô tả</Button><Button kind="danger" disabled={!usage || usage.length > 0} onClick={() => act('trash', 'Đã đưa ảnh vào thùng rác.', 'Đưa ảnh này vào thùng rác?')}>Xóa ảnh</Button></>}</div>}
    </div></div></Modal>;
}

export function MediaPage({ canEdit, isAdmin }: { canEdit: boolean; isAdmin: boolean }) {
  const [trash, setTrash] = useState(false); const m = useMedia(trash); const [open, setOpen] = useState<MediaItem | null>(null); const [busy, setBusy] = useState(false);
  return <Page title="Hình ảnh" actions={<><GuideButton id="media" /><Button kind="ghost" onClick={() => setTrash(!trash)}>{trash ? 'Về thư viện' : 'Thùng rác'}</Button>
    {canEdit && <Button kind="ghost" busy={busy} onClick={async () => { setBusy(true); const r = await attempt(() => api('POST', 'media/sync')); setBusy(false); if (r) { toast(`Đã đối chiếu ${r.count} ảnh trong kho.`); m.reset(); } }}>Đồng bộ ảnh có sẵn</Button>}</>}>
    {canEdit && !trash && <Uploader folder={m.folder} onDone={m.reset} />}{m.filters}
    {!m.items.length && <Empty>{trash ? 'Thùng rác trống.' : 'Chưa có ảnh. Bấm "Đồng bộ ảnh có sẵn" để đưa ảnh cũ trong kho vào thư viện.'}</Empty>}
    <div class="grid-media">{m.items.map((i) => <button type="button" class="thumb" key={i.key} onClick={() => setOpen(i)}><img src={i.url} alt="" loading="lazy" /><span>{i.key.split('/').pop()}</span><small>{FOLDER_LABEL[i.folder] ?? i.folder} · {bytes(i.size)}</small></button>)}</div>
    {m.more && <Button kind="ghost" onClick={m.next}>Xem thêm ảnh</Button>}
    {open && <Detail item={open} canEdit={canEdit} isAdmin={isAdmin} onClose={() => setOpen(null)} onChange={m.reset} />}
  </Page>;
}
