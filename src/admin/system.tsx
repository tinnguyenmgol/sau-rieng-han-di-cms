import { useState } from 'preact/hooks';
import { KINDS } from '../core/schema.ts';
import { GuideButton } from './guide.tsx';
import { api, bytes, LANGS, when, type Me } from './api.ts';
import { ask, attempt, Button, Empty, Input, Modal, Page, toast, useLoad } from './ui.tsx';

const ACTION: Record<string, string> = {
  'content.create': 'tạo', 'content.save': 'lưu nháp', 'content.publish': 'xuất bản', 'content.schedule': 'hẹn giờ', 'content.unschedule': 'hủy hẹn giờ', 'content.publish_scheduled': 'tự động xuất bản', 'content.schedule_failed': 'hẹn giờ thất bại',
  'content.unpublish': 'gỡ xuất bản', 'content.hide': 'ẩn', 'content.show': 'hiện', 'content.reorder': 'đổi thứ tự', 'content.trash': 'đưa vào thùng rác', 'content.restore': 'khôi phục', 'content.purge': 'xóa vĩnh viễn',
  'media.upload': 'tải ảnh', 'media.alt': 'sửa mô tả ảnh', 'media.trash': 'xóa ảnh', 'media.restore': 'khôi phục ảnh', 'media.purge': 'xóa vĩnh viễn ảnh', 'media.sync': 'đồng bộ ảnh',
  'news.published': 'duyệt tin', 'news.rejected': 'từ chối tin', 'news.pending': 'đưa tin về chờ duyệt', 'news.source_save': 'lưu nguồn tin', 'news.source_delete': 'xóa nguồn tin',
  'auth.login': 'đăng nhập', 'auth.logout': 'đăng xuất', 'auth.login_failed': 'đăng nhập sai', 'auth.change_password': 'đổi mật khẩu', 'user.create': 'tạo tài khoản', 'user.update': 'sửa tài khoản', 'user.reset_password': 'đặt lại mật khẩu',
  'language.add': 'thêm ngôn ngữ', 'language.show': 'bật ngôn ngữ', 'language.hide': 'ẩn ngôn ngữ', 'language.remove': 'bỏ ngôn ngữ', 'language.reorder': 'đổi thứ tự ngôn ngữ', 'language.ui': 'sửa chữ giao diện', 'ai.translate': 'dịch bằng AI',
  'system.setup': 'khởi tạo hệ thống', 'theme.apply': 'đổi giao diện website', 'ai.settings': 'cài đặt viết bài AI', 'ai.generate': 'nhờ AI viết bài nháp', 'system.seed': 'nạp nội dung ban đầu', 'system.backup': 'tải bản sao lưu', 'system.restore': 'phục hồi dữ liệu',
};
const Activity = ({ rows }: { rows: any[] }) => <ul class="activity">{rows.map((a) => <li><b>{a.user_name ?? 'Hệ thống'}</b> {ACTION[a.action] ?? a.action} {a.target_type && KINDS.find((k) => k.kind === a.target_type)?.label.toLowerCase()} {a.detail || (a.target_type === 'media' ? a.target_id : '')}<small>{when(a.at)}</small></li>)}</ul>;

