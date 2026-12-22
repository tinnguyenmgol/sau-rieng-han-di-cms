import type { APIRoute } from 'astro';
import { getDeps } from '#platform';

export const GET: APIRoute = ({ url }) => {
  const c = getDeps().config;
  const body = c.isPreviewDeployment ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /admin/\nDisallow: /api/\nSitemap: ${c.siteUrl || url.origin}/sitemap.xml\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};
