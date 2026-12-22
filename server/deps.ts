// Dựng phần phụ thuộc khi chạy bằng Node trực tiếp (máy chủ VPS và các lệnh quản trị).
import { readdirSync, readFileSync } from 'node:fs';
import type { AppDeps, Migration } from '../src/core/types.ts';
import { openDatabase, openStorage } from '../src/platform/node-env.ts';

const root = new URL('../', import.meta.url);
const text = (p: string) => readFileSync(new URL(p, root), 'utf8');
export function readMigrations(): Migration[] {
  return readdirSync(new URL('migrations/', root)).filter((f) => f.endsWith('.sql')).sort().map((name) => ({ name, sql: text(`migrations/${name}`) }));
}
export function nodeDeps(env: Record<string, string | undefined> = process.env): AppDeps {
  const rounds = Number(env.PASSWORD_ROUNDS || 6);
  return {
    db: openDatabase(env), media: openStorage(env), migrations: readMigrations(), newsSnapshot: JSON.parse(text('src/news.json')),
    fetch: (...a) => fetch(...a), now: () => new Date(),
    config: {
      target: 'node', siteUrl: (env.SITE_URL ?? '').replace(/\/$/, ''), mediaBaseUrl: (env.MEDIA_PUBLIC_URL || '/media').replace(/\/$/, ''), cmsToken: env.CMS_TOKEN,
      gtmId: env.GTM_ID || 'GTM-PS5JGD2H', passwordRounds: Number.isInteger(rounds) && rounds >= 1 && rounds <= 20 ? rounds : 6,
      isPreviewDeployment: env.PREVIEW_DEPLOYMENT === '1', version: JSON.parse(text('package.json')).version,
    },
  };
}