export function Dashboard({ me }: { me: Me }) {
  const [d, reload, err] = useLoad<any>(() => api('GET', 'dashboard'), []);
  if (!d) return <Page title="Tổng quan">{err ? <Empty>{err}</Empty> : null}</Page>;
  const c = (k: string) => d.counts.find((x: any) => x.kind === k) ?? { total: 0, live: 0, drafts: 0 };
  const sum = (f: string) => d.counts.reduce((n: number, x: any) => n + (x[f] ?? 0), 0);
  const canEdit = me.role !== 'viewer', s = d.system;
  const Tile = ({ label, value, sub, href }: any) => <a class="tile" href={href}><span>{label}</span><strong>{value}</strong><small>{sub}</small></a>;
  return <Page title="Tổng quan" actions={<><GuideButton id="dashboard" />{canEdit && <><a class="btn ghost" href="#/new/product">Thêm sản phẩm</a><a class="btn ghost" href="#/new/post">Viết bài</a><a class="btn ghost" href="#/media">Tải ảnh</a><a class="btn" href="#/edit/home">Sửa trang chủ</a></>}</>}>
    <div class="tiles"><Tile label="Sản phẩm" value={c('product').total} sub={`${c('product').live} đang hiển thị`} href="#/list/product" /><Tile label="Dịch vụ" value={c('service').total} sub={`${c('service').live} đang hiển thị`} href="#/list/service" />
      <Tile label="Bài viết" value={c('post').total} sub={`${c('post').live} đang hiển thị`} href="#/list/post" /><Tile label="Hình ảnh" value={d.media.n} sub={bytes(d.media.bytes)} href="#/media" />
      <Tile label="Chưa xuất bản" value={sum('drafts')} sub={`${sum('live')} nội dung đang công khai`} href="#/list/product" /><Tile label="Tin chờ duyệt" value={d.news.pending ?? 0} sub={`${d.news.published ?? 0} tin đã đăng`} href="#/news" /></div>
    <div class="cols"><section class="panel"><h2>Hoạt động gần đây</h2>{d.activity.length ? <Activity rows={d.activity} /> : <Empty>Chưa có hoạt động.</Empty>}</section>
      <div><section class="panel"><h2>Thiếu bản dịch ({d.missingTotal})</h2>{d.missing.length ? <ul class="plain">{d.missing.map((m: any) => <li><a href={`#/edit/${m.id}`}>{m.title}</a> <small>{m.langs.map((l: string) => LANGS.find((x) => x[0] === l)?.[1] ?? l).join(', ')}</small></li>)}</ul> : <Empty>Mọi nội dung đã đủ bản dịch.</Empty>}</section>
        <section class="panel"><h2>Trạng thái hệ thống</h2><dl class="sys"><dt>Cơ sở dữ liệu</dt><dd>{s.database}</dd><dt>Kho ảnh</dt><dd>{s.storageName} · {s.storage}</dd><dt>Hosting</dt><dd>{s.target === 'node' ? 'Node.js' : 'Cloudflare'}</dd><dt>Lấy tin tự động</dt><dd>{s.lastCron ? when(s.lastCron) : 'chưa chạy'}{s.sourcesFailing.length ? ` · lỗi: ${s.sourcesFailing.join(', ')}` : ''}</dd><dt>Phiên bản</dt><dd>{s.version}</dd></dl>
          {s.pendingMigrations.length > 0 && me.role === 'admin' && <Button onClick={async () => { if (await attempt(() => api('POST', 'system/migrate'), 'Đã cập nhật cơ sở dữ liệu.')) reload(); }}>Cập nhật cơ sở dữ liệu</Button>}</section></div></div>
  </Page>;
}

