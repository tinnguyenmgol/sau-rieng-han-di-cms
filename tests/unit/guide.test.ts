import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { KINDS } from '../../src/core/schema.ts';
import { GROUP_GUIDE, GUIDE } from '../../src/admin/guide-data.ts';

const code = ['content', 'media', 'system', 'theme', 'ai', 'languages', 'fields', 'main', 'stats'].map((f) => readFileSync(`src/admin/${f}.tsx`, 'utf8')).join('\n') + readFileSync('src/core/schema.ts', 'utf8');
describe('hướng dẫn trong trang quản trị', () => {
  it('mỗi nhóm trường có hướng dẫn, không thừa', () => expect(Object.keys(GROUP_GUIDE).sort()).toEqual(KINDS.flatMap((k) => k.groups.map((g) => `${k.kind}/${g.id}`)).sort()));
  it('mỗi loại nội dung và mỗi mục trong menu có hướng dẫn', () => {
    const ids = GUIDE.map((s) => s.id), links = GUIDE.map((s) => s.href);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of KINDS) expect(ids).toContain(k.kind);
    for (const [, h] of code.matchAll(/\['(#\/[\w/]*)', '/g)) if (h !== '#/guide') expect(links).toContain(h);
    for (const [, id] of code.matchAll(/<GuideButton id="(\w+)"/g)) expect(ids).toContain(id);
  });
  it('dấu ** luôn đủ cặp', () => { for (const t of [...Object.values(GROUP_GUIDE).flat(), ...GUIDE.flatMap((s) => [s.intro, ...s.parts.flatMap((p) => [...(p.steps ?? []), ...(p.notes ?? [])])])]) expect(t.split('**').length % 2, t).toBe(1); });
});
