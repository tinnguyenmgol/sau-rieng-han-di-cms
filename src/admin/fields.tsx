import { useEffect, useRef, useState } from 'preact/hooks';
import type { Field } from '../core/schema.ts';
import { sanitizeHtml } from '../core/richtext.ts';
import { imgUrl, LANGS } from './api.ts';
import { MediaPicker } from './media.tsx';

interface Props { field: Field; value: any; onChange: (v: any) => void; disabled: boolean; folder: string; hint?: any; refs: Record<string, { id: string; title: string }[]>; error?: string; lang?: string }
const move = <T,>(l: T[], i: number, d: number) => { const a = [...l]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x!); return a; };

function RichText({ value, onChange, disabled, folder, label }: { value: string; onChange: (v: string) => void; disabled: boolean; folder: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null); const last = useRef<string | null>(null); const [pick, setPick] = useState(false); const range = useRef<Range | null>(null);
  // Đang gõ thì không ghi đè nội dung ô soạn thảo, nếu không con trỏ nhảy và chữ bị đảo.
  useEffect(() => { if (last.current !== value && ref.current && document.activeElement !== ref.current) { ref.current.innerHTML = sanitizeHtml(value ?? ''); last.current = value; } }, [value]);
  const emit = () => { const h = ref.current!.innerHTML.replace(/<div>/g, '<p>').replace(/<\/div>/g, '</p>'); last.current = h; onChange(h); };
  const cmd = (c: string, a?: string) => { ref.current!.focus(); document.execCommand(c, false, a); emit(); };
  const keep = () => { const s = getSelection(); range.current = s?.rangeCount && ref.current!.contains(s.anchorNode) ? s.getRangeAt(0) : null; };
  const back = () => { ref.current!.focus(); if (range.current) { const s = getSelection()!; s.removeAllRanges(); s.addRange(range.current); } };
  const link = () => { keep(); const u = prompt('Dán địa chỉ liên kết (https://…)'); back(); if (u && /^(https?:\/\/|\/|tel:|mailto:|#)/.test(u)) cmd('createLink', u); };
  const T = ({ on, title, children }: any) => <button type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={on}>{children}</button>;
  return <div class="rich">{!disabled && <div class="toolbar" role="toolbar" aria-label="Định dạng">
    <T title="Đoạn văn" on={() => cmd('formatBlock', 'P')}>¶</T><T title="Tiêu đề lớn" on={() => cmd('formatBlock', 'H2')}>H2</T><T title="Tiêu đề nhỏ" on={() => cmd('formatBlock', 'H3')}>H3</T>
    <T title="Đậm" on={() => cmd('bold')}><b>B</b></T><T title="Nghiêng" on={() => cmd('italic')}><i>I</i></T><T title="Danh sách chấm" on={() => cmd('insertUnorderedList')}>• Danh sách</T><T title="Danh sách số" on={() => cmd('insertOrderedList')}>1. Danh sách</T>
    <T title="Trích dẫn" on={() => cmd('formatBlock', 'BLOCKQUOTE')}>❝</T><T title="Chèn liên kết" on={link}>Liên kết</T><T title="Chèn ảnh" on={() => { keep(); setPick(true); }}>Ảnh</T><T title="Xóa định dạng" on={() => { cmd('removeFormat'); cmd('unlink'); }}>Xóa định dạng</T><T title="Hoàn tác" on={() => cmd('undo')}>↶</T></div>}
    <div ref={ref} class="rich-body" role="textbox" aria-multiline="true" aria-label={label} contentEditable={!disabled} onInput={emit}
      onPaste={(e) => { e.preventDefault(); const d = e.clipboardData!; const h = d.getData('text/html'); document.execCommand('insertHTML', false, h ? sanitizeHtml(h).replace(/<img[^>]*>/g, '') : d.getData('text/plain').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>')); emit(); }} />
    {pick && <MediaPicker folder={folder} onClose={() => setPick(false)} onPick={([k]) => { setPick(false); requestAnimationFrame(() => { back(); cmd('insertHTML', `<img src="${k!.startsWith('/') ? k : `/media/${k}`}" alt="">`); }); }} />}
  </div>;
}

export function FieldView(p: Props) {
  const { field: f, value, onChange, disabled, folder } = p;
  const [pick, setPick] = useState(false);
  const id = `f-${p.lang ?? 's'}-${f.name}`;
  const hint = typeof p.hint === 'string' ? p.hint : '';
  const common = { id, disabled, 'aria-invalid': !!p.error, onInput: (e: any) => onChange(e.currentTarget.value) };
  let body;
  switch (f.type) {
    case 'bool': return <label class="check"><input type="checkbox" id={id} checked={value === true} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} /> {f.label}</label>;
    case 'textarea': body = <textarea {...common} rows={3} value={value ?? ''} placeholder={hint} />; break;
    case 'richtext': body = <RichText value={value ?? ''} onChange={onChange} disabled={disabled} folder={folder} label={f.label} />; break;
    case 'number': body = <input {...common} type="number" min={String(f.min ?? 0)} max={f.max !== undefined ? String(f.max) : undefined} step="any" value={value ?? ''} onInput={(e) => onChange(e.currentTarget.value === '' ? null : Number(e.currentTarget.value))} />; break;
    case 'select': body = <select {...common} value={value ?? f.options![0]!.value}>{f.options!.map((o) => <option value={o.value}>{o.label}</option>)}</select>; break;
    case 'ref': body = <select {...common} value={value ?? ''}><option value="">Không có</option>{(p.refs[f.ref!] ?? []).map((o) => <option value={o.id}>{o.title}</option>)}</select>; break;
    case 'image': body = <div class="image-field">{value ? <img src={imgUrl(value)} alt="" /> : <div class="no-image">Chưa có ảnh</div>}{!disabled && <div class="row"><button type="button" class="btn ghost" onClick={() => setPick(true)}>{value ? 'Đổi ảnh' : 'Chọn ảnh'}</button>{value && <button type="button" class="btn ghost" onClick={() => onChange('')}>Bỏ ảnh</button>}</div>}</div>; break;
    case 'gallery': {
      const l: { src: string; alt: Record<string, string> }[] = value ?? [];
      const set = (i: number, lang: string, v: string) => onChange(l.map((x, j) => (j === i ? { ...x, alt: { ...x.alt, [lang]: v } } : x)));
      body = <div>{l.map((g, i) => <div class="gallery-row" key={g.src + i}><img src={imgUrl(g.src)} alt="" /><div class="alts">{LANGS.map(([k, n]) => <input aria-label={`Mô tả ảnh ${i + 1} ${n}`} placeholder={`Mô tả ảnh · ${n}`} disabled={disabled} value={g.alt?.[k] ?? ''} onInput={(e) => set(i, k, e.currentTarget.value)} />)}</div>
        {!disabled && <div class="tools"><button type="button" aria-label="Lên" disabled={!i} onClick={() => onChange(move(l, i, -1))}>↑</button><button type="button" aria-label="Xuống" disabled={i === l.length - 1} onClick={() => onChange(move(l, i, 1))}>↓</button><button type="button" aria-label="Bỏ ảnh" onClick={() => onChange(l.filter((_, j) => j !== i))}>✕</button></div>}</div>)}
        {!disabled && <button type="button" class="btn ghost" onClick={() => setPick(true)}>Thêm ảnh</button>}</div>; break;
    }
    case 'list': {
      const l: Record<string, any>[] = value ?? [];
      body = <div>{l.map((it, i) => <div class="list-row" key={i}><div class="grow">{f.fields!.map((s) => <FieldView {...p} field={{ ...s, name: `${f.name}-${i}-${s.name}` }} value={it[s.name]} hint={p.hint?.[i]?.[s.name]} error={undefined} onChange={(v) => onChange(l.map((x, j) => (j === i ? { ...x, [s.name]: v } : x)))} />)}</div>
        {!disabled && <div class="tools"><button type="button" aria-label="Lên" disabled={!i} onClick={() => onChange(move(l, i, -1))}>↑</button><button type="button" aria-label="Xuống" disabled={i === l.length - 1} onClick={() => onChange(move(l, i, 1))}>↓</button><button type="button" aria-label="Xóa dòng" onClick={() => onChange(l.filter((_, j) => j !== i))}>✕</button></div>}</div>)}
        {!disabled && l.length < (f.max ?? 50) && <button type="button" class="btn ghost" onClick={() => onChange([...l, {}])}>Thêm dòng</button>}</div>; break;
    }
    default: body = <input {...common} type={(f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : f.type === 'phone' ? 'tel' : 'text') as 'text'} value={value ?? ''} placeholder={hint} maxLength={f.max} />;
  }
  const seo = ({ metaTitle: 60, metaDescription: 160 } as Record<string, number>)[f.name];
  return <div class={p.error ? 'field bad' : 'field'}><label for={id}>{f.label}{f.required && <b class="req" title="Bắt buộc"> *</b>}</label>{body}
    {seo && <small>{String(value ?? '').length}/{seo} ký tự nên dùng</small>}{f.help && <small>{f.help}</small>}{p.error && <small class="err">{p.error}</small>}
    {pick && <MediaPicker folder={folder} multiple={f.type === 'gallery'} onClose={() => setPick(false)} onPick={(keys) => { setPick(false); onChange(f.type === 'gallery' ? [...(value ?? []), ...keys.map((src) => ({ src, alt: {} }))] : keys[0]); }} />}</div>;
}
