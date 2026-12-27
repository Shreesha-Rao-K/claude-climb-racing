import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';

export interface IpLogEntry {
  id: string;
  ip: string;
  timestamp: string;
  path: string;
  country: string;
  region: string;
  userAgent: string;
  referer: string;
}

export interface IpLogStore {
  readonly mode: 'memory' | 'file';
  readonly ephemeral: boolean;
  add(entry: Omit<IpLogEntry, 'id' | 'timestamp'>, nowMs?: number): IpLogEntry;
  list(nowMs?: number): IpLogEntry[];
  clear(): void;
  count(nowMs?: number): number;
}

export const MAX_LOG_ENTRIES = 1000;
export const LOG_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const RATE_LIMIT_MAX = 10;
export const RATE_LIMIT_WINDOW_MS = 60 * 1000;
export const LOGIN_RATE_LIMIT_MAX = 10;
export const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const MAX_BODY_BYTES = 2048;
export const SESSION_COOKIE_NAME = 'ccr_admin_session';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const LOCAL_LOG_FILE = resolve(process.cwd(), '.local', 'ip-admin-log.json');
const IP_VALID_RE = /^[a-fA-F0-9:.]{3,45}$/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]+/g;

function pruneEntries(entries: IpLogEntry[], nowMs: number): IpLogEntry[] {
  const cutoff = nowMs - LOG_TTL_MS;
  const fresh = entries.filter((e) => {
    const t = Date.parse(e.timestamp);
    return Number.isFinite(t) && t >= cutoff;
  });
  if (fresh.length > MAX_LOG_ENTRIES) {
    return fresh.slice(fresh.length - MAX_LOG_ENTRIES);
  }
  return fresh;
}

function makeEntry(
  partial: Omit<IpLogEntry, 'id' | 'timestamp'>,
  nowMs: number
): IpLogEntry {
  return {
    id: randomBytes(8).toString('hex'),
    timestamp: new Date(nowMs).toISOString(),
    ip: sanitizeIp(partial.ip),
    path: sanitizePath(partial.path),
    country: sanitizeText(partial.country, 16) || '-',
    region: sanitizeText(partial.region, 64) || '-',
    userAgent: sanitizeText(partial.userAgent, 300) || '-',
    referer: sanitizeText(partial.referer, 250) || '-',
  };
}

export function createInMemoryIpLogStore(initial: IpLogEntry[] = []): IpLogStore {
  let buffer: IpLogEntry[] = pruneEntries([...initial], Date.now());
  return {
    mode: 'memory',
    ephemeral: true,
    add(partial, nowMs = Date.now()) {
      buffer = pruneEntries(buffer, nowMs);
      const entry = makeEntry(partial, nowMs);
      buffer.push(entry);
      if (buffer.length > MAX_LOG_ENTRIES) {
        buffer.splice(0, buffer.length - MAX_LOG_ENTRIES);
      }
      return entry;
    },
    list(nowMs = Date.now()) {
      buffer = pruneEntries(buffer, nowMs);
      return [...buffer].reverse();
    },
    clear() {
      buffer = [];
    },
    count(nowMs = Date.now()) {
      buffer = pruneEntries(buffer, nowMs);
      return buffer.length;
    },
  };
}

export function createFileIpLogStore(filePath = LOCAL_LOG_FILE): IpLogStore {
  const readEntries = (nowMs: number): IpLogEntry[] => {
    try {
      if (!existsSync(filePath)) return [];
      const raw = readFileSync(filePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return pruneEntries(parsed as IpLogEntry[], nowMs);
    } catch {
      return [];
    }
  };

  const writeEntries = (entries: IpLogEntry[]): void => {
    const dir = dirname(filePath);
    mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    writeFileSync(tmp, JSON.stringify(entries, null, 2), 'utf8');
    renameSync(tmp, filePath);
  };

  return {
    mode: 'file',
    ephemeral: false,
    add(partial, nowMs = Date.now()) {
      const entries = readEntries(nowMs);
      const entry = makeEntry(partial, nowMs);
      entries.push(entry);
      const bounded = pruneEntries(entries, nowMs);
      try {
        writeEntries(bounded);
      } catch {
        // Never crash request handler on local filesystem permission error
      }
      return entry;
    },
    list(nowMs = Date.now()) {
      return [...readEntries(nowMs)].reverse();
    },
    clear() {
      try {
        writeEntries([]);
      } catch {
        // Ignore
      }
    },
    count(nowMs = Date.now()) {
      return readEntries(nowMs).length;
    },
  };
}

let activeStore: IpLogStore | null = null;

function shouldUseMemoryStore(): boolean {
  return (
    Boolean(process.env.VERCEL) ||
    process.env.NODE_ENV === 'production' ||
    process.env.IP_LOG_STORE_MODE === 'memory'
  );
}

export function getIpLogStore(): IpLogStore {
  if (!activeStore) {
    activeStore = shouldUseMemoryStore()
      ? createInMemoryIpLogStore()
      : createFileIpLogStore(LOCAL_LOG_FILE);
  }
  return activeStore;
}

export function setIpLogStoreForTesting(store: IpLogStore | null): void {
  activeStore = store;
}

const rateBuckets = new Map<string, number[]>();

export function isRateLimited(ip: string, nowMs = Date.now()): boolean {
  const key = sanitizeIp(ip);
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const existing = rateBuckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);
  if (active.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(key, active);
    return true;
  }
  active.push(nowMs);
  rateBuckets.set(key, active);

  // Opportunistic bucket cleanup to cap memory footprint
  if (rateBuckets.size > 500) {
    for (const [k, list] of rateBuckets) {
      const kept = list.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        rateBuckets.delete(k);
      } else {
        rateBuckets.set(k, kept);
      }
    }
  }
  return false;
}

