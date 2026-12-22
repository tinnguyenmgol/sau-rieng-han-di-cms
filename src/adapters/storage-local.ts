import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { MediaStorage, StoredObject } from '../core/types.ts';
import { isMediaKey } from '../core/util.ts';

const type = (k: string) => (k.endsWith('.webp') ? 'image/webp' : k.endsWith('.png') ? 'image/png' : 'image/jpeg');

export function localStorageAdapter(dir: string): MediaStorage {
  const root = resolve(dir);
  const file = (key: string) => {
    const p = resolve(root, key);
    if (!isMediaKey(key) || !p.startsWith(root + sep)) throw new Error('Khóa ảnh không hợp lệ');
    return p;
  };
  return {
    name: 'Ổ đĩa local',
    async put(key, body) {
      const p = file(key);
      await mkdir(dirname(p), { recursive: true });
      const tmp = `${p}.${crypto.randomUUID()}.tmp`;
      await writeFile(tmp, body);
      await rename(tmp, p);
    },
    async get(key) {
      try { const body = new Uint8Array(await readFile(file(key))); return { body, contentType: type(key), size: body.length }; }
      catch { return null; }
    },
    async delete(key) { await rm(file(key), { force: true }); },
    async list() {
      const items: StoredObject[] = [];
      for (const e of await readdir(root, { recursive: true, withFileTypes: true }).catch(() => [])) {
        if (!e.isFile()) continue;
        const p = join(e.parentPath, e.name);
        const key = relative(root, p).split(sep).join('/');
        if (!isMediaKey(key)) continue;
        const s = await stat(p);
        items.push({ key, size: s.size, contentType: type(key), uploadedAt: s.mtime.toISOString() });
      }
      return { items: items.sort((a, b) => a.key.localeCompare(b.key)) };
    },
  };
}
