// Dùng cho mọi dịch vụ tương thích S3: R2 qua S3 API, MinIO, AWS S3, Wasabi, Backblaze, Viettel, BizFly...
import { AwsClient } from 'aws4fetch';
import type { MediaStorage } from '../core/types.ts';

export interface S3Options { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string; region?: string }
const unxml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml: string, t: string) => { const m = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(xml); return m ? unxml(m[1]!) : undefined; };
const guess = (k: string) => (k.endsWith('.webp') ? 'image/webp' : k.endsWith('.png') ? 'image/png' : 'image/jpeg');

export function s3Storage(o: S3Options): MediaStorage {
  const aws = new AwsClient({ accessKeyId: o.accessKeyId, secretAccessKey: o.secretAccessKey, service: 's3', region: o.region || 'auto', retries: 2 });
  const base = `${o.endpoint.replace(/\/$/, '')}/${o.bucket}`;
  const url = (key: string) => `${base}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const check = async (r: Response, what: string) => { if (!r.ok) throw new Error(`S3 ${what}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); return r; };
  return {
    name: 'S3',
    async put(key, body, contentType) {
      await check(await aws.fetch(url(key), { method: 'PUT', body: body as BodyInit, headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=31536000, immutable' } }), 'put');
    },
    async get(key) {
      const r = await aws.fetch(url(key));
      if (r.status === 404) return null;
      await check(r, 'get');
      return { body: r.body!, contentType: r.headers.get('content-type') ?? guess(key), size: Number(r.headers.get('content-length') ?? 0) };
    },
    async delete(key) { const r = await aws.fetch(url(key), { method: 'DELETE' }); if (r.status !== 404) await check(r, 'delete'); },
    async list(cursor) {
      const u = new URL(base);
      u.searchParams.set('list-type', '2');
      if (cursor) u.searchParams.set('continuation-token', cursor);
      const xml = await (await check(await aws.fetch(u.toString()), 'list')).text();
      const items = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((m) => {
        const key = tag(m[1]!, 'Key') ?? '';
        return { key, size: Number(tag(m[1]!, 'Size') ?? 0), contentType: guess(key), uploadedAt: tag(m[1]!, 'LastModified') };
      });
      return { items, cursor: tag(xml, 'IsTruncated') === 'true' ? tag(xml, 'NextContinuationToken') : undefined };
    },
  };
}
