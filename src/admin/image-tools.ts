import { api } from './api.ts';
import { slugify } from '../core/util.ts';
const MAX = 1600;

/** Thu nhỏ tối đa 1600 px và chuyển WebP ngay trên máy người dùng. Safari không xuất được WebP nên dùng bộ mã hóa WASM. */
export async function toWebp(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(file.type) && !/\.(jpe?g|png|webp|avif|heic)$/i.test(file.name)) throw new Error(`"${file.name}" không phải file ảnh được hỗ trợ (JPG, PNG, WebP).`);
  if (file.size > 40_000_000) throw new Error(`"${file.name}" lớn hơn 40 MB.`);
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error(`Không đọc được ảnh "${file.name}". Hãy đổi sang JPG hoặc PNG rồi thử lại.`); });
  const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  for (const q of [0.82, 0.7, 0.55]) {
    let blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', q));
    if (blob?.type !== 'image/webp') {
      const { encode } = await import('@jsquash/webp');
      blob = new Blob([await encode(g.getImageData(0, 0, c.width, c.height), { quality: Math.round(q * 100) })], { type: 'image/webp' });
    }
    if (blob.size <= 1_500_000 || q === 0.55) return blob;
  }
  throw new Error('Không tối ưu được ảnh.');
}
export interface MediaItem { key: string; url: string; folder: string; alt: Record<string, string>; size: number; width: number | null; height: number | null; createdAt: string; deletedAt: string | null }
export async function uploadImage(file: File, folder: string): Promise<MediaItem> {
  const blob = await toWebp(file);
  return api('POST', `media?${new URLSearchParams({ name: slugify(file.name.replace(/\.[^.]+$/, '')), folder })}`, blob);
}