export function NewsPage({ me }: { me: Me }) {
  const [f, setF] = useState({ lang: 'vi', status: '', q: '' }); const [page, setPage] = useState(0); const [sel, setSel] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [src, setSrc] = useState<any | null>(null);
  const [d, reload] = useLoad<any>(() => api('GET', `news?${new URLSearchParams({ ...f, page: String(page) })}`), [f, page]); const [sources, reloadS] = useLoad<any[]>(() => api('GET', 'news/sources'), []);
  const canEdit = me.role !== 'viewer', admin = me.role === 'admin'; const S: Record<string, string> = { pending: 'Chờ duyệt', published: 'Đã đăng', rejected: 'Đã ẩn' };
  const set = (p: object) => { setPage(0); setSel([]); setF({ ...f, ...p }); };
  const mark = async (ids: string[], status: string) => { if (await attempt(() => api('POST', 'news/status', { ids, status }), 'Đã cập nhật.')) { setSel([]); reload(); } };
  const refresh = async () => { setBusy(true); const r = await attempt(() => api<any[]>('POST', 'news/refresh', {})); setBusy(false); if (r) { const bad = r.filter((x) => !x.ok); toast(bad.length ? `${r.length - bad.length}/${r.length} nguồn lấy được tin. Lỗi: ${bad[0].message}` : 'Đã lấy tin mới.', bad.length > 0); reload(); reloadS(); } };
  return <Page title="Tin thị trường tự động" actions={<><GuideButton id="news" />{canEdit && <Button busy={busy} onClick={refresh}>Lấy tin ngay</Button>}</>}>
    <p class="muted">Website chỉ đăng tiêu đề, tên báo và link về bài gốc.</p>
    <div class="filters"><select aria-label="Ngôn ngữ" value={f.lang} onChange={(e) => set({ lang: e.currentTarget.value })}>{LANGS.map(([l, n]) => <option value={l}>{n}</option>)}</select><select aria-label="Trạng thái" value={f.status} onChange={(e) => set({ status: e.currentTarget.value })}><option value="">Tất cả</option>{Object.entries(S).map(([k, l]) => <option value={k}>{l} ({d?.counts[k] ?? 0})</option>)}</select><input type="search" aria-label="Tìm tin" placeholder="Tìm tiêu đề hoặc báo" value={f.q} onInput={(e) => set({ q: e.currentTarget.value })} /></div>
    {canEdit && sel.length > 0 && <div class="row"><Button onClick={() => mark(sel, 'published')}>Đăng {sel.length} tin</Button><Button kind="ghost" onClick={() => mark(sel, 'rejected')}>Ẩn {sel.length} tin</Button></div>}
    {d && !d.items.length && <Empty>Không có tin.</Empty>}
    <ul class="cards">{d?.items.map((n: any) => <li key={n.id}>{canEdit && <input type="checkbox" aria-label={`Chọn ${n.title}`} checked={sel.includes(n.id)} onChange={() => setSel(sel.includes(n.id) ? sel.filter((x) => x !== n.id) : [...sel, n.id])} />}<div class="grow"><a class="title" href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a><div><span class={`badge ${n.status === 'published' ? 'published' : n.status === 'pending' ? 'changed' : 'draft'}`}>{S[n.status]}</span> <small class="muted">{n.source} · {when(n.date)}</small></div></div>
      {canEdit && <div class="tools">{n.status !== 'published' && <button type="button" onClick={() => mark([n.id], 'published')}>Đăng</button>}{n.status !== 'rejected' && <button type="button" onClick={() => mark([n.id], 'rejected')}>Ẩn</button>}</div>}</li>)}</ul>
    <div class="row">{page > 0 && <Button kind="ghost" onClick={() => setPage(page - 1)}>← Mới hơn</Button>}{d?.items.length === 50 && <Button kind="ghost" onClick={() => setPage(page + 1)}>Cũ hơn →</Button>}</div>
    <section class="panel"><div class="page-title"><h2>Nguồn tin</h2>{admin && <Button kind="ghost" onClick={() => setSrc({ name: '', lang: 'vi', category: 0, type: 'google', query: '', enabled: 1, auto_publish: 0 })}>Thêm nguồn</Button>}</div>
      <ul class="cards">{sources?.map((s) => <li><div class="grow"><b>{s.name}</b> <small class="muted">{s.lang} · {s.category ? 'Nông sản' : 'Sầu riêng'} · {s.query}</small><div><span class={`badge ${s.enabled ? 'published' : 'draft'}`}>{s.enabled ? 'Đang bật' : 'Tắt'}</span><span class="badge">{s.auto_publish ? 'Tự đăng' : 'Duyệt trước khi đăng'}</span> <small class={s.last_status?.startsWith('lỗi') ? 'err' : 'muted'}>{s.last_run_at ? `${when(s.last_run_at)} · ${s.last_status}` : 'Chưa chạy từ CMS'}</small></div></div>{admin && <div class="tools"><button type="button" onClick={() => setSrc(s)}>Sửa</button></div>}</li>)}</ul></section>
    {src && <Modal title={src.id ? 'Sửa nguồn tin' : 'Thêm nguồn tin'} onClose={() => setSrc(null)}><Input label="Tên nguồn" value={src.name} onInput={(e: any) => setSrc({ ...src, name: e.currentTarget.value })} />
      <label class="field"><span>Loại</span><select value={src.type} onChange={(e) => setSrc({ ...src, type: e.currentTarget.value })}><option value="google">Google News theo từ khóa</option><option value="rss">Địa chỉ RSS</option></select></label><Input label={src.type === 'rss' ? 'Địa chỉ RSS (https://…)' : 'Từ khóa tìm tin'} value={src.query} onInput={(e: any) => setSrc({ ...src, query: e.currentTarget.value })} />
      <label class="field"><span>Ngôn ngữ</span><select value={src.lang} onChange={(e) => setSrc({ ...src, lang: e.currentTarget.value })}>{LANGS.map(([l, n]) => <option value={l}>{n}</option>)}</select></label><label class="field"><span>Chuyên mục</span><select value={src.category} onChange={(e) => setSrc({ ...src, category: Number(e.currentTarget.value) })}><option value={0}>Sầu riêng</option><option value={1}>Nông sản</option></select></label>
      <label class="check"><input type="checkbox" checked={!!src.enabled} onChange={(e) => setSrc({ ...src, enabled: e.currentTarget.checked })} /> Bật nguồn này</label><label class="check"><input type="checkbox" checked={!!src.auto_publish} onChange={(e) => setSrc({ ...src, auto_publish: e.currentTarget.checked })} /> Tự đăng, không cần duyệt</label>
      <div class="row end">{src.id && <Button kind="danger" onClick={async () => { if ((await ask(`Xóa nguồn "${src.name}"? Tin đã lấy vẫn giữ.`, 'Xóa', true)) && (await attempt(() => api('DELETE', `news/sources/${src.id}`), 'Đã xóa nguồn.'))) { setSrc(null); reloadS(); } }}>Xóa nguồn</Button>}
        <Button onClick={async () => { const b = { ...src, enabled: !!src.enabled, autoPublish: !!src.auto_publish }; if (await attempt(() => api(src.id ? 'PUT' : 'POST', src.id ? `news/sources/${src.id}` : 'news/sources', b), 'Đã lưu nguồn tin.')) { setSrc(null); reloadS(); } }}>Lưu</Button></div></Modal>}
  </Page>;
}

