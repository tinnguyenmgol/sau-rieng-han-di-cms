// Dữ liệu tạm, không bao giờ chạm dữ liệu thật. Ảnh mẫu của dự án được chép vào đúng tên để kiểm tra đường dẫn.
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'handi-e2e-'));
for (const [, key] of readFileSync('src/core/seed.ts', 'utf8').matchAll(/'((?:products|frozen|processing|warehouse)\/[\w-]+\.webp)'/g)) {
  mkdirSync(dirname(join(dir, 'media', key)), { recursive: true });
  cpSync('public/assets/fresh.webp', join(dir, 'media', key));
}
Object.assign(process.env, { DATABASE_PATH: join(dir, 'e2e.sqlite'), MEDIA_DIR: join(dir, 'media'), MEDIA_DRIVER: 'local', CMS_TOKEN: 'e2e-bootstrap-token-000', PORT: '8097', HOST: '127.0.0.1', NEWS_INTERVAL_HOURS: '0', SITE_URL: '', MEDIA_PUBLIC_URL: '', PASSWORD_ROUNDS: '1' });
// AI giả cho kiểm thử: không gọi ra ngoài, không tốn tiền.
const real = globalThis.fetch;
globalThis.fetch = async (u, init) => {
  if (!String(u).startsWith('https://openrouter.ai/')) return real(u, init);
  const items = JSON.parse(JSON.parse(init.body).messages[1].content);
  await new Promise((r) => setTimeout(r, 150));
  return Response.json({ choices: [{ message: { content: JSON.stringify(Object.fromEntries(Object.entries(items).map(([k, v]) => [k, k === 'slug' ? `kr-${v}` : v.startsWith('<') ? v.replace(/>([^<]+)</g, '>KR $1<') : `KR ${v}`]))) } }] });
};
await import('../../server/node.ts');
