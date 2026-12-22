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
await import('../../server/node.ts');
