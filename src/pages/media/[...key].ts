// Phục vụ ảnh trực tiếp từ kho ảnh khi không có tên miền ảnh riêng.
import type { APIRoute } from 'astro';
import { getDeps } from '#platform';
import { isMediaKey } from '../../core/util.ts';

export const GET: APIRoute = async ({ params }) => {
  const key = params.key ?? '';
  const media = getDeps().media;
  const obj = media && isMediaKey(key) ? await media.get(key) : null;
  if (!obj) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  return new Response(obj.body as BodyInit, { headers: { 'Content-Type': obj.contentType, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
};
