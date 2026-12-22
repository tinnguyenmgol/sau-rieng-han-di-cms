// Giao diện website: Admin chọn 1 trong 4, lưu ở bảng meta (khóa "theme"), có trong sao lưu/phục hồi.
// Nội dung (chữ, ảnh, 3 ngôn ngữ, SEO, GTM) dùng chung; giao diện chỉ đổi cách trình bày.
import { AppError } from './types.ts';

export const THEME_IDS = ['classic', 'a', 'b', 'c'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export interface ThemeInfo {
  id: ThemeId; name: string; summary: string;
  /** Màu nhấn mặc định của giao diện */
  accent: string;
  /** Font Google (không cần API key). Rỗng = font hệ thống. */
  fonts: string;
}
export const THEMES: ThemeInfo[] = [
  { id: 'classic', name: 'Cổ điển (hiện tại)', summary: 'Giao diện đang dùng: xanh đậm, kem, chữ có chân. Không có hiệu ứng.', accent: '#d4af60', fonts: '' },
  { id: 'a', name: 'A · Sang trọng xuất khẩu', summary: 'Xanh rừng và vàng ánh kim, chữ có chân thanh lịch, banner đổi ảnh toàn màn hình.', accent: '#d9b25c',
    fonts: 'family=Playfair+Display:wght@500;600&family=Be+Vietnam+Pro:wght@400;500;600;700' },
  { id: 'b', name: 'B · Tươi mới nhà vườn', summary: 'Xanh lá và vàng sầu riêng, thẻ bo tròn, chữ đậm mềm, gần gũi.', accent: '#f3c93c',
    fonts: 'family=Nunito:wght@700;800;900&family=Be+Vietnam+Pro:wght@400;500;600' },
  { id: 'c', name: 'C · Hiện đại B2B', summary: 'Đen và vàng, chữ rất to và đậm, chuyên nghiệp như công ty công nghệ.', accent: '#f5c400',
    fonts: 'family=Be+Vietnam+Pro:wght@400;500;600;800;900' },
];

export interface ThemeConfig {
  id: ThemeId;
  /** Màu nhấn tùy chỉnh dạng #rrggbb; rỗng = màu mặc định của giao diện */
  accent: string;
  /** Hiệu ứng chuyển động (hiện dần khi cuộn, banner đổi ảnh, nổi khi rê chuột) */
  motion: boolean;
  updatedAt?: string; updatedBy?: string;
}
export const DEFAULT_THEME: ThemeConfig = { id: 'classic', accent: '', motion: true };

export const isThemeId = (v: unknown): v is ThemeId => typeof v === 'string' && (THEME_IDS as readonly string[]).includes(v);
const HEX = /^#[0-9a-f]{6}$/i;
export const themeInfo = (id: ThemeId) => THEMES.find((t) => t.id === id)!;

/** Đọc giá trị đã lưu; hỏng hoặc chưa có thì dùng giao diện cổ điển. */
export function parseTheme(raw: string | undefined | null): ThemeConfig {
  if (!raw) return { ...DEFAULT_THEME };
  try {
    const v = JSON.parse(raw) as Partial<ThemeConfig>;
    return {
      id: isThemeId(v.id) ? v.id : 'classic', accent: typeof v.accent === 'string' && HEX.test(v.accent) ? v.accent.toLowerCase() : '', motion: v.motion !== false,
      ...(typeof v.updatedAt === 'string' ? { updatedAt: v.updatedAt } : {}), ...(typeof v.updatedBy === 'string' ? { updatedBy: v.updatedBy.slice(0, 120) } : {}),
    };
  } catch { return { ...DEFAULT_THEME }; }
}

/** Kiểm tra dữ liệu Admin gửi lên. */
export function validateTheme(body: Record<string, unknown>): ThemeConfig {
  if (!isThemeId(body.id)) throw new AppError(422, 'Giao diện không hợp lệ.', 'validation');
  const accent = typeof body.accent === 'string' ? body.accent.trim() : '';
  if (accent && !HEX.test(accent)) throw new AppError(422, 'Màu nhấn phải dạng #RRGGBB, ví dụ #d9b25c.', 'validation');
  return { id: body.id, accent: accent.toLowerCase(), motion: body.motion !== false };
}

/** Màu chữ đọc được trên nền màu nhấn (đen hoặc trắng theo độ sáng). */
export function onAccent(hex: string): string {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const lum = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b) > 0.35 ? '#111a15' : '#ffffff';
}
