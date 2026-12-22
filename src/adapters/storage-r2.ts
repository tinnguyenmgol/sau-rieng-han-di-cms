import type { MediaStorage } from '../core/types.ts';

interface R2Obj { key: string; size: number; httpMetadata?: { contentType?: string }; uploaded?: Date; body?: ReadableStream }
export interface R2Like {
  put(k: string, v: Uint8Array, o: unknown): Promise<unknown>;
  get(k: string): Promise<R2Obj | null>;
  delete(k: string): Promise<void>;
  list(o: unknown): Promise<{ objects: R2Obj[]; truncated: boolean; cursor?: string }>;
}
const guess = (k: string) => (k.endsWith('.webp') ? 'image/webp' : k.endsWith('.png') ? 'image/png' : /\.jpe?g$/.test(k) ? 'image/jpeg' : 'application/octet-stream');

export const r2Storage = (bucket: R2Like): MediaStorage => ({
  name: 'Cloudflare R2',
  async put(key, body, contentType) { await bucket.put(key, body, { httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' } }); },
  async get(key) {
    const o = await bucket.get(key);
    return o?.body ? { body: o.body, contentType: o.httpMetadata?.contentType ?? guess(key), size: o.size } : null;
  },
  async delete(key) { await bucket.delete(key); },
  async list(cursor) {
    const r = await bucket.list({ limit: 500, cursor, include: ['httpMetadata'] });
    return { items: r.objects.map((o) => ({ key: o.key, size: o.size, contentType: o.httpMetadata?.contentType ?? guess(o.key), uploadedAt: o.uploaded?.toISOString() })), cursor: r.truncated ? r.cursor : undefined };
  },
});
