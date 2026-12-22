import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

type Toast = { id: number; text: string; bad: boolean };
let push: (t: Toast) => void = () => {};
export const toast = (text: string, bad = false) => push({ id: Date.now() + Math.random(), text, bad });
export function Toasts() {
  const [list, set] = useState<Toast[]>([]);
  push = (t) => { set((l) => [...l, t]); setTimeout(() => set((l) => l.filter((x) => x.id !== t.id)), t.bad ? 8000 : 3500); };
  return <div class="toasts" role="status" aria-live="polite">{list.map((t) => <div key={t.id} class={t.bad ? 'toast bad' : 'toast'}>{t.text}</div>)}</div>;
}
export async function attempt<T>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> {
  try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e instanceof Error ? e.message : String(e), true); return undefined; }
}
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): [T | undefined, () => void, string] {
  const [data, set] = useState<T>(); const [err, setErr] = useState(''); const [n, setN] = useState(0);
  useEffect(() => { let on = true; setErr(''); fn().then((d) => on && set(d), (e) => on && setErr(e.message)); return () => { on = false; }; }, [...deps, n]);
  return [data, () => setN((x) => x + 1), err];
}
export function Button({ children, busy, kind = '', ...p }: { children: ComponentChildren; busy?: boolean; kind?: string; [k: string]: any }) {
  return <button type="button" {...p} class={`btn ${kind}`} disabled={busy || p.disabled}>{busy ? 'Đang xử lý…' : children}</button>;
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ComponentChildren; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} class={wide ? 'modal wide' : 'modal'} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
    <div class="modal-head"><h2>{title}</h2><button type="button" class="icon" aria-label="Đóng" onClick={onClose}>✕</button></div><div class="modal-body">{children}</div>
  </dialog>;
}
type Ask = { text: string; action: string; danger: boolean; done: (v: boolean) => void };
let open: (a: Ask) => void = () => {};
export const ask = (text: string, action = 'Đồng ý', danger = false) => new Promise<boolean>((done) => open({ text, action, danger, done }));
export function Confirm() {
  const [a, set] = useState<Ask | null>(null);
  open = set;
  if (!a) return null;
  const end = (v: boolean) => { set(null); a.done(v); };
  return <Modal title="Xác nhận" onClose={() => end(false)}><p>{a.text}</p><div class="row end"><Button kind="ghost" onClick={() => end(false)}>Hủy</Button><Button kind={a.danger ? 'danger' : ''} onClick={() => end(true)}>{a.action}</Button></div></Modal>;
}
export const Page = ({ title, actions, children }: { title: string; actions?: ComponentChildren; children: ComponentChildren }) =>
  <div class="page"><div class="page-title"><h1>{title}</h1><div class="row">{actions}</div></div>{children}</div>;
export const Input = ({ label, help, ...p }: { label: string; help?: string; [k: string]: any }) =>
  <label class="field"><span>{label}</span><input {...p} />{help && <small>{help}</small>}</label>;
export const Empty = ({ children }: { children: ComponentChildren }) => <p class="empty">{children}</p>;
