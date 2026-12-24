// Hướng dẫn sử dụng: trang tổng hợp có tìm kiếm, hộp mở nhanh ở từng màn hình và ghi chú trong từng nhóm trường.
import { useEffect, useState } from 'preact/hooks';
import { GROUP_GUIDE, GUIDE, type GuidePart, type GuideSection } from './guide-data.ts';
import { Button, Empty, Modal, Page } from './ui.tsx';

const Rich = ({ text }: { text: string }) => <>{text.split('**').map((x, i) => (i % 2 ? <b>{x}</b> : x))}</>;
const Part = ({ p }: { p: GuidePart }) => <section class="guide-part"><h3>{p.title}</h3>{p.steps && <ol>{p.steps.map((s) => <li><Rich text={s} /></li>)}</ol>}{p.notes && <ul>{p.notes.map((s) => <li><Rich text={s} /></li>)}</ul>}</section>;
const Body = ({ s }: { s: GuideSection }) => <><p><Rich text={s.intro} /></p>{s.parts.map((p) => <Part p={p} />)}</>;

export function GuideButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false); const s = GUIDE.find((x) => x.id === id);
  if (!s) return null;
  return <><Button kind="ghost" onClick={() => setOpen(true)}>? Hướng dẫn</Button>
    {open && <Modal title={`Hướng dẫn: ${s.title}`} onClose={() => setOpen(false)} wide><div class="guide"><Body s={s} /><p><a href="#/guide" onClick={() => setOpen(false)}>Xem tất cả hướng dẫn</a></p></div></Modal>}</>;
}
export function GroupGuide({ id }: { id: string }) {
  const l = GROUP_GUIDE[id];
  return l ? <details class="tip"><summary>Hướng dẫn phần này</summary><ul>{l.map((x) => <li><Rich text={x} /></li>)}</ul></details> : null;
}

/** Bỏ dấu để gõ "san pham" cũng tìm ra "sản phẩm". */
const plain = (s: string) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f*]/g, '');
export function GuidePage({ admin }: { admin: boolean }) {
  const [q, setQ] = useState('');
  useEffect(() => { document.querySelector<HTMLInputElement>('.guide-search')?.focus({ preventScroll: true }); }, []);
  const words = plain(q).split(/\s+/).filter(Boolean), hit = (s: string) => { const p = plain(s); return words.every((w) => p.includes(w)); };
  const text = (p: GuidePart) => [p.title, ...(p.steps ?? []), ...(p.notes ?? [])].join(' ');
  const list = GUIDE.filter((s) => admin || !s.admin).flatMap((s) => {
    if (!words.length || hit(`${s.title} ${s.intro}`)) return [s];
    const parts = s.parts.filter((p) => hit(`${s.title} ${text(p)}`));
    return parts.length ? [{ ...s, parts }] : [];
  });
  return <Page title="Hướng dẫn sử dụng"><p class="muted">Bấm vào từng mục để mở. Ở mỗi màn hình cũng có nút <b>? Hướng dẫn</b> cho riêng màn hình đó.</p>
    <div class="filters"><input class="guide-search" type="search" aria-label="Tìm trong hướng dẫn" placeholder="Tìm, ví dụ: đổi số điện thoại, hẹn giờ, xóa ảnh" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></div>
    {!list.length && <Empty>Không tìm thấy hướng dẫn phù hợp. Thử từ ngắn hơn.</Empty>}
    {list.map((s, i) => <details class="group guide" key={`${s.id}${!!words.length}`} open={!!words.length || !i}><summary>{s.title}</summary><div class="group-body"><Body s={s} />{s.id !== 'start' && <a class="btn ghost" href={s.href}>Mở {s.title}</a>}</div></details>)}
  </Page>;
}
