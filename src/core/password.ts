// PBKDF2-HMAC-SHA256 qua WebCrypto, chạy được cả trên Workers lẫn Node.
// Workers giới hạn 100.000 vòng mỗi lần gọi, nên độ khó tăng bằng cách nối nhiều lượt,
// đầu ra của lượt trước là đầu vào của lượt sau. Hash cũ vẫn kiểm tra được khi đổi hosting.
import { timingSafeEqual } from './util.ts';

const ITERATIONS = 100_000;
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, rounds: number): Promise<Uint8Array> {
  let input: Uint8Array = new TextEncoder().encode(password.normalize('NFKC'));
  for (let i = 0; i < rounds; i++) {
    const key = await crypto.subtle.importKey('raw', input as BufferSource, 'PBKDF2', false, ['deriveBits']);
    input = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: ITERATIONS }, key, 256));
  }
  return input;
}

export async function hashPassword(password: string, rounds: number): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${ITERATIONS}x${rounds}$${b64(salt)}$${b64(await derive(password, salt, rounds))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const m = /^pbkdf2-sha256\$100000x(\d{1,2})\$([^$]+)\$([^$]+)$/.exec(stored);
  if (!m) return false;
  return timingSafeEqual(await derive(password, unb64(m[2]!), Number(m[1])), unb64(m[3]!));
}

export const needsRehash = (stored: string, rounds: number) => !stored.startsWith(`pbkdf2-sha256$${ITERATIONS}x${rounds}$`);

const COMMON = ['password', 'matkhau', '12345678', 'qwerty', 'saurieng', 'handi'];
export function passwordProblem(pw: unknown, email = ''): string | null {
  if (typeof pw !== 'string' || pw.length < 12) return 'Mật khẩu cần ít nhất 12 ký tự.';
  if (pw.length > 200) return 'Mật khẩu quá dài.';
  const low = pw.toLowerCase();
  if (new Set(pw).size < 6) return 'Mật khẩu quá đơn giản, hãy dùng nhiều ký tự khác nhau.';
  if (COMMON.some((c) => low.replace(/[^a-z0-9]/g, '').replace(c, '').length < 5)) return 'Mật khẩu quá dễ đoán.';
  if (email && low.includes(email.split('@')[0]!.toLowerCase()) && email.split('@')[0]!.length > 3) return 'Mật khẩu không được chứa tên email.';
  return null;
}
