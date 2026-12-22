// Dùng chung cho website (Node) và các lệnh trong scripts/.
import type { Database, MediaStorage } from '../core/types.ts';
import { sqliteDatabase } from '../adapters/db-sqlite.ts';
import { localStorageAdapter } from '../adapters/storage-local.ts';
import { s3Storage } from '../adapters/storage-s3.ts';

type Env = Record<string, string | undefined>;
export const openDatabase = (env: Env): Database => sqliteDatabase(env.DATABASE_PATH || './data/handi.sqlite');
export function openStorage(env: Env): MediaStorage {
  if ((env.MEDIA_DRIVER || 'local') === 's3') {
    const need = (k: string) => { const v = env[k]; if (!v) throw new Error(`Thiếu biến môi trường ${k} cho MEDIA_DRIVER=s3`); return v; };
    return s3Storage({ endpoint: need('S3_ENDPOINT'), bucket: need('S3_BUCKET'), accessKeyId: need('S3_ACCESS_KEY_ID'), secretAccessKey: need('S3_SECRET_ACCESS_KEY'), region: env.S3_REGION });
  }
  return localStorageAdapter(env.MEDIA_DIR || './data/media');
}
