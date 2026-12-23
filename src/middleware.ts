import { defineMiddleware } from 'astro:middleware';
import { getDeps } from '#platform';
import { authService } from './services/auth.ts';
import { readSessionToken } from './api/handler.ts';
import { isRetiredLang, isVisibleLang } from './core/languages.ts';
import { syncLanguages } from './services/languages.ts';
import { PUBLIC_CSP } from './core/csp.ts';

const ADMIN_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { url, request } = ctx;
  const deps = getDeps();
  const site = deps.config.siteUrl ? new URL(deps.config.siteUrl) : null;
  if (site && url.hostname === `www.${site.hostname}`) return ctx.redirect(site.origin + url.pathname + url.search, 301);

  const p = url.pathname;
  const isApi = p.startsWith('/api/'), isMedia = p.startsWith('/media/');
  if (request.method === 'GET' && !isApi && !isMedia && !p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p) && !p.startsWith('//')) return ctx.redirect(`${p}/${url.search}`, 301);

  if (!isApi && !isMedia && !p.startsWith('/admin')) await syncLanguages(deps.db);

  // Xem trước bản nháp: phải có phiên đăng nhập còn hạn, không dựa vào tham số trên URL.
  ctx.locals.preview = false;
  if (!isApi && !isMedia && url.searchParams.get('preview') === '1' && deps.db) {
    const secure = url.protocol === 'https:' || deps.config.siteUrl.startsWith('https://');
    const token = readSessionToken(request, secure);
    const s = token ? await authService(deps).authenticate(token).catch(() => null) : null;
    ctx.locals.preview = !!s && !s.user.must_change_password;
  }
  ctx.locals.themePreview = ctx.locals.preview ? url.searchParams.get('theme') : null;

  // Ngôn ngữ đã ẩn hoặc đã bỏ: đưa khách về trang tiếng Việt tương ứng.
  const [, seg, section] = p.split('/');
  if (!isApi && isRetiredLang(seg) && !isVisibleLang(seg, ctx.locals.preview)) return ctx.redirect(`/vi/${['products', 'services', 'news', 'privacy', 'complaints'].includes(section ?? '') ? `${section}/` : ''}`, 302);

  const res = await next();
  const h = res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (url.protocol === 'https:') h.set('Strict-Transport-Security', 'max-age=31536000');
  if (p.startsWith('/admin')) {
    h.set('Content-Security-Policy', ADMIN_CSP);
    h.set('Cache-Control', 'no-store, private');
    h.set('X-Robots-Tag', 'noindex, nofollow');
    h.set('X-Frame-Options', 'DENY');
  } else if (!isApi && !isMedia) {
    h.set('Content-Security-Policy', PUBLIC_CSP);
    if (ctx.locals.preview) { h.set('Cache-Control', 'no-store, private'); h.set('X-Robots-Tag', 'noindex, nofollow'); }
    else if (!h.has('Cache-Control')) h.set('Cache-Control', 'public, max-age=0, must-revalidate');
    if (deps.config.isPreviewDeployment) h.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return res;
});
