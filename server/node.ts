// Máy chủ Node: cập nhật lược đồ, chạy website và lịch lấy tin. Dùng cho VPS và Docker.
import { nodeDeps } from './deps.ts';
import { migrate } from '../src/services/system.ts';
import { runScheduled } from '../src/services/cron.ts';

const deps = nodeDeps();
const applied = await migrate(deps);
if (applied.length) console.log(`Đã cập nhật cơ sở dữ liệu: ${applied.join(', ')}`);
// Website đã build dùng lại đúng kết nối này.
(globalThis as unknown as { __handiDeps: unknown }).__handiDeps = deps;
process.env.HOST ??= '0.0.0.0';
process.env.PORT ??= '8080';
// @ts-ignore: sinh ra khi chạy `npm run build:node`
await import('../dist-node/server/entry.mjs');

const safe = (what: 'all' | 'publish') => runScheduled(deps, what).then((r) => { if (what === 'all') console.log('CMS cron', JSON.stringify(r)); }).catch((e) => console.error('CMS cron lỗi', e));
setInterval(() => void safe('publish'), 60_000).unref();
const hours = Number(process.env.NEWS_INTERVAL_HOURS ?? 12);
if (hours > 0) { setTimeout(() => void safe('all'), 20_000).unref(); setInterval(() => void safe('all'), hours * 3600_000).unref(); }