export function resetRateLimitsForTesting(): void {
  rateBuckets.clear();
}

const loginFailBuckets = new Map<string, number[]>();

export function isLoginRateLimited(ip: string, nowMs = Date.now()): boolean {
  const key = sanitizeIp(ip);
  const cutoff = nowMs - LOGIN_RATE_LIMIT_WINDOW_MS;
  const existing = loginFailBuckets.get(key);
  if (!existing) return false;
  const active = existing.filter((ts) => ts > cutoff);
  if (active.length === 0) {
    loginFailBuckets.delete(key);
    return false;
  }
  loginFailBuckets.set(key, active);
  return active.length >= LOGIN_RATE_LIMIT_MAX;
}

export function recordFailedLogin(ip: string, nowMs = Date.now()): void {
  const key = sanitizeIp(ip);
  const cutoff = nowMs - LOGIN_RATE_LIMIT_WINDOW_MS;
  const existing = loginFailBuckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);
  active.push(nowMs);
  loginFailBuckets.set(key, active);

  if (loginFailBuckets.size > 500) {
    for (const [k, list] of loginFailBuckets) {
      const kept = list.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        loginFailBuckets.delete(k);
      } else {
        loginFailBuckets.set(k, kept);
      }
    }
  }
}

export function clearFailedLogins(ip: string): void {
  loginFailBuckets.delete(sanitizeIp(ip));
}

export function resetLoginRateLimitsForTesting(): void {
  loginFailBuckets.clear();
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHAR_RE, ' ').trim().slice(0, maxLen);
}

export function sanitizePath(value: unknown): string {
  const cleaned = sanitizeText(value, 200);
  if (!cleaned) return '/';
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`.slice(0, 200);
}

export function sanitizeIp(value: unknown): string {
  if (typeof value !== 'string') return 'unknown';
  let trimmed = value.replace(CONTROL_CHAR_RE, '').trim();
  if (trimmed.toLowerCase().startsWith('::ffff:')) {
    trimmed = trimmed.slice(7);
  }
  if (!trimmed || trimmed.length > 64) return 'unknown';
  return IP_VALID_RE.test(trimmed) ? trimmed : 'unknown';
}

export function getHeader(
  headers: IncomingMessage['headers'] | Record<string, string | string[] | undefined>,
  name: string
): string {
  const lower = name.toLowerCase();
  const raw = headers[lower] ?? headers[name];
  if (Array.isArray(raw)) return raw[0] ?? '';
  return typeof raw === 'string' ? raw : '';
}

export function getClientIp(
  headers: IncomingMessage['headers'] | Record<string, string | string[] | undefined>,
  remoteAddress?: string | null
): string {
  const forwarded = getHeader(headers, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim() ?? '';
    const valid = sanitizeIp(first);
    if (valid !== 'unknown') return valid;
  }
  const realIp = getHeader(headers, 'x-real-ip');
  if (realIp) {
    const valid = sanitizeIp(realIp);
    if (valid !== 'unknown') return valid;
  }
  if (remoteAddress) {
    return sanitizeIp(remoteAddress);
  }
  return 'unknown';
}

function sha256Digest(input: string): Buffer {
  return createHash('sha256').update(input, 'utf8').digest();
}

export function verifyAdminToken(candidate: string, envToken: string | undefined): boolean {
  const expected = envToken?.trim() ?? '';
  const provided = candidate.trim();
  if (!expected || !provided) return false;
  const a = sha256Digest(provided);
  const b = sha256Digest(expected);
  return timingSafeEqual(a, b);
}

function signSessionPayload(payload: string, envToken: string): string {
  return createHmac('sha256', sha256Digest(`ccr-session:${envToken}`))
    .update(payload, 'utf8')
    .digest('hex');
}

export function createSessionCookieValue(envToken: string, nowMs = Date.now()): string {
  const exp = nowMs + SESSION_TTL_MS;
  const nonce = randomBytes(12).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = signSessionPayload(payload, envToken);
  return `${payload}.${sig}`;
}

export function parseCookieHeader(cookieHeader: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
      out[k] = v;
    }
  }
  return out;
}

export function verifySessionCookie(
  cookieHeader: string,
  envToken: string | undefined,
  nowMs = Date.now()
): boolean {
  const expected = envToken?.trim() ?? '';
  if (!expected || !cookieHeader) return false;
  const cookies = parseCookieHeader(cookieHeader);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return false;
  const parts = raw.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sigHex] = parts;
  if (!/^\d+$/.test(expStr) || !/^[a-f0-9]+$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(sigHex)) {
    return false;
  }
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= nowMs) return false;

  const expectedSig = signSessionPayload(`${expStr}.${nonce}`, expected);
  const a = Buffer.from(sigHex.toLowerCase(), 'utf8');
  const b = Buffer.from(expectedSig.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isRequestAuthenticated(
  req: IncomingMessage,
  envToken: string | undefined,
  nowMs = Date.now()
): boolean {
  const expected = envToken?.trim() ?? '';
  if (!expected) return false;

  const authHeader = getHeader(req.headers, 'authorization');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (verifyAdminToken(token, expected)) return true;
  }

  const cookieHeader = getHeader(req.headers, 'cookie');
  return verifySessionCookie(cookieHeader, expected, nowMs);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeCsvCell(value: string): string {
  let clean = value.replace(/\r/g, ' ').replace(/\n/g, ' ');
  const trimmedStart = clean.trimStart();
  if (
    clean.length > 0 &&
    (/^[=+\-@\t\r]/.test(clean) || /^[=+\-@]/.test(trimmedStart))
  ) {
    clean = `'${clean}`;
  }
  return `"${clean.replace(/"/g, '""')}"`;
}

