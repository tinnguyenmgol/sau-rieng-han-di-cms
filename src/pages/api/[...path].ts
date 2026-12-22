import type { APIRoute } from 'astro';
import { clientIp, getDeps } from '#platform';
import { handleApi } from '../../api/handler.ts';

export const ALL: APIRoute = ({ request, clientAddress }) =>
  handleApi(request, getDeps(), { ip: clientIp(request, clientAddress), userAgent: request.headers.get('user-agent') ?? '' });
