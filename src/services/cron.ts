import type { AppDeps } from '../core/types.ts';
import { authService } from './auth.ts';
import { contentService } from './content.ts';
import { syncLanguages } from './languages.ts';
import { newsService } from './news.ts';
import { statsService } from './stats.ts';
import { siteService } from './site.ts';
import { isSeeded, requireDb } from './system.ts';
import { auditRepo, metaRepo } from '../repositories/misc.ts';

/** Việc định kỳ: xuất bản bài hẹn giờ, lấy tin mới, dọn phiên hết hạn. */
export async function runScheduled(deps: AppDeps, what: 'all' | 'publish' = 'all') {
  const db = requireDb(deps);
  if (!(await isSeeded(db).catch(() => false))) return { skipped: true };
  await syncLanguages(db);
  const promoted = await contentService(deps).promoteDue();
  if (what === 'publish') return { promoted };
  // Tin báo chí đang tắt thì không đi lấy tin.
  const news = (await siteService(deps).load('vi')).settings.marketNews === true ? await newsService(deps).refresh() : [];
  await newsService(deps).purge();
  await authService(deps).purge();
  await statsService(deps).purge();
  await auditRepo(db).purge(new Date(+deps.now() - 730 * 86400_000).toISOString());
  await metaRepo(db).set('last_cron', deps.now().toISOString());
  return { promoted, news };
}
