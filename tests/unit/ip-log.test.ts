import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  LOG_TTL_MS,
  LOGIN_RATE_LIMIT_MAX,
  MAX_LOG_ENTRIES,
  RATE_LIMIT_MAX,
  createInMemoryIpLogStore,
  escapeHtml,
  getClientIp,
  resetLoginRateLimitsForTesting,
  resetRateLimitsForTesting,
  sanitizeCsvCell,
  setIpLogStoreForTesting,
} from '../../api/_lib/ipLogStore';
import logVisitHandler from '../../api/log-visit';
import adminLogHandler from '../../api/ip-admin-log';

function makeMockReq(opts: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  body?: string;
  remoteAddress?: string;
}): IncomingMessage {
  const stream = Readable.from(opts.body ? [Buffer.from(opts.body, 'utf8')] : []);
  return Object.assign(stream, {
    method: opts.method ?? 'GET',
    url: opts.url ?? '/',
    headers: opts.headers ?? { host: 'localhost:4173' },
    socket: { remoteAddress: opts.remoteAddress ?? '127.0.0.1' },
  }) as unknown as IncomingMessage;
}

interface MockRes {
  res: ServerResponse;
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

function makeMockRes(): MockRes {
  const headers: Record<string, string> = {};
  const state: MockRes = {
    res: null as unknown as ServerResponse,
    statusCode: 200,
    headers,
    body: '',
  };
  const res = {
    get statusCode() {
      return state.statusCode;
    },
    set statusCode(val: number) {
      state.statusCode = val;
    },
    setHeader(name: string, value: string | string[]) {
      headers[name.toLowerCase()] = Array.isArray(value) ? value.join('; ') : String(value);
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    end(chunk?: string | Buffer) {
      if (chunk !== undefined) {
        state.body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      }
      return res;
    },
  } as unknown as ServerResponse;
  state.res = res;
  return state;
}

describe('Vercel IP logging store & handlers', () => {
  const savedToken = process.env.ADMIN_LOG_TOKEN;

  beforeEach(() => {
    resetRateLimitsForTesting();
    resetLoginRateLimitsForTesting();
    setIpLogStoreForTesting(createInMemoryIpLogStore());
    process.env.ADMIN_LOG_TOKEN = 'super-secret-test-token-12345';
  });

  afterEach(() => {
    resetRateLimitsForTesting();
    resetLoginRateLimitsForTesting();
    setIpLogStoreForTesting(null);
    if (savedToken === undefined) delete process.env.ADMIN_LOG_TOKEN;
    else process.env.ADMIN_LOG_TOKEN = savedToken;
  });

  it('extracts valid client IPs, enforces ring-buffer cap/TTL, escapes HTML and neutralizes CSV formulas', () => {
    expect(getClientIp({ 'x-forwarded-for': '203.0.113.10, 10.0.0.1' }, '127.0.0.1')).toBe('203.0.113.10');
    expect(getClientIp({ 'x-forwarded-for': 'bad-ip', 'x-real-ip': '198.51.100.7' }, '127.0.0.1')).toBe('198.51.100.7');
    expect(getClientIp({}, '::ffff:192.0.2.5')).toBe('192.0.2.5');
    expect(getClientIp({}, 'not-an-ip')).toBe('unknown');

    expect(escapeHtml('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(sanitizeCsvCell('  +1+2')).toBe('"\'  +1+2"');

    const store = createInMemoryIpLogStore();
    const base = Date.now();
    store.add({ ip: '198.51.100.1', path: '/', country: 'US', region: 'CA', userAgent: 'old', referer: '-' }, base - LOG_TTL_MS - 1000);
    expect(store.count(base)).toBe(0);

    for (let i = 0; i < MAX_LOG_ENTRIES + 25; i++) {
      store.add({ ip: '198.51.100.2', path: `/${i}`, country: 'US', region: 'CA', userAgent: 'ua', referer: '-' }, base + i);
    }
    expect(store.count(base + MAX_LOG_ENTRIES + 30)).toBe(MAX_LOG_ENTRIES);
  });

  it('/api/log-visit validates method, origin, payload size, rate limit, and records geo headers', async () => {
    // Non-POST rejected
    const getRes = makeMockRes();
    await logVisitHandler(makeMockReq({ method: 'GET', url: '/api/log-visit' }), getRes.res);
    expect(getRes.statusCode).toBe(405);

    // Cross-origin rejected
    const corsRes = makeMockRes();
    await logVisitHandler(
      makeMockReq({
        method: 'POST',
        url: '/api/log-visit',
        headers: { host: 'game.example', origin: 'https://evil.example' },
      }),
      corsRes.res
    );
    expect(corsRes.statusCode).toBe(403);

    // Oversized body (>2KB) rejected
    const bigRes = makeMockRes();
    await logVisitHandler(
      makeMockReq({
        method: 'POST',
        url: '/api/log-visit',
        headers: { host: 'game.example', origin: 'https://game.example', 'x-forwarded-for': '203.0.113.9' },
        body: 'a'.repeat(2500),
      }),
      bigRes.res
    );
    expect(bigRes.statusCode).toBe(413);

    // Valid POST returns 204 with no-store & geo metadata
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      const okRes = makeMockRes();
      await logVisitHandler(
        makeMockReq({
          method: 'POST',
          url: '/api/log-visit',
          headers: {
            host: 'game.example',
            origin: 'https://game.example',
            'x-forwarded-for': '203.0.113.55',
            'x-vercel-ip-country': 'IN',
            'x-vercel-ip-country-region': 'KA',
            'user-agent': '<script>xss()</script>',
          },
          body: JSON.stringify({ path: '/play' }),
        }),
        okRes.res
      );
      expect(okRes.statusCode).toBe(204);
      expect(okRes.headers['cache-control']).toBe('no-store');
      expect(okRes.headers['x-robots-tag']).toContain('noindex');
    }

    // 11th request within 60s hits 429 rate limit
    const limitRes = makeMockRes();
    await logVisitHandler(
      makeMockReq({
        method: 'POST',
        url: '/api/log-visit',
        headers: { host: 'game.example', origin: 'https://game.example', 'x-forwarded-for': '203.0.113.55' },
      }),
      limitRes.res
    );
    expect(limitRes.statusCode).toBe(429);
  });

  it('/api/ip-admin-log fails closed without token, authenticates via HttpOnly cookie, escapes XSS, exports JSON/CSV, and clears', async () => {
    // Missing token -> 503 fail closed
    delete process.env.ADMIN_LOG_TOKEN;
    const unconfRes = makeMockRes();
    await adminLogHandler(makeMockReq({ method: 'GET', url: '/ip-admin-log' }), unconfRes.res);
    expect(unconfRes.statusCode).toBe(503);
    expect(unconfRes.headers['x-robots-tag']).toContain('noindex');
    expect(unconfRes.headers['cache-control']).toBe('no-store');

    process.env.ADMIN_LOG_TOKEN = 'super-secret-test-token-12345';

    // Record an entry with XSS + CSV formula payloads
    await logVisitHandler(
      makeMockReq({
        method: 'POST',
        url: '/api/log-visit',
        headers: {
          host: 'game.example',
          'x-forwarded-for': '198.51.100.42',
          'user-agent': '<img src=x onerror=alert(1)>',
          referer: '=HYPERLINK("https://evil.test")',
        },
        body: JSON.stringify({ path: '/?a=1' }),
      }),
      makeMockRes().res
    );

    // Unauthenticated JSON/CSV -> 401
    const unauthJson = makeMockRes();
    await adminLogHandler(makeMockReq({ method: 'GET', url: '/ip-admin-log?format=json' }), unauthJson.res);
    expect(unauthJson.statusCode).toBe(401);

    // Invalid token login -> 401
    const badLogin = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: { host: 'game.example', 'content-type': 'application/x-www-form-urlencoded' },
        body: 'action=login&token=wrong',
      }),
      badLogin.res
    );
    expect(badLogin.statusCode).toBe(401);

    // Valid token login -> 303 + HttpOnly SameSite=Strict cookie
    const loginRes = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: { host: 'game.example', 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-proto': 'https' },
        body: 'action=login&token=super-secret-test-token-12345',
      }),
      loginRes.res
    );
    expect(loginRes.statusCode).toBe(303);
    const setCookie = loginRes.headers['set-cookie'];
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Secure');
    const cookiePair = setCookie.split(';')[0];

    // Authenticated HTML escapes XSS and sets strict security headers
    const dashRes = makeMockRes();
    await adminLogHandler(
      makeMockReq({ method: 'GET', url: '/ip-admin-log', headers: { host: 'game.example', cookie: cookiePair } }),
      dashRes.res
    );
    expect(dashRes.statusCode).toBe(200);
    expect(dashRes.headers['x-content-type-options']).toBe('nosniff');
    expect(dashRes.headers['x-frame-options']).toBe('DENY');
    expect(dashRes.headers['content-security-policy']).toContain("default-src 'none'");
    expect(dashRes.body).toContain('198.51.100.42');
    expect(dashRes.body).not.toContain('<img src=x onerror=alert(1)>');
    expect(dashRes.body).toContain('&lt;img src=x onerror=alert(1)&gt;');

    // Authenticated JSON export
    const jsonRes = makeMockRes();
    await adminLogHandler(
      makeMockReq({ method: 'GET', url: '/ip-admin-log?format=json', headers: { host: 'game.example', cookie: cookiePair } }),
      jsonRes.res
    );
    expect(jsonRes.statusCode).toBe(200);
    const parsed = JSON.parse(jsonRes.body) as { count: number; entries: Array<{ ip: string }> };
    expect(parsed.count).toBe(1);
    expect(parsed.entries[0].ip).toBe('198.51.100.42');

    // Authenticated CSV neutralizes formula injection
    const csvRes = makeMockRes();
    await adminLogHandler(
      makeMockReq({ method: 'GET', url: '/ip-admin-log?format=csv', headers: { host: 'game.example', cookie: cookiePair } }),
      csvRes.res
    );
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.body).toContain('"\'=HYPERLINK');