const ROLE = { admin: 'Admin: toàn quyền', editor: 'Editor: sửa và xuất bản nội dung', viewer: 'Viewer: chỉ xem' };
export function UsersPage({ me }: { me: Me }) {
  const [list, reload] = useLoad<any[]>(() => api('GET', 'users'), []); const [add, setAdd] = useState<any | null>(null); const [reset, setReset] = useState<any | null>(null); const [pw, setPw] = useState('');
  const upd = async (u: any, b: object, ok: string) => { await attempt(() => api('PUT', `users/${u.id}`, b), ok); reload(); };
  return <Page title="Tài khoản nhân viên" actions={<><GuideButton id="users" /><Button onClick={() => setAdd({ role: 'editor' })}>Thêm nhân viên</Button></>}>
    <ul class="cards">{list?.map((u) => <li key={u.id}><div class="grow"><b>{u.name}</b> <small class="muted">{u.email}</small><div><span class={`badge ${u.status === 'active' ? 'published' : 'draft'}`}>{u.status === 'active' ? 'Hoạt động' : 'Đã khóa'}</span>{u.mustChangePassword && <span class="badge changed">Chờ đổi mật khẩu</span>} <small class="muted">Đăng nhập gần nhất: {when(u.lastLoginAt) || 'chưa có'}</small></div></div>
      {u.id === me.id ? <small class="muted">Tài khoản của bạn</small> : <div class="tools"><select aria-label={`Vai trò của ${u.name}`} value={u.role} onChange={(e) => upd(u, { role: e.currentTarget.value }, 'Đã đổi quyền.')}>{Object.entries(ROLE).map(([k, l]) => <option value={k}>{l}</option>)}</select>
        <button type="button" onClick={() => { setPw(''); setReset(u); }}>Đặt lại mật khẩu</button><button type="button" class={u.status === 'active' ? 'red' : ''} onClick={() => upd(u, { status: u.status === 'active' ? 'locked' : 'active' }, u.status === 'active' ? 'Đã khóa và đăng xuất tài khoản.' : 'Đã mở khóa.')}>{u.status === 'active' ? 'Khóa' : 'Mở khóa'}</button></div>}</li>)}</ul>
    {add && <Modal title="Thêm nhân viên" onClose={() => setAdd(null)}><form onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api('POST', 'users', add), 'Đã tạo tài khoản.')) { setAdd(null); reload(); } }}>
      <Input label="Họ tên" required value={add.name ?? ''} onInput={(e: any) => setAdd({ ...add, name: e.currentTarget.value })} /><Input label="Email" type="email" required value={add.email ?? ''} onInput={(e: any) => setAdd({ ...add, email: e.currentTarget.value })} />
      <Input label="Mật khẩu tạm" type="text" autocomplete="off" required minLength={12} help="Ít nhất 12 ký tự. Nhân viên phải đổi khi đăng nhập lần đầu." value={add.password ?? ''} onInput={(e: any) => setAdd({ ...add, password: e.currentTarget.value })} />
      <label class="field"><span>Vai trò</span><select value={add.role} onChange={(e) => setAdd({ ...add, role: e.currentTarget.value })}>{Object.entries(ROLE).map(([k, l]) => <option value={k}>{l}</option>)}</select></label><div class="row end"><Button type="submit">Tạo tài khoản</Button></div></form></Modal>}
    {reset && <Modal title={`Đặt lại mật khẩu: ${reset.name}`} onClose={() => setReset(null)}><form onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => api('POST', `users/${reset.id}/password`, { password: pw }), 'Đã đặt lại mật khẩu.')) { setReset(null); reload(); } }}><Input label="Mật khẩu tạm mới" type="text" autocomplete="off" required minLength={12} value={pw} onInput={(e: any) => setPw(e.currentTarget.value)} /><div class="row end"><Button type="submit">Đặt lại</Button></div></form></Modal>}
  </Page>;
}

