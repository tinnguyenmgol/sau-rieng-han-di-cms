// Sao lưu và chuyển ảnh giữa các kho. Không bao giờ xóa ảnh ở nguồn. Xem docs/BACKUP.md.
import { readFileSync } from 'node:fs';
import { openStorage } from '../src/platform/node-env.ts';
import { isMediaKey } from '../src/core/util.ts';
import type { MediaStorage } from '../src/core/types.ts';

const [cmd, ...args] = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const toBytes = async (b: Uint8Array | ReadableStream) => (b instanceof Uint8Array ? b : new Uint8Array(await new Response(b).arrayBuffer()));
async function keysOf(s: MediaStorage) { const m = new Map<string, number>(); let c: string | undefined; do { const r = await s.list(c); for (const o of r.items) if (isMediaKey(o.key)) m.set(o.key, o.size); c = r.cursor; } while (c); return m; }
/** Biến môi trường SRC_ và DST_ dùng cùng tên với cấu hình chính, ví dụ SRC_MEDIA_DRIVER=s3 */
const side = (p: string) => openStorage(Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v])));

async function run(keys: Iterable<string>, dst: MediaStorage, read: (k: string) => Promise<{ body: Uint8Array; type: string }>) {
  const have = await keysOf(dst);
  let copied = 0, skipped = 0, failed = 0;
  for (const k of keys) {
    try {
      const { body, type } = await read(k);
      if (have.get(k) === body.length) { skipped++; continue; }
      await dst.put(k, body, type);
      const check = await dst.get(k);
      if (!check || (await toBytes(check.body)).length !== body.length) throw new Error('kiểm tra lại không khớp');
      copied++;
      console.log('✓', k);
    } catch (e) { failed++; console.error('✗', k, e instanceof Error ? e.message : e); }
  }
  console.log(`Đã chép ${copied}, có sẵn ${skipped}, lỗi ${failed}.`);
  if (failed) process.exit(1);
}

if (cmd === 'pull') {
  // Tải ảnh qua tên miền công khai theo danh sách trong file sao lưu JSON, không cần khóa truy cập R2.
  const from = opt('from') ?? 'https://img.saurienghandi.com', manifest = opt('backup');
  if (!manifest) { console.error('Dùng: npm run media:pull -- --backup backups/handi.json [--from https://img.saurienghandi.com]'); process.exit(1); }
  const keys = (JSON.parse(readFileSync(manifest, 'utf8')).tables.media as { key: string }[]).map((m) => m.key).filter(isMediaKey);
  await run(keys, openStorage(process.env), async (k) => {
    const r = await fetch(`${from}/${k}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { body: new Uint8Array(await r.arrayBuffer()), type: r.headers.get('content-type') ?? 'image/webp' };
  });
} else if (cmd === 'copy') {
  const src = side('SRC_'), dst = side('DST_');
  await run((await keysOf(src)).keys(), dst, async (k) => { const o = await src.get(k); if (!o) throw new Error('không đọc được'); return { body: await toBytes(o.body), type: o.contentType }; });
} else { console.log('Lệnh: pull --backup <file.json> | copy (cấu hình bằng SRC_* và DST_*)'); process.exit(cmd ? 1 : 0); }