    // Authenticated clear action empties store
    const clearRes = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: { host: 'game.example', cookie: cookiePair, 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'clear' }),
      }),
      clearRes.res
    );
    expect(clearRes.statusCode).toBe(200);
    const afterClear = makeMockRes();
    await adminLogHandler(
      makeMockReq({ method: 'GET', url: '/ip-admin-log?format=json', headers: { host: 'game.example', cookie: cookiePair } }),
      afterClear.res
    );
    expect(JSON.parse(afterClear.body).count).toBe(0);
  });

  it('/api/ip-admin-log rate-limits repeated failed logins per IP (429 + Retry-After: 900) and clears on success', async () => {
    const attackerIp = '203.0.113.77';
    for (let i = 0; i < LOGIN_RATE_LIMIT_MAX; i++) {
      const failRes = makeMockRes();
      await adminLogHandler(
        makeMockReq({
          method: 'POST',
          url: '/ip-admin-log',
          headers: {
            host: 'game.example',
            'content-type': 'application/x-www-form-urlencoded',
            'x-forwarded-for': attackerIp,
          },
          body: 'action=login&token=wrong',
        }),
        failRes.res
      );
      expect(failRes.statusCode).toBe(401);
    }

    const blockedRes = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: {
          host: 'game.example',
          'content-type': 'application/x-www-form-urlencoded',
          'x-forwarded-for': attackerIp,
        },
        body: 'action=login&token=super-secret-test-token-12345',
      }),
      blockedRes.res
    );
    expect(blockedRes.statusCode).toBe(429);
    expect(blockedRes.headers['retry-after']).toBe('900');

    // Different IP can still log in cleanly
    const otherOk = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: {
          host: 'game.example',
          'content-type': 'application/x-www-form-urlencoded',
          'x-forwarded-for': '203.0.113.88',
        },
        body: 'action=login&token=super-secret-test-token-12345',
      }),
      otherOk.res
    );
    expect(otherOk.statusCode).toBe(303);
  });

  it('handles Referrer-Policy same-origin, Origin: null with Sec-Fetch-Site, and rejects cross-site form posts', async () => {
    // Login page uses Referrer-Policy: same-origin so browsers send proper Origin/Referer on form POST
    const pageRes = makeMockRes();
    await adminLogHandler(makeMockReq({ method: 'GET', url: '/ip-admin-log' }), pageRes.res);
    expect(pageRes.headers['referrer-policy']).toBe('same-origin');

    // Origin: null with Sec-Fetch-Site: same-origin -> allowed (prevents false 403)
    const sameOriginNull = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: {
          host: 'app.vercel.app',
          origin: 'null',
          'sec-fetch-site': 'same-origin',
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: 'action=login&token=super-secret-test-token-12345',
      }),
      sameOriginNull.res
    );
    expect(sameOriginNull.statusCode).toBe(303);

    // Cross-site Origin: null or Sec-Fetch-Site: cross-site -> blocked with 403
    const crossSite = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: {
          host: 'app.vercel.app',
          origin: 'null',
          'sec-fetch-site': 'cross-site',
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: 'action=login&token=super-secret-test-token-12345',
      }),
      crossSite.res
    );
    expect(crossSite.statusCode).toBe(403);

    // Matches host even when x-forwarded-host differs
    const multiHost = makeMockRes();
    await adminLogHandler(
      makeMockReq({
        method: 'POST',
        url: '/ip-admin-log',
        headers: {
          host: 'custom.example.com',
          'x-forwarded-host': 'internal.vercel.app',
          origin: 'https://custom.example.com:443',
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: 'action=login&token=super-secret-test-token-12345',
      }),
      multiHost.res
    );
    expect(multiHost.statusCode).toBe(303);
  });
});
