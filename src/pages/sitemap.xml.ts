import type { APIRoute } from 'astro';
import { getDeps } from '#platform';
import { siteService } from '../services/site.ts';
import { HREFLANG } from '../i18n/ui.ts';
import type { Lang } from '../core/types.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const GET: APIRoute = async ({ url }) => {
  const deps = getDeps();
  const pages = await siteService({ ...deps, config: { ...deps.config, siteUrl: deps.config.siteUrl || url.origin } }).sitemap();
  const body = pages.map((p) => `<url><loc>${esc(p.loc)}</loc>${p.lastmod ? `<lastmod>${p.lastmod.slice(0, 10)}</lastmod>` : ''}${
    Object.entries(p.alternates).map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${HREFLANG[l as Lang]}" href="${esc(h)}"/>`).join('')}</url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${body}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
};
