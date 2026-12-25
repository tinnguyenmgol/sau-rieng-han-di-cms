// Thống kê: số do website tự đếm, không cookie.
import { useState } from 'preact/hooks';
import type { Stats } from '../services/stats.ts';
import { api, LANGS, type Me } from './api.ts';
import { GuideButton } from './guide.tsx';
import { attempt, Button, Empty, Page, useLoad } from './ui.tsx';

const num = (n: number) => n.toLocaleString('vi-VN');
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const lang = (l: string) => LANGS.find((x) => x[0] === l)?.[1] ?? l;
const regions = new Intl.DisplayNames(['vi'], { type: 'region' });
const country = (k: string) => (k === '??' ? 'Không rõ' : k === 'T1' ? 'Mạng ẩn danh Tor' : (() => { try { return regions.of(k) ?? k; } catch { return k; } })());
const SOURCE: Record<string, string> = { direct: 'Gõ địa chỉ hoặc không rõ', google: 'Google', bing: 'Bing', coccoc: 'Cốc Cốc', baidu: 'Baidu', yahoo: 'Yahoo', duckduckgo: 'DuckDuckGo', facebook: 'Facebook', zalo: 'Zalo', youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', wechat: 'WeChat', whatsapp: 'WhatsApp', chatgpt: 'ChatGPT', line: 'LINE', other: 'Nguồn khác' };
const CONTACT: Record<string, string> = { call: 'Gọi điện', zalo: 'Zalo', whatsapp: 'WhatsApp', wechat: 'WeChat (mở mã QR)', email: 'Email', map: 'Chỉ đường' };
const SECTION: Record<string, string> = { '': 'Trang chủ', products: 'Trang Sản phẩm', services: 'Trang Dịch vụ', news: 'Trang Tin tức', privacy: 'Chính sách bảo vệ thông tin', complaints: 'Khiếu nại' };

function nice(max: number) { if (max <= 4) return 4; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 4, 5, 8, 10].map((x) => x * p).find((x) => x >= max)!; }
function Chart({ series }: { series: Stats['series'] }) {
  const [at, setAt] = useState<number | null>(null);
  const small = matchMedia('(max-width:600px)').matches, W = small ? 360 : 860, H = 240, L = 44, B = 26, T = 10, n = series.length, top = nice(Math.max(...series.map((s) => s.views))), step = (W - L) / n, bw = Math.min(28, Math.max(1.5, step - (step > 5 ? 2 : 1))), y = (v: number) => T + (H - T - B) * (1 - v / top);
  const every = Math.ceil(n / (small ? 4 : 7)), s = at === null ? null : series[at]!;
  const bar = (x: number, v: number) => { const r = Math.min(4, bw / 2, H - B - y(v)); return `M${x},${H - B}V${y(v) + r}Q${x},${y(v)} ${x + r},${y(v)}H${x + bw - r}Q${x + bw},${y(v)} ${x + bw},${y(v) + r}V${H - B}Z`; };
  return <div class="chart" onPointerLeave={() => setAt(null)}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Lượt xem mỗi ngày, ${n} ngày gần nhất`}>
      {[0, .5, 1].map((f) => <g><line x1={L} x2={W} y1={y(top * f)} y2={y(top * f)} class="grid" /><text x={L - 8} y={y(top * f) + 4} text-anchor="end">{num(top * f)}</text></g>)}
      {series.map((d, i) => { const x = L + i * step + (step - bw) / 2; return <g onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
        <rect x={L + i * step} y={0} width={step} height={H} fill="transparent" />{d.views > 0 && <path d={bar(x, d.views)} class={at === i ? 'bar on' : 'bar'} />}{(n - 1 - i) % every === 0 && <text x={i === n - 1 && step < 34 ? W : x + bw / 2} y={H - 6} text-anchor={i === n - 1 && step < 34 ? 'end' : 'middle'}>{dm(d.day)}</text>}</g>; })}
    </svg>
    {s && <div class="tooltip" style={{ left: `clamp(80px, ${((L + (at! + .5) * step) / W) * 100}%, calc(100% - 80px))` }}><b>{dm(s.day)}</b><br />{num(s.views)} lượt xem<br />{num(s.contacts)} lượt bấm liên hệ</div>}
    <details><summary>Xem dạng bảng</summary><div class="scroll"><table><thead><tr><th>Ngày</th><th>Lượt xem</th><th>Bấm liên hệ</th></tr></thead><tbody>{[...series].reverse().map((d) => <tr><td>{dm(d.day)}</td><td>{num(d.views)}</td><td>{num(d.contacts)}</td></tr>)}</tbody></table></div></details>
  </div>;
}
function Rank({ title, rows, name, none }: { title: string; rows: { key: string; n: number; label?: string }[]; name: (r: { key: string; label?: string }) => any; none: string }) {
  const max = rows[0]?.n ?? 1;
  return <section class="panel"><h2>{title}</h2>{rows.length ? <ul class="rank">{rows.map((r) => <li><span>{name(r)}</span><b>{num(r.n)}</b><i style={{ width: `${Math.max(1, (r.n / max) * 100)}%` }} /></li>)}</ul> : <Empty>{none}</Empty>}</section>;
}
const pageName = (r: { key: string; label?: string }) => { const [, l = '', s = ''] = r.key.split('/'); return <><a href={r.key} target="_blank" rel="noopener">{r.label ?? SECTION[s] ?? r.key}</a> <small class="muted">{lang(l)}</small></>; };

export function StatsPage({ me }: { me: Me }) {
  const [days, setDays] = useState(28); const [d, reload, err] = useLoad<Stats>(() => api('GET', `stats?days=${days}`), [days]);
  const Tile = ({ label, help, v }: { label: string; help: string; v: { now: number; before: number | null } }) => { const p = v.before ? Math.round((v.now / v.before - 1) * 100) : null; return <div class="tile"><span>{label}</span><strong>{num(v.now)}</strong><small>{p === null ? help : `${p > 0 ? 'Tăng' : p < 0 ? 'Giảm' : 'Bằng'}${p ? ` ${num(Math.abs(p))}%` : ''} so với ${days} ngày trước đó`}</small></div>; };
  return <Page title="Thống kê" actions={<><GuideButton id="stats" /><select class="auto" aria-label="Khoảng thời gian" value={days} onChange={(e) => setDays(Number(e.currentTarget.value))}><option value={7}>7 ngày gần nhất</option><option value={28}>28 ngày gần nhất</option><option value={90}>90 ngày gần nhất</option></select></>}>
    {err && <Empty>{err}</Empty>}
    {d && !d.ready && <section class="panel"><h2>Cần bật bộ đếm</h2><p>Bộ đếm cần thêm một bảng trong cơ sở dữ liệu. Việc này không ảnh hưởng nội dung đang có.</p>{me.role === 'admin' ? <Button onClick={async () => { if (await attempt(() => api('POST', 'system/migrate'), 'Đã bật bộ đếm.')) reload(); }}>Bật bộ đếm</Button> : <p>Nhờ Admin mở trang này và bấm Bật bộ đếm.</p>}</section>}
    {d?.ready && !d.since && <Empty>Bộ đếm đã bật, chưa có lượt xem nào. Lượt xem của người đang đăng nhập Quản trị không được đếm.</Empty>}
    {d?.ready && d.since && <>
      <p class="muted">Đếm từ ngày {dm(d.since)}/{d.since.slice(0, 4)}, theo giờ Việt Nam. Đây là số lượt, không phải số người.</p>
      <div class="tiles"><Tile label="Lượt xem trang" help="Mỗi trang mở ra tính một lượt" v={d.totals.views} /><Tile label="Lượt vào website" help="Từ nơi khác vào website" v={d.totals.entries} /><Tile label="Lượt bấm liên hệ" help="Gọi, Zalo, WhatsApp, WeChat, email, chỉ đường" v={d.totals.contacts} /></div>
      <section class="panel"><h2>Lượt xem mỗi ngày</h2><Chart series={d.series} /></section>
      <div class="cols"><Rank title="Khách bấm liên hệ qua" rows={d.lists.contact} name={(r) => CONTACT[r.key] ?? r.key} none="Chưa có ai bấm liên hệ." /><Rank title="Bấm liên hệ từ nước" rows={d.lists.contact_country} name={(r) => country(r.key)} none="Chưa có ai bấm liên hệ." />
        <Rank title="Trang được xem nhiều" rows={d.lists.page} name={pageName} none="Chưa có dữ liệu." /><Rank title="Khách vào từ đâu" rows={d.lists.source} name={(r) => SOURCE[r.key] ?? r.key} none="Chưa có dữ liệu." />
        <Rank title="Khách ở nước nào" rows={d.lists.country} name={(r) => country(r.key)} none="Chưa có dữ liệu." /><div><Rank title="Ngôn ngữ đang xem" rows={d.lists.lang} name={(r) => lang(r.key)} none="Chưa có dữ liệu." /><Rank title="Thiết bị" rows={d.lists.device} name={(r) => (r.key === 'mobile' ? 'Điện thoại, máy tính bảng' : 'Máy tính')} none="Chưa có dữ liệu." /></div></div>
    </>}
  </Page>;
}
