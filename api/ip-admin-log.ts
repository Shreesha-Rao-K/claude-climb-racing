import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  LOGIN_RATE_LIMIT_WINDOW_MS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  applyAdminSecurityHeaders,
  clearFailedLogins,
  createSessionCookieValue,
  escapeHtml,
  getClientIp,
  getHeader,
  getIpLogStore,
  isLoginRateLimited,
  isRateLimited,
  isRequestAuthenticated,
  isSameOriginRequest,
  isSecureRequest,
  readBoundedBody,
  recordFailedLogin,
  sanitizeCsvCell,
  sanitizePath,
  sanitizeText,
  verifyAdminToken,
  type IpLogEntry,
} from './_lib/ipLogStore.js';

const BASE_STYLES = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    background: radial-gradient(circle at 20% 0%, #1b364d 0%, #0e1720 45%, #090f16 100%);
    color: #e6eef5;
    padding: 24px 16px;
  }
  .wrap { max-width: 1180px; margin: 0 auto; }
  .card {
    background: rgba(20, 30, 41, 0.94);
    border: 1px solid rgba(110, 175, 225, 0.28);
    border-radius: 12px;
    padding: 20px;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
  }
  .login-card { max-width: 440px; margin: 10vh auto; }
  h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: 0.04em; text-transform: uppercase; color: #f5fbff; }
  .sub { margin: 0 0 16px; color: #9db4c7; font-size: 13px; line-height: 1.45; }
  .banner {
    background: rgba(245, 166, 35, 0.14);
    border: 1px solid rgba(245, 166, 35, 0.45);
    color: #ffd685;
    border-radius: 8px;
    padding: 10px 12px;
    font-size: 13px;
    margin: 12px 0 16px;
    line-height: 1.4;
  }
  .banner-ok {
    background: rgba(46, 178, 76, 0.14);
    border: 1px solid rgba(99, 220, 93, 0.45);
    color: #9bf396;
  }
  .err {
    background: rgba(235, 64, 52, 0.16);
    border: 1px solid rgba(235, 64, 52, 0.55);
    color: #ffb3ad;
    border-radius: 8px;
    padding: 9px 12px;
    font-size: 13px;
    margin-bottom: 12px;
  }
  label { display: block; font-size: 12px; color: #a7bfd3; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.06em; }
  input[type="password"] {
    width: 100%;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid rgba(130, 175, 215, 0.35);
    background: #0c141d;
    color: #f4f8fc;
    font-size: 14px;
    margin-bottom: 12px;
  }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .actions form { margin: 0; }
  .btn {
    display: inline-flex;
    align-items: center;
    padding: 8px 13px;
    border-radius: 8px;
    border: 1px solid rgba(145, 190, 225, 0.35);
    background: #1f3346;
    color: #f0f6fc;
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn:hover { background: #29435c; }
  .btn-primary { background: #2f9e36; border-color: #63dc5d; color: #fff; }
  .btn-primary:hover { background: #36b33e; }
  .btn-danger { background: #8f2424; border-color: #e05a52; color: #fff; }
  .btn-danger:hover { background: #a82c2c; }
  .table-wrap { overflow-x: auto; border: 1px solid rgba(120, 165, 205, 0.22); border-radius: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid rgba(120, 165, 205, 0.14); vertical-align: top; }
  th { background: #101b26; color: #8fd3ff; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; position: sticky; top: 0; }
  tr:hover td { background: rgba(65, 130, 185, 0.08); }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: nowrap; }
  .ua { max-width: 340px; word-break: break-word; color: #c4d5e3; }
  .empty { text-align: center; padding: 28px; color: #8da5b9; }
`;

function renderShell(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(title)}</title>
  <style>${BASE_STYLES}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

function renderUnconfiguredPage(): string {
  return renderShell(
    'IP Admin Log — Setup Required',
    `<div class="card login-card">
      <h1>Admin Log Disabled</h1>
      <p class="sub">Access to <code>/ip-admin-log</code> fails closed until <code>ADMIN_LOG_TOKEN</code> is configured in your environment.</p>
      <div class="banner">
        Set <code>ADMIN_LOG_TOKEN</code> in <strong>Vercel → Project Settings → Environment Variables</strong> (or <code>.env.local</code> for local dev), then redeploy or restart the server.
      </div>
      <a class="btn" href="/">Back to Game</a>
    </div>`
  );
}

function renderLoginPage(errorMsg = ''): string {
  const errBlock = errorMsg ? `<div class="err">${escapeHtml(errorMsg)}</div>` : '';
  return renderShell(
    'IP Admin Log — Sign In',
    `<div class="card login-card">
      <h1>IP Admin Log</h1>
      <p class="sub">Claude Climb Racing · Protected visitor log viewer</p>
      ${errBlock}
      <form method="POST" action="/ip-admin-log">
        <input type="hidden" name="action" value="login" />
        <label for="token">Admin Log Token</label>
        <input id="token" name="token" type="password" autocomplete="current-password" required />
        <div class="row">
          <button type="submit" class="btn btn-primary">Unlock Logs</button>
          <a class="btn" href="/">Back to Game</a>
        </div>
      </form>
    </div>`
  );
}

function renderDashboard(entries: IpLogEntry[], mode: 'memory' | 'file' | 'kv'): string {
  const bannerClass = mode === 'kv' ? 'banner banner-ok' : 'banner';
  const bannerText =
    mode === 'kv'
      ? 'Persistent Redis / Vercel KV storage active — logs persist across phones, PCs, regions, and cold starts (max 1,000 entries, 30-day TTL).'
      : mode === 'memory'
        ? 'In-memory mode (single Vercel function) — shared while warm, resets on cold starts/regions. Add free Upstash Redis (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN or Vercel KV) for permanent cross-instance logs.'
        : 'Local dev file mode (.local/ip-admin-log.json, gitignored, max 1,000 entries, 30-day TTL).';

  const rowsHtml =
    entries.length === 0
      ? `<tr><td colspan="6" class="empty">No visit entries recorded yet.</td></tr>`
      : entries
          .map(
            (e) => `<tr>
              <td class="mono">${escapeHtml(e.timestamp)}</td>
              <td class="mono">${escapeHtml(e.ip)}</td>
              <td>${escapeHtml(e.country)} / ${escapeHtml(e.region)}</td>
              <td class="mono">${escapeHtml(e.path)}</td>
              <td class="ua">${escapeHtml(e.userAgent)}</td>
              <td class="ua">${escapeHtml(e.referer)}</td>
            </tr>`
          )
          .join('');

  return renderShell(
    'IP Admin Log — Claude Climb Racing',
    `<div class="wrap">
      <div class="card">
        <div class="row">
          <div>
            <h1>IP Admin Log</h1>
            <p class="sub">Showing <strong>${entries.length}</strong> recent visit${entries.length === 1 ? '' : 's'} (newest first).</p>
          </div>
          <div class="actions">
            <a class="btn" href="/ip-admin-log">Refresh</a>
            <a class="btn" href="/ip-admin-log?format=json">Export JSON</a>
            <a class="btn" href="/ip-admin-log?format=csv">Export CSV</a>
            <form method="POST" action="/ip-admin-log">
              <input type="hidden" name="action" value="clear" />
              <button type="submit" class="btn btn-danger">Clear Logs</button>
            </form>
            <form method="POST" action="/ip-admin-log">
              <input type="hidden" name="action" value="logout" />
              <button type="submit" class="btn">Sign Out</button>
            </form>
          </div>
        </div>
        <div class="${bannerClass}">${escapeHtml(bannerText)}</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp (UTC)</th>
                <th>IP Address</th>
                <th>Geo</th>
                <th>Path</th>
                <th>User-Agent</th>
                <th>Referer</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    </div>`
  );
}

function toCsv(entries: IpLogEntry[]): string {
  const header = ['timestamp', 'ip', 'country', 'region', 'path', 'userAgent', 'referer']
    .map(sanitizeCsvCell)
    .join(',');
  const lines = entries.map((e) =>
    [e.timestamp, e.ip, e.country, e.region, e.path, e.userAgent, e.referer]
      .map(sanitizeCsvCell)
      .join(',')
  );
  return [header, ...lines].join('\r\n');
}

function parseActionPayload(
  rawText: string,
  contentType: string,
  preParsedObj?: Record<string, unknown>
): Record<string, string> {
  const out: Record<string, string> = {};
  if (preParsedObj) {
    for (const [k, v] of Object.entries(preParsedObj)) {
      if (typeof v === 'string' && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
        out[k] = v;
      }
    }
    return out;
  }
  const trimmed = rawText.trim();
  if (!trimmed) return out;
  if (contentType.toLowerCase().includes('application/json') || trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === 'string' && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
            out[k] = v;
          }
        }
      }
    } catch {
      return out;
    }
    return out;
  }

  const params = new URLSearchParams(trimmed);
  params.forEach((v, k) => {
    if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
      out[k] = v;
    }
  });
  return out;
}

function buildCookieHeader(value: string, maxAgeSeconds: number, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${value}`,
    'Path=/ip-admin-log',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function getFormatQuery(req: IncomingMessage): string {
  const rawUrl = req.url ?? '/';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    return (parsed.searchParams.get('format') ?? '').toLowerCase();
  } catch {
    return '';
  }
}

function isLogVisitRoute(req: IncomingMessage): boolean {
  const rawUrl = req.url ?? '/';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    return (
      parsed.pathname === '/api/log-visit' ||
      parsed.searchParams.get('__log_visit') === '1'
    );
  } catch {
    return rawUrl.startsWith('/api/log-visit') || rawUrl.includes('__log_visit=1');
  }
}

export async function handleLogVisit(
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

  if (body.parsedBody) {
    if (typeof body.parsedBody.path === 'string') {
      path = sanitizePath(body.parsedBody.path);
    }
    if (typeof body.parsedBody.referer === 'string' && body.parsedBody.referer.trim()) {
      referer = sanitizeText(body.parsedBody.referer, 250);
    }
  } else if (body.text.trim()) {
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

  const store = getIpLogStore();
  const payload = { ip, path, country, region, userAgent, referer };
  if (store.addAsync) {
    await store.addAsync(payload);
  } else {
    store.add(payload);
  }

  res.statusCode = 204;
  res.end();
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  // Single serverless function serves BOTH /api/log-visit (via rewrite) and /ip-admin-log
  // so in-memory logs are shared between visit logging and the admin dashboard while warm.
  if (isLogVisitRoute(req)) {
    await handleLogVisit(req, res);
    return;
  }

  const envToken = process.env.ADMIN_LOG_TOKEN?.trim() ?? '';
  if (!envToken) {
    applyAdminSecurityHeaders(res, true);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(renderUnconfiguredPage());
    return;
  }

  const store = getIpLogStore();

  if (req.method === 'POST') {
    applyAdminSecurityHeaders(res, true);
    if (!isSameOriginRequest(req)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Forbidden');
      return;
    }
    const body = await readBoundedBody(req);
    if (!body.ok) {
      res.statusCode = body.status;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(body.status === 413 ? 'Payload Too Large' : 'Bad Request');
      return;
    }

    const contentType = getHeader(req.headers, 'content-type');
    const fields = parseActionPayload(body.text, contentType, body.parsedBody);
    const action = fields.action || 'login';
    const secure = isSecureRequest(req);

    if (action === 'logout') {
      res.setHeader('Set-Cookie', buildCookieHeader('', 0, secure));
      res.statusCode = 303;
      res.setHeader('Location', '/ip-admin-log');
      res.end();
      return;
    }

    if (action === 'clear') {
      if (!isRequestAuthenticated(req, envToken)) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }
      if (store.clearAsync) {
        await store.clearAsync();
      } else {
        store.clear();
      }
      if (contentType.toLowerCase().includes('application/json')) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: true, count: 0 }));
        return;
      }
      res.statusCode = 303;
      res.setHeader('Location', '/ip-admin-log');
      res.end();
      return;
    }

    // Login action (per-IP failed-attempt rate limit prevents brute force)
    const clientIp = getClientIp(req.headers, req.socket?.remoteAddress);
    if (isLoginRateLimited(clientIp)) {
      res.statusCode = 429;
      res.setHeader('Retry-After', String(Math.ceil(LOGIN_RATE_LIMIT_WINDOW_MS / 1000)));
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(renderLoginPage('Too many failed attempts. Try again later.'));
      return;
    }

    const tokenCandidate = fields.token ?? '';
    if (!verifyAdminToken(tokenCandidate, envToken)) {
      recordFailedLogin(clientIp);
      res.statusCode = 401;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(renderLoginPage('Invalid admin token.'));
      return;
    }

    clearFailedLogins(clientIp);
    const cookieVal = createSessionCookieValue(envToken);
    res.setHeader(
      'Set-Cookie',
      buildCookieHeader(cookieVal, Math.floor(SESSION_TTL_MS / 1000), secure)
    );
    res.statusCode = 303;
    res.setHeader('Location', '/ip-admin-log');
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    applyAdminSecurityHeaders(res, false);
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, POST');
    res.end('Method Not Allowed');
    return;
  }

  const format = getFormatQuery(req);
  const authed = isRequestAuthenticated(req, envToken);

  if (!authed) {
    if (format === 'json' || format === 'csv') {
      applyAdminSecurityHeaders(res, false);
      res.statusCode = 401;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    applyAdminSecurityHeaders(res, true);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(renderLoginPage());
    return;
  }

  const entries = store.listAsync ? await store.listAsync() : store.list();

  if (format === 'json') {
    applyAdminSecurityHeaders(res, false);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        mode: store.mode,
        ephemeral: store.ephemeral,
        count: entries.length,
        entries,
      })
    );
    return;
  }

  if (format === 'csv') {
    applyAdminSecurityHeaders(res, false);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ip-admin-log.csv"');
    res.end(toCsv(entries));
    return;
  }

  applyAdminSecurityHeaders(res, true);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(renderDashboard(entries, store.mode));
}
