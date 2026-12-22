// Mã hóa bí mật (API key AI) trước khi lưu database: AES-GCM 256, khóa suy ra từ CMS_TOKEN bằng HKDF.
// Chạy được trên Cloudflare Workers và Node (Web Crypto). Đổi CMS_TOKEN thì phải nhập lại key.
import { AppError } from './types.ts';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function keyFrom(secret: string | undefined): Promise<CryptoKey> {
  if (!secret || secret.length < 16) throw new AppError(503, 'Máy chủ chưa cấu hình CMS_TOKEN (tối thiểu 16 ký tự) nên chưa lưu được API key.', 'not_configured');
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('handi-cms/secret/v1'), info: enc.encode('ai-api-key') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function sealSecret(plain: string, secret: string | undefined): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(secret), enc.encode(plain)));
  return `v1.${b64(iv)}.${b64(ct)}`;
}
export async function openSecret(sealed: string, secret: string | undefined): Promise<string> {
  const [v, iv, ct] = sealed.split('.');
  if (v !== 'v1' || !iv || !ct) throw new AppError(422, 'API key đã lưu bị hỏng. Hãy nhập lại.', 'ai_key');
  try { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await keyFrom(secret), unb64(ct))); }
  catch (e) { if (e instanceof AppError) throw e; throw new AppError(422, 'Không mở được API key đã lưu (CMS_TOKEN đã đổi?). Hãy nhập lại key.', 'ai_key'); }
}
/** Hiện key dạng sk-…AB12 */
export const maskSecret = (k: string) => (k.length <= 10 ? '••••' : `${k.slice(0, 3)}…${k.slice(-4)}`);