export function applyAdminSecurityHeaders(res: ServerResponse, isHtml = false): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (isHtml) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
    );
  }
}

function normalizeHost(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (clean.endsWith(':443')) return clean.slice(0, -4);
  if (clean.endsWith(':80')) return clean.slice(0, -3);
  return clean;
}

export function isSameOriginRequest(req: IncomingMessage): boolean {
  const fetchSite = getHeader(req.headers, 'sec-fetch-site').trim().toLowerCase();
  if (fetchSite === 'cross-site') return false;
  if (fetchSite === 'same-origin') return true;

  const candidates = new Set<string>();
  for (const hdr of ['x-forwarded-host', 'host']) {
    const raw = getHeader(req.headers, hdr);
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const norm = normalizeHost(part);
      if (norm) candidates.add(norm);
    }
  }

  const origin = getHeader(req.headers, 'origin').trim();
  if (!origin) return true;
  if (origin.toLowerCase() === 'null') {
    const referer = getHeader(req.headers, 'referer').trim();
    if (!referer || candidates.size === 0) return false;
    try {
      return candidates.has(normalizeHost(new URL(referer).host));
    } catch {
      return false;
    }
  }
  if (candidates.size === 0) return false;
  try {
    const parsed = new URL(origin);
    return candidates.has(normalizeHost(parsed.host));
  } catch {
    return false;
  }
}

export async function readBoundedBody(
  req: IncomingMessage,
  maxBytes = MAX_BODY_BYTES
): Promise<
  | { ok: true; text: string; parsedBody?: Record<string, unknown> }
  | { ok: false; status: number }
> {
  const contentLengthHeader = getHeader(req.headers, 'content-length');
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len) && len > maxBytes) {
      return { ok: false, status: 413 };
    }
  }

  // Support pre-parsed body objects (e.g. Vercel's Node runtime parses JSON and form-urlencoded bodies)
  const preParsed = (req as IncomingMessage & { body?: unknown }).body;
  if (Buffer.isBuffer(preParsed)) {
    if (preParsed.length > maxBytes) {
      return { ok: false, status: 413 };
    }
    return { ok: true, text: preParsed.toString('utf8') };
  }
  if (typeof preParsed === 'string') {
    if (Buffer.byteLength(preParsed, 'utf8') > maxBytes) {
      return { ok: false, status: 413 };
    }
    return { ok: true, text: preParsed };
  }
  if (preParsed && typeof preParsed === 'object') {
    const text = JSON.stringify(preParsed);
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      return { ok: false, status: 413 };
    }
    return { ok: true, text, parsedBody: preParsed as Record<string, unknown> };
  }

  return await new Promise((resolvePromise) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
      total += buf.length;
      if (total > maxBytes) {
        settled = true;
        resolvePromise({ ok: false, status: 413 });
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolvePromise({ ok: true, text: Buffer.concat(chunks).toString('utf8') });
    });
    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolvePromise({ ok: false, status: 400 });
    });
  });
}

export function isSecureRequest(req: IncomingMessage): boolean {
  const proto = getHeader(req.headers, 'x-forwarded-proto').split(',')[0]?.trim().toLowerCase();
  return (
    proto === 'https' ||
    Boolean(process.env.VERCEL) ||
    process.env.NODE_ENV === 'production'
  );
}
