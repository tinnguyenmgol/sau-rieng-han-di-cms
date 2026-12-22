// Kiểu dữ liệu và "cổng" (port) mà business logic phụ thuộc vào.
// Không import bất cứ thứ gì của Cloudflare, Node hay Astro trong src/core, src/repositories, src/services, src/api.

export const LANGS = ['vi', 'en', 'zh-cn'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'vi';
export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);

export type SqlValue = string | number | null;
export interface Statement { sql: string; params?: SqlValue[] }

export interface Database {
  query<T = Record<string, SqlValue>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number }>;
  /** Chạy nhiều câu lệnh trong MỘT transaction: hoặc tất cả thành công, hoặc không câu nào. */
  batch(statements: Statement[]): Promise<void>;
}

export interface StoredObject { key: string; size: number; contentType: string; uploadedAt?: string }
export interface MediaStorage {
  readonly name: string;
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: Uint8Array | ReadableStream; contentType: string; size: number } | null>;
  delete(key: string): Promise<void>;
  list(cursor?: string): Promise<{ items: StoredObject[]; cursor?: string }>;
}

export interface AppConfig {
  target: 'cloudflare' | 'node';
  siteUrl: string;
  /** Địa chỉ gốc của ảnh, ví dụ https://img.saurienghandi.com hoặc /media */
  mediaBaseUrl: string;
  cmsToken?: string;
  gtmId: string;
  /** Số vòng 100.000 lần lặp PBKDF2-SHA256 */
  passwordRounds: number;
  isPreviewDeployment: boolean;
  version: string;
}

export interface NewsSnapshotItem { title: string; url: string; source: string; date: string; category: number }
export type NewsSnapshot = Partial<Record<Lang, NewsSnapshotItem[]>>;

export interface Migration { name: string; sql: string }

export interface AppDeps {
  db: Database | null;
  media: MediaStorage | null;
  config: AppConfig;
  migrations: Migration[];
  newsSnapshot: NewsSnapshot;
  fetch: typeof fetch;
  now: () => Date;
}

export type Role = 'admin' | 'editor' | 'viewer';
export interface User {
  id: string; email: string; name: string; role: Role; status: 'active' | 'locked';
  password_hash: string; must_change_password: number;
  created_at: string; updated_at: string; last_login_at: string | null;
}
export interface Actor { id: string; name: string; role: Role }

export type FieldValue = string | number | boolean | null | FieldValue[] | { [k: string]: FieldValue };
export interface EntryData {
  shared: Record<string, FieldValue>;
  i18n: Partial<Record<Lang, Record<string, FieldValue>>>;
}
export interface EntryRow {
  id: string; kind: string; position: number; hidden: number; draft: string;
  published: string | null; published_at: string | null;
  scheduled: string | null; scheduled_at: string | null;
  has_changes: number; version: number; created_at: string; updated_at: string;
  updated_by: string | null; deleted_at: string | null;
}

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
