import type { AppConfig, Migration, NewsSnapshot } from '../core/types.ts';
import news from '../news.json';

export const newsSnapshot = news as NewsSnapshot;
const files = import.meta.glob('../../migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
export const migrations: Migration[] = Object.entries(files).map(([p, sql]) => ({ name: p.split('/').pop()!, sql })).sort((a, b) => a.name.localeCompare(b.name));

export function readConfig(target: AppConfig['target'], env: Record<string, string | undefined>, defaults: { mediaBaseUrl: string; rounds: number }): AppConfig {
  const rounds = Number(env.PASSWORD_ROUNDS || defaults.rounds);
  return {
    target,
    siteUrl: (env.SITE_URL ?? '').replace(/\/$/, ''),
    mediaBaseUrl: (env.MEDIA_PUBLIC_URL || defaults.mediaBaseUrl).replace(/\/$/, ''),
    cmsToken: env.CMS_TOKEN,
    gtmId: /^GTM-[A-Z0-9]+$/.test(env.GTM_ID ?? '') ? env.GTM_ID! : 'GTM-PS5JGD2H',
    passwordRounds: Number.isInteger(rounds) && rounds >= 1 && rounds <= 20 ? rounds : defaults.rounds,
    isPreviewDeployment: env.PREVIEW_DEPLOYMENT === '1',
    version: __APP_VERSION__,
  };
}
