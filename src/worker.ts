import { handle } from '@astrojs/cloudflare/handler';
import { getDeps } from '#platform';
import { runScheduled } from './services/cron.ts';

export default {
  fetch: handle,
  async scheduled(_event: unknown, _env: unknown, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(runScheduled(getDeps()).then((r) => console.log('CMS cron', JSON.stringify(r))));
  },
};
