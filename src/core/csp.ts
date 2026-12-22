/**
 * Trang công khai: không đặt default-src/frame-src nên iframe Google Maps (maps.google.com, www.google.com)
 * và GTM vẫn chạy. Nếu sau này thêm frame-src thì phải giữ hai tên miền Google Maps (xem tests/unit/core.test.ts).
 */
export const PUBLIC_CSP = "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

/** Kiểm tra một CSP có cho phép nhúng iframe từ origin này không (dùng trong test). */
export function cspAllowsFrame(csp: string, origin: string): boolean {
  const d = Object.fromEntries(csp.split(';').map((x) => x.trim().split(/\s+/)).filter((x) => x[0]).map(([k, ...v]) => [k!.toLowerCase(), v]));
  const src = d['frame-src'] ?? d['child-src'] ?? d['default-src'];
  if (!src) return true;
  return src.includes('*') || src.includes(origin) || src.includes('https:');
}
