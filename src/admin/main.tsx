import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { api, session, setLangs, type Me, type State } from './api.ts';
import { ask, attempt, Button, Confirm, Input, toast, Toasts } from './ui.tsx';
import { EditPage, ListPage } from './content.tsx';
import { LanguagesPage } from './languages.tsx';
import { MediaPage } from './media.tsx';
import { GuidePage } from './guide.tsx';
import { StatsPage } from './stats.tsx';
import { ThemePage } from './theme.tsx';
import { AiSettingsPage } from './ai.tsx';
import { AccountPage, AuditPage, BackupPage, Dashboard, NewsPage, PasswordForm, UsersPage } from './system.tsx';

const Shell = ({ title, children }: any) => <div class="auth"><div class="auth-card"><img src="/assets/logo.webp" alt="Hân Di" /><h1>{title}</h1>{children}</div></div>;

function Login({ onIn }: { onIn: (r: any) => void }) {
  const [v, set] = useState({ email: '', password: '' }); const [busy, setBusy] = useState(false);
  return <Shell title="Đăng nhập quản trị"><form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await attempt(() => api('POST', 'login', v)); setBusy(false); if (r) onIn(r); }}>
    <Input label="Email" type="email" autocomplete="username" required value={v.email} onInput={(e: any) => set({ ...v, email: e.currentTarget.value })} /><Input label="Mật khẩu" type="password" autocomplete="current-password" required value={v.password} onInput={(e: any) => set({ ...v, password: e.currentTarget.value })} />
    <Button type="submit" busy={busy}>Đăng nhập</Button><p class="muted">Quên mật khẩu? Nhờ Admin đặt lại trong mục Nhân viên.</p></form></Shell>;
}
function Setup({ onIn }: { onIn: (r: any) => void }) {
  const [v, set] = useState({ token: '', name: '', email: '', password: '', again: '' }); const [busy, setBusy] = useState(false);
  const f = (k: keyof typeof v) => ({ value: v[k], required: true, onInput: (e: any) => set({ ...v, [k]: e.currentTarget.value }) });
  return <Shell title="Khởi tạo hệ thống"><p>Tạo tài khoản Admin đầu tiên. Bước này chỉ làm một lần, sau đó mã CMS_TOKEN không dùng để đăng nhập nữa.</p><form onSubmit={async (e) => { e.preventDefault(); if (v.password !== v.again) return toast('Hai lần nhập mật khẩu không khớp.', true); setBusy(true); const { again: _, ...b } = v; const r = await attempt(() => api('POST', 'setup', b)); setBusy(false); if (r) { onIn(r); toast('Đã khởi tạo. Nội dung website hiện tại đã có sẵn trong CMS.'); void attempt(() => api('POST', 'media/sync')); } }}>
    <Input label="Mã CMS_TOKEN" type="password" autocomplete="off" {...f('token')} /><Input label="Họ tên" autocomplete="name" {...f('name')} /><Input label="Email đăng nhập" type="email" autocomplete="username" {...f('email')} /><Input label="Mật khẩu" help="Ít nhất 12 ký tự." type="password" autocomplete="new-password" minLength={12} {...f('password')} /><Input label="Nhập lại mật khẩu" type="password" autocomplete="new-password" {...f('again')} />
    <Button type="submit" busy={busy}>Tạo tài khoản Admin</Button></form></Shell>;
}

type Item = [string, string, ('admin' | 'editor')?];
const NAV: [string, Item[]][] = [
  ['', [['#/', 'Tổng quan'], ['#/stats', 'Thống kê'], ['#/edit/home', 'Trang chủ'], ['#/guide', 'Hướng dẫn']]],
  ['Nội dung', [['#/list/product', 'Sản phẩm'], ['#/list/product_category', 'Danh mục sản phẩm'], ['#/list/service', 'Dịch vụ'], ['#/list/post', 'Bài viết'], ['#/list/post_category', 'Danh mục tin tức'], ['#/news', 'Tin thị trường'], ['#/media', 'Hình ảnh']]],
  ['Quản trị', [['#/edit/settings', 'Cài đặt doanh nghiệp', 'admin'], ['#/languages', 'Ngôn ngữ', 'admin'], ['#/theme', 'Giao diện', 'admin'], ['#/ai', 'Viết bài bằng AI', 'admin'], ['#/users', 'Nhân viên', 'admin'], ['#/audit', 'Nhật ký', 'admin'], ['#/backup', 'Sao lưu', 'admin']]],
];
let current = location.hash || '#/';

