import { AppError, type Actor, type AppDeps, type EntryData } from '../core/types.ts';
import { isKnownLang } from '../core/languages.ts';
import { MEDIA_FOLDERS, kindOf } from '../core/schema.ts';
import { imageUrl, isMediaKey, slugify } from '../core/util.ts';
import { mediaRepo, type MediaRow } from '../repositories/media.ts';
import { entriesRepo } from '../repositories/entries.ts';
import { auditRepo, auditStmt } from '../repositories/misc.ts';
import { requireDb } from './system.ts';

export const MAX_UPLOAD = 5_000_000;
export const BUILTIN = ['hero', 'orchard', 'harvest', 'processing', 'fresh', 'pulp', 'store', 'logo'].map((n) => `/assets/${n}.webp`);

/** Đọc cấu trúc WebP thật: chữ ký, độ dài RIFF khớp file (chặn file ghép), kích thước ảnh. */
export function inspectWebp(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 30) return null;
  const s = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (s(0, 4) !== 'RIFF' || s(8, 4) !== 'WEBP') return null;
  const total = v.getUint32(4, true) + 8;
  if (total !== b.length) return null;
  const u24 = (o: number) => b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16);
  let size: { width: number; height: number } | null = null, off = 12, image = false;
  while (off + 8 <= b.length) {
    const id = s(off, 4), len = v.getUint32(off + 4, true), d = off + 8;
    if (d + len > b.length) return null;
    if (!['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP', 'EXIF', 'XMP '].includes(id)) return null;
    if (id === 'VP8X' && len >= 10) size = { width: u24(d + 4) + 1, height: u24(d + 7) + 1 };
    if (id === 'VP8 ' && len >= 10) {
      if (b[d + 3] !== 0x9d || b[d + 4] !== 0x01 || b[d + 5] !== 0x2a) return null;
      image = true; size ??= { width: v.getUint16(d + 6, true) & 0x3fff, height: v.getUint16(d + 8, true) & 0x3fff };
    }
    if (id === 'VP8L' && len >= 5) {
      if (b[d] !== 0x2f) return null;
      const bits = v.getUint32(d + 1, true);
      image = true; size ??= { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (id === 'ANMF') image = true;
    off = d + len + (len & 1);
  }
  return image ? size : null;
}

const RULES: [RegExp, (typeof MEDIA_FOLDERS)[number]][] = [
  [/dong-lanh|cap-dong|frozen|freez/, 'frozen'], [/kho|warehouse|xe-lanh/, 'warehouse'], [/vuon|orchard|harvest|thu-hoach|cay/, 'orchard'],
  [/so-che|gia-cong|tach-mui|cong-nhan|process|pack|dong-goi/, 'processing'], [/banner|hero|bia/, 'banners'], [/tin-tuc|news|bai-viet/, 'news'],
];
/** Thư mục tự động: ưu tiên lựa chọn của người dùng, rồi từ khóa trong tên file, cuối cùng là products. */
export function pickFolder(requested: unknown, name: string): string {
  if ((MEDIA_FOLDERS as readonly unknown[]).includes(requested)) return requested as string;
  return RULES.find(([re]) => re.test(name))?.[1] ?? 'products';
}

export function mediaService(deps: AppDeps) {
  const db = requireDb(deps);
  const store = () => { if (!deps.media) throw new AppError(503, 'Chưa cấu hình kho ảnh cho môi trường này.', 'no_storage'); return deps.media; };
  const repo = mediaRepo(db), audit = auditRepo(db);
  const iso = () => deps.now().toISOString();
  const view = (m: MediaRow) => ({ key: m.key, url: imageUrl(m.key, deps.config.mediaBaseUrl), folder: m.folder, alt: JSON.parse(m.alt || '{}') as Record<string, string>, size: m.size, width: m.width, height: m.height, createdAt: m.created_at, deletedAt: m.deleted_at });
  const need = async (key: string) => { const m = isMediaKey(key) ? await repo.byKey(key) : undefined; if (!m) throw new AppError(404, 'Không tìm thấy ảnh.'); return m; };

  const self = {
    async list(f: { folder?: string; q?: string; trash?: boolean }, page: number) {
      const rows = await repo.list(f, 61, page * 60);
      return { items: rows.slice(0, 60).map(view), more: rows.length > 60 };
    },
    async upload(bytes: Uint8Array, meta: { name?: unknown; folder?: unknown; alt?: unknown }, actor: Actor) {
      if (bytes.length > MAX_UPLOAD) throw new AppError(413, 'Ảnh sau khi tối ưu vẫn lớn hơn 5 MB.');
      const dim = inspectWebp(bytes);
      if (!dim) throw new AppError(422, 'File không phải ảnh WebP hợp lệ.', 'validation');
      if (dim.width > 4096 || dim.height > 4096 || !dim.width || !dim.height) throw new AppError(422, 'Kích thước ảnh tối đa 4096 px mỗi chiều.', 'validation');
      const base = slugify(String(meta.name ?? '').replace(/\.[a-z0-9]{2,5}$/i, ''), 60).replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '') || 'hinh-anh';
      const folder = pickFolder(meta.folder, base);
      const key = `${folder}/${base}-${[...crypto.getRandomValues(new Uint8Array(3))].map((x) => x.toString(16).padStart(2, '0')).join('')}.webp`;
      const row: MediaRow = {
        key, folder, alt: JSON.stringify({ vi: String(meta.alt ?? '').trim().slice(0, 300) }), content_type: 'image/webp', size: bytes.length,
        width: dim.width, height: dim.height, created_at: iso(), created_by: actor.name, deleted_at: null,
      };
      await store().put(key, bytes, 'image/webp');
      try { await db.batch([repo.insertStmt(row), auditStmt(iso(), actor, 'media.upload', 'media', key)]); }
      catch (e) { await store().delete(key).catch(() => {}); throw e; }
      return view(row);
    },
    async setAlt(key: string, alt: unknown, actor: Actor) {
      await need(key);
      const a = Object.fromEntries(Object.keys((alt as object) ?? {}).filter(isKnownLang).map((l) => [l, String((alt as Record<string, unknown>)?.[l] ?? '').trim().slice(0, 300)]));
      await repo.setAlt(key, JSON.stringify(a));
      await audit.add(iso(), actor, 'media.alt', 'media', key);
      return view(await need(key));
    },
    async usage(key: string) {
      return (await entriesRepo(db).usingImage(key)).map((e) => {
        const k = kindOf(e.kind)!, d = JSON.parse(e.draft) as EntryData;
        return { id: e.id, kind: e.kind, kindLabel: k.label, title: k.singleton ? k.label : String(d.i18n.vi?.[k.titleField] ?? '') };
      });
    },
    async trash(key: string, actor: Actor) {
      await need(key);
      const used = await self.usage(key);
      if (used.length) throw new AppError(409, `Ảnh đang được dùng ở: ${used.map((u) => u.title || u.kindLabel).join(', ')}. Hãy thay ảnh ở đó trước khi xóa.`, 'in_use', used);
      await repo.setDeleted(key, iso());
      await audit.add(iso(), actor, 'media.trash', 'media', key);
    },
    async restore(key: string, actor: Actor) { await need(key); await repo.setDeleted(key, null); await audit.add(iso(), actor, 'media.restore', 'media', key); },
    async purge(key: string, actor: Actor) {
      const m = await need(key);
      if (!m.deleted_at) throw new AppError(409, 'Hãy đưa ảnh vào thùng rác trước.');
      if ((await self.usage(key)).length) throw new AppError(409, 'Ảnh đang được sử dụng, không thể xóa vĩnh viễn.', 'in_use');
      await store().delete(key);
      await repo.remove(key);
      await audit.add(iso(), actor, 'media.purge', 'media', key);
    },
    /** Đưa ảnh có sẵn trong kho vào thư viện. Chỉ đọc kho ảnh, không sửa hay xóa file. */
    async sync(actor: Actor | null) {
      let cursor: string | undefined, n = 0;
      do {
        const r = await store().list(cursor);
        const known = r.items.filter((o) => isMediaKey(o.key));
        await db.batch(known.map((o) => repo.insertStmt({
          key: o.key, folder: o.key.includes('/') ? o.key.split('/')[0]! : 'other', alt: '{}', content_type: o.contentType, size: o.size, width: null, height: null,
          created_at: o.uploadedAt ?? iso(), created_by: null, deleted_at: null,
        })));
        n += known.length;
        cursor = r.cursor;
      } while (cursor);
      await audit.add(iso(), actor, 'media.sync', 'media', '', `${n} ảnh trong kho`);
      return n;
    },
    stats: () => repo.stats(),
  };
  return self;
}
