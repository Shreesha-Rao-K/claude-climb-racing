import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getClientIp,
  getHeader,
  getIpLogStore,
  isRateLimited,
  isSameOriginRequest,
  readBoundedBody,
  sanitizePath,
  sanitizeText,
} from './_lib/ipLogStore.js';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST');
    res.end('Method Not Allowed');
    return;
  }

  if (!isSameOriginRequest(req)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  const ip = getClientIp(req.headers, req.socket?.remoteAddress);
  if (isRateLimited(ip)) {
    res.statusCode = 429;
    res.setHeader('Retry-After', '60');
    res.end('Too Many Requests');
    return;
  }

  const body = await readBoundedBody(req);
  if (!body.ok) {
    res.statusCode = body.status;
    res.end(body.status === 413 ? 'Payload Too Large' : 'Bad Request');
    return;
  }

  let path = '/';
  let referer = getHeader(req.headers, 'referer');

  if (body.text.trim()) {
    try {
      const parsed: unknown = JSON.parse(body.text);
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.path === 'string') {
          path = sanitizePath(obj.path);
        }
        if (typeof obj.referer === 'string' && obj.referer.trim()) {
          referer = sanitizeText(obj.referer, 250);
        }
      }
    } catch {
      // Tolerate non-JSON pings cleanly and keep default path '/'
    }
  }

  const country = getHeader(req.headers, 'x-vercel-ip-country') || '-';
  const region = getHeader(req.headers, 'x-vercel-ip-country-region') || '-';
  const userAgent = getHeader(req.headers, 'user-agent') || '-';

  getIpLogStore().add({
    ip,
    path,
    country,
    region,
    userAgent,
    referer,
  });

  res.statusCode = 204;
  res.end();
}