function App() {
  const [st, setSt] = useState<State>(); const [hash, setHash] = useState(current); const [menu, setMenu] = useState(false); const [err, setErr] = useState('');
  const load = () => api<State>('GET', 'state').then((s) => { session.csrf = s.csrf ?? ''; session.mediaBase = s.mediaBaseUrl ?? '/media'; setLangs(s.languages); setSt(s); }, (e) => setErr(e.message));
  useEffect(() => {
    void load();
    session.onExpired = () => setSt((s) => { if (s?.user) toast('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.', true); return s && { ...s, user: null }; });
    const h = async () => {
      const next = location.hash || '#/';
      if (next === current) return;
      if ((window as any).__dirty) { const prev = current; history.replaceState(null, '', prev); if (!(await ask('Bạn có thay đổi chưa lưu. Rời trang này?', 'Rời trang', true))) return; (window as any).__dirty = false; history.replaceState(null, '', next); }
      current = next; setHash(next); setMenu(false); scrollTo(0, 0);
    };
    addEventListener('hashchange', h);
    return () => removeEventListener('hashchange', h);
  }, []);
  if (err) return <Shell title="Không mở được trang quản trị"><p>{err}</p><Button onClick={() => location.reload()}>Thử lại</Button></Shell>;
  if (!st) return <p class="boot">Đang mở trang quản trị…</p>;
  if (!st.ready) return <Shell title="Chưa có cơ sở dữ liệu"><p>{st.preview ? 'Đây là bản xem trước của giao diện, không nối với dữ liệu thật.' : 'Máy chủ chưa gắn cơ sở dữ liệu cho CMS.'}</p></Shell>;
  const onIn = (r: { user: Me; csrf: string }) => { session.csrf = r.csrf; void load(); };
  if (st.needsSetup) return <Setup onIn={onIn} />;
  if (!st.user) return <Login onIn={onIn} />;
  const me = st.user;
  if (me.mustChangePassword) return <Shell title="Đổi mật khẩu"><PasswordForm forced onDone={load} /></Shell>;
  const [, page = '', arg = ''] = hash.split('/');
  const admin = me.role === 'admin', canEdit = me.role !== 'viewer';
  let body;
  if (page === 'list') body = <ListPage key={arg} kind={arg} me={me} />;
  else if (page === 'edit') body = <EditPage key={arg} id={arg} me={me} />;
  else if (page === 'new') body = <EditPage key={`new${arg}`} kind={arg} me={me} />;
  else if (page === 'media') body = <MediaPage canEdit={canEdit} isAdmin={admin} />;
  else if (page === 'news') body = <NewsPage me={me} />;
  else if (page === 'languages' && admin) body = <LanguagesPage onChange={load} />;
  else if (page === 'users' && admin) body = <UsersPage me={me} />;
  else if (page === 'theme' && admin) body = <ThemePage />;
  else if (page === 'ai' && admin) body = <AiSettingsPage />;
  else if (page === 'audit' && admin) body = <AuditPage />;
  else if (page === 'backup' && admin) body = <BackupPage />;
  else if (page === 'stats') body = <StatsPage me={me} />;
  else if (page === 'guide') body = <GuidePage admin={admin} />;
  else if (page === 'account') body = <AccountPage me={me} />;
  else body = <Dashboard me={me} />;
  return <div class={menu ? 'app menu-open' : 'app'}>
    <header class="top"><button type="button" class="icon burger" aria-label="Mở menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰</button><b>Hân Di CMS</b>{st.preview && <span class="badge changed">Bản thử nghiệm</span>}</header>
    <aside><div class="brand"><img src="/assets/logo.webp" alt="" />Hân Di CMS</div><nav aria-label="Quản trị">{NAV.map(([g, l]) => { const v = l.filter((i) => !i[2] || admin); return v.length ? <>{g && <h2>{g}</h2>}{v.map(([h, n]) => <a href={h} aria-current={hash === h ? 'page' : undefined} class={hash === h ? 'on' : ''}>{n}</a>)}</> : null; })}</nav>
      <div class="me"><a href="#/account">{me.name}</a><a href="/vi/" target="_blank" rel="noopener">Xem website</a><button type="button" onClick={async () => { if ((window as any).__dirty && !(await ask('Bạn có thay đổi chưa lưu. Đăng xuất?', 'Đăng xuất', true))) return; await attempt(() => api('POST', 'logout')); current = '#/'; history.replaceState(null, '', '#/'); setHash('#/'); void load(); }}>Đăng xuất</button></div></aside>
    {menu && <div class="shade" onClick={() => setMenu(false)} />}<main>{body}</main></div>;
}
document.getElementById('app')!.replaceChildren();
render(<><App /><Toasts /><Confirm /></>, document.getElementById('app')!);
