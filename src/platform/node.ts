// Nối hệ thống với Node.js: SQLite và ổ đĩa local hoặc S3.
import type { AppDeps } from '../core/types.ts';
import { migrations, newsSnapshot, readConfig } from './config.ts';
import { openDatabase, openStorage } from './node-env.ts';

const holder = globalThis as unknown as { __handiDeps?: AppDeps };
export const getDeps = (): AppDeps => (holder.__handiDeps ??= {
  db: openDatabase(process.env), media: openStorage(process.env),
  config: readConfig('node', process.env, { mediaBaseUrl: '/media', rounds: 6 }),
  migrations, newsSnapshot, fetch: (...a) => fetch(...a), now: () => new Date(),
});
/** Chỉ tin X-Forwarded-For khi đứng sau reverse proxy của chính mình (TRUST_PROXY=1). */
export function clientIp(req: Request, addr: string): string {
  if (process.env.TRUST_PROXY === '1') { const last = (req.headers.get('x-forwarded-for') ?? '').split(',').pop()!.trim(); if (last) return last; }
  return addr;
}
