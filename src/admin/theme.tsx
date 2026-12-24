// Quản lý giao diện website: xem trước (chỉ người đăng nhập thấy) và áp dụng cho toàn website.
import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';
import { ask, attempt, Button, Page } from './ui.tsx';
import { GuideButton } from './guide.tsx';
import type { ThemeConfig, ThemeInfo } from '../core/theme.ts';

interface Data { current: ThemeConfig; themes: ThemeInfo[] }
const when = (s?: string) => (s ? new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '');

export function ThemePage() {
  const [d, setD] = useState<Data>(); const [busy, setBusy] = useState(''); const [accent, setAccent] = useState(''); const [motion, setMotion] = useState(true);
  const take = (x: Data) => { setD(x); setAccent(x.current.accent); setMotion(x.current.motion); };
  useEffect(() => { void attempt(() => api<Data>('GET', 'theme')).then((x) => x && take(x)); }, []);
  if (!d) return <Page title="Giao diện">{<p>Đang tải…</p>}</Page>;
  const cur = d.current, info = d.themes.find((t) => t.id === cur.id)!;
  const save = async (body: Partial<ThemeConfig>, ok: string) => {
    setBusy(String(body.id ?? 'opts'));
    const x = await attempt(() => api<Data>('PUT', 'theme', { id: cur.id, accent, motion, ...body }), ok);
    setBusy(''); if (x) take(x);
  };
  const apply = async (t: ThemeInfo) => {
    if (!(await ask(`Áp dụng giao diện "${t.name}" cho toàn bộ website? Khách truy cập sẽ thấy ngay. Nội dung, SEO và GTM giữ nguyên.`, 'Áp dụng'))) return;
    await save({ id: t.id, accent: '', motion }, `Đã áp dụng giao diện ${t.name}.`);
  };
  const shownAccent = accent || info.accent;
  return <Page title="Giao diện" actions={<GuideButton id="theme" />}>
    <p class="muted">Chọn cách trình bày website. Chữ, ảnh, sản phẩm, ngôn ngữ, SEO, GTM và bản đồ dùng chung cho mọi giao diện. Bấm "Xem trước" để thử trước khi áp dụng (chỉ người đăng nhập thấy).</p>
    <ul class="themes">{d.themes.map((t) => <li class={t.id === cur.id ? 'on' : ''}>
      <img src={`/themes/thumb-${t.id}.webp`} alt={`Ảnh minh họa giao diện ${t.name}`} loading="lazy" width="480" height="300" />
      <div class="theme-body"><h2>{t.name} {t.id === cur.id && <span class="badge published">Đang dùng</span>}</h2><p class="muted">{t.summary}</p>
        <div class="actions"><a class="btn ghost" href={`/vi/?preview=1&theme=${t.id}`} target="_blank" rel="noopener">Xem trước ↗</a>
          {t.id !== cur.id && <Button busy={busy === t.id} onClick={() => apply(t)}>Áp dụng</Button>}</div></div></li>)}</ul>
    {cur.id !== 'classic' && <section class="theme-opts"><h2>Tùy chỉnh giao diện đang dùng</h2>
      <label class="field"><span>Màu nhấn</span><span class="row"><input type="color" value={shownAccent} aria-label="Chọn màu nhấn" onInput={(e) => setAccent(e.currentTarget.value)} /><input value={accent} placeholder={`Mặc định ${info.accent}`} maxLength={7} aria-label="Mã màu" onInput={(e) => setAccent(e.currentTarget.value.trim())} />{accent && <Button kind="ghost" onClick={() => setAccent('')}>Dùng màu mặc định</Button>}</span></label>
      <label class="check"><input type="checkbox" checked={motion} onChange={(e) => setMotion(e.currentTarget.checked)} /> Bật hiệu ứng chuyển động (hiện dần khi cuộn, banner đổi ảnh, thẻ nổi khi rê chuột)</label>
      <p class="muted">Người dùng đã bật "giảm chuyển động" trên máy sẽ không thấy hiệu ứng. Dải số liệu sửa ở Cài đặt doanh nghiệp → Số liệu nổi bật.</p>
      <Button busy={busy === 'opts'} disabled={accent === cur.accent && motion === cur.motion} onClick={() => save({}, 'Đã lưu tùy chỉnh giao diện.')}>Lưu tùy chỉnh</Button></section>}
    {cur.updatedAt && <p class="muted">Đổi lần cuối: {when(cur.updatedAt)}{cur.updatedBy ? ` · ${cur.updatedBy}` : ''}</p>}
  </Page>;
}
