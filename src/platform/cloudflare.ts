// Nối hệ thống với Cloudflare: D1 (DB) và R2 (MEDIA).
import { env as raw } from 'cloudflare:workers';
import type { AppDeps } from '../core/types.ts';
import { d1Database, type D1Like } from '../adapters/db-d1.ts';
import { r2Storage, type R2Like } from '../adapters/storage-r2.ts';
import { migrations, newsSnapshot, readConfig } from './config.ts';

const env = raw as unknown as Record<string, string | undefined> & { DB?: D1Like; MEDIA?: R2Like };
let deps: AppDeps | undefined;
export function getDeps(): AppDeps {
  return (deps ??= {
    db: env.DB ? d1Database(env.DB) : null,
    media: env.MEDIA ? r2Storage(env.MEDIA) : null,
    config: readConfig('cloudflare', env, { mediaBaseUrl: '/media', rounds: 1 }),
    migrations, newsSnapshot, fetch: (...a) => fetch(...a), now: () => new Date(),
  });
}
export const clientIp = (req: Request, _addr: string) => req.headers.get('cf-connecting-ip') ?? 'unknown';
