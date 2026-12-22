import { createServer } from 'node:http';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { s3Storage } from '../../src/adapters/storage-s3.ts';
import { tinyWebp } from '../helpers.ts';

// Có S3_ENDPOINT (MinIO trong CI) thì chạy với máy chủ S3 thật, nếu không dùng máy chủ giả tối thiểu.
const real = process.env.S3_ENDPOINT;
const files = new Map<string, { b: Buffer; t: string }>();
const srv = createServer(async (q, r) => {
  const u = new URL(q.url!, 'http://x'), key = decodeURIComponent(u.pathname.split('/').slice(2).join('/'));
  if (!/^AWS4-HMAC-SHA256 Credential=ak\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=.+, Signature=[0-9a-f]{64}$/.test(q.headers.authorization ?? '')) return void r.writeHead(403).end();
  if (q.method === 'PUT') { const c: Buffer[] = []; for await (const x of q) c.push(x as Buffer); files.set(key, { b: Buffer.concat(c), t: q.headers['content-type']! }); return void r.end(); }
  if (q.method === 'DELETE') { files.delete(key); return void r.writeHead(204).end(); }
  if (u.searchParams.has('list-type')) {
    const all = [...files.keys()].sort(), i = Number(u.searchParams.get('continuation-token') ?? 0);
    return void r.end(`<ListBucketResult><IsTruncated>${i + 1 < all.length}</IsTruncated><NextContinuationToken>${i + 1}</NextContinuationToken>${all.slice(i, i + 1).map((k) => `<Contents><Key>${k}</Key><Size>${files.get(k)!.b.length}</Size></Contents>`).join('')}</ListBucketResult>`);
  }
  const f = files.get(key);
  if (!f) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': f.t, 'content-length': f.b.length }).end(f.b);
});
let endpoint = real ?? '';
beforeAll(async () => { if (!real) { await new Promise<void>((d) => srv.listen(0, '127.0.0.1', d)); endpoint = `http://127.0.0.1:${(srv.address() as { port: number }).port}`; } });
afterAll(() => { srv.close(); });

it(`S3-compatible: ghi, đọc, liệt kê theo trang, xóa (${real ? 'máy chủ thật' : 'máy chủ giả'})`, async () => {
  const s = s3Storage({ endpoint, bucket: process.env.S3_BUCKET ?? 'b', accessKeyId: process.env.S3_ACCESS_KEY_ID ?? 'ak', secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? 'sk', region: process.env.S3_REGION });
  await s.put('news/a.webp', tinyWebp(), 'image/webp'); await s.put('news/b.webp', tinyWebp(), 'image/webp');
  const o = (await s.get('news/a.webp'))!;
  expect(o.contentType).toBe('image/webp'); expect(new Uint8Array(await new Response(o.body as ReadableStream).arrayBuffer())).toEqual(tinyWebp());
  const keys: string[] = []; let c: string | undefined;
  do { const r = await s.list(c); keys.push(...r.items.map((i) => i.key)); c = r.cursor; } while (c);
  expect(keys).toEqual(expect.arrayContaining(['news/a.webp', 'news/b.webp']));
  await s.delete('news/a.webp'); await s.delete('news/b.webp');
  expect(await s.get('news/a.webp')).toBeNull();
});