export function AuditPage() {
  const [d] = useLoad<any[]>(() => api('GET', 'audit'), []); const [older, setOlder] = useState<any[]>([]);
  const rows = [...(d ?? []), ...older];
  return <Page title="Nhật ký hoạt động" actions={<GuideButton id="audit" />}><section class="panel"><Activity rows={rows} />{rows.length > 0 && rows.length % 100 === 0 && <Button kind="ghost" onClick={async () => { const r = await attempt(() => api<any[]>('GET', `audit?before=${encodeURIComponent(rows.at(-1).at)}`)); if (r) setOlder([...older, ...r]); }}>Xem cũ hơn</Button>}</section></Page>;
}

export function BackupPage() {
  const [users, setUsers] = useState(false); const [file, setFile] = useState<File | null>(null); const [busy, setBusy] = useState(false);
  const save = async (format: string, u = users) => attempt(async () => { const r = await fetch(`/api/admin/backup?format=${format}${u ? '&users=1' : ''}`, { cache: 'no-store' }); if (!r.ok) throw new Error((await r.json()).error); const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? `handi.${format}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; }, 'Đã tải bản sao lưu.');
  const restore = async () => {
    if (!file || !(await ask('Phục hồi sẽ thay toàn bộ nội dung hiện tại bằng nội dung trong file. Hệ thống tải về một bản sao lưu hiện tại trước khi thay. Tiếp tục?', 'Phục hồi', true))) return;
    setBusy(true);
    if (await save('json', false)) await attempt(async () => { let b; try { b = JSON.parse(await file.text()); } catch { throw new Error('File không phải JSON hợp lệ.'); } return api('POST', 'restore', b); }, 'Đã phục hồi dữ liệu.');
    setBusy(false);
  };
  return <Page title="Sao lưu và phục hồi" actions={<GuideButton id="backup" />}><div class="cols"><section class="panel"><h2>Tải bản sao lưu</h2><p>Gồm toàn bộ nội dung, bản nháp, lịch sử, danh sách ảnh và tin tức. File ảnh nằm trong kho ảnh, sao lưu riêng theo hướng dẫn trong docs/BACKUP.md.</p>
    <label class="check"><input type="checkbox" checked={users} onChange={(e) => setUsers(e.currentTarget.checked)} /> Kèm tài khoản nhân viên (có mật khẩu đã mã hóa, chỉ dùng khi chuyển hosting)</label><div class="row"><Button onClick={() => save('json')}>Tải JSON</Button><Button kind="ghost" onClick={() => save('sql')}>Tải SQL</Button></div></section>
    <section class="panel"><h2>Phục hồi</h2><p>Chọn file JSON đã tải từ trang này. Tài khoản đang có không bị xóa.</p><input type="file" accept="application/json,.json" aria-label="File sao lưu" onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)} /><div class="row"><Button kind="danger" busy={busy} disabled={!file} onClick={restore}>Phục hồi từ file</Button></div></section></div></Page>;
}

export function PasswordForm({ forced, onDone }: { forced?: boolean; onDone: () => void }) {
  const [v, set] = useState({ current: '', password: '', again: '' }); const [busy, setBusy] = useState(false);
  return <form class="narrow" onSubmit={async (e) => { e.preventDefault(); if (v.password !== v.again) return toast('Hai lần nhập mật khẩu mới không khớp.', true); setBusy(true); const r = await attempt(() => api('POST', 'password', { current: v.current, password: v.password }), 'Đã đổi mật khẩu.'); setBusy(false); if (r) { set({ current: '', password: '', again: '' }); onDone(); } }}>
    {forced && <p>Đây là lần đăng nhập đầu tiên. Hãy đặt mật khẩu của riêng bạn.</p>}<Input label={forced ? 'Mật khẩu tạm được cấp' : 'Mật khẩu hiện tại'} type="password" autocomplete="current-password" required value={v.current} onInput={(e: any) => set({ ...v, current: e.currentTarget.value })} />
    <Input label="Mật khẩu mới" help="Ít nhất 12 ký tự." type="password" autocomplete="new-password" minLength={12} required value={v.password} onInput={(e: any) => set({ ...v, password: e.currentTarget.value })} /><Input label="Nhập lại mật khẩu mới" type="password" autocomplete="new-password" required value={v.again} onInput={(e: any) => set({ ...v, again: e.currentTarget.value })} /><Button type="submit" busy={busy}>Đổi mật khẩu</Button></form>;
}
export function AccountPage({ me }: { me: Me }) {
  const [list, reload] = useLoad<any[]>(() => api('GET', 'sessions'), []);
  return <Page title="Tài khoản của tôi" actions={<GuideButton id="account" />}><div class="cols"><section class="panel"><h2>{me.name}</h2><p class="muted">{me.email} · {ROLE[me.role]}</p><h3>Đổi mật khẩu</h3><PasswordForm onDone={reload} /></section>
    <section class="panel"><h2>Thiết bị đang đăng nhập</h2><ul class="plain">{list?.map((s) => <li>{s.current && <b>Thiết bị này · </b>}{(s.userAgent ?? '').slice(0, 80)}<br /><small class="muted">{s.ip} · hoạt động {when(s.lastSeenAt)}</small></li>)}</ul><Button kind="ghost" onClick={async () => { await attempt(() => api('POST', 'sessions/revoke-others'), 'Đã đăng xuất các thiết bị khác.'); reload(); }}>Đăng xuất các thiết bị khác</Button></section></div></Page>;
}
