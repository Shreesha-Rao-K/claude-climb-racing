# Security Policy

## Repository Integrity

This repository uses Git's **SHA-256** object format (`--object-format=sha256`) for commit, tree, and blob hashing.

## Architecture & Scope

- **Client-side web app** built with Vite, TypeScript, Planck.js (Box2D), and HTML5 Canvas2D, with **no ads or third-party ad SDKs**.
- Player progress, settings, and customization are persisted locally in browser `localStorage`.
- **Minimal serverless visit logging (`api/log-visit.ts`)**: on page load, the app sends a rate-limited, same-origin `POST /api/log-visit` request that records basic visit metadata (client IP, UTC timestamp, path, Vercel geo country/region headers, User-Agent, and referer).
  - **Retention & storage**: capped at `1,000` entries with a `30`-day TTL. On Vercel, entries live in an ephemeral in-memory ring buffer (resets on cold starts and is not shared across concurrent instances). During local `npm run dev`, entries are saved to `.local/ip-admin-log.json` (excluded via `.gitignore`).
  - **Protected viewer (`api/ip-admin-log.ts` at `/ip-admin-log`)**: fails closed with HTTP `503` when `ADMIN_LOG_TOKEN` is unset. Authentication uses SHA-256 + `crypto.timingSafeEqual` and HMAC-signed `HttpOnly; SameSite=Strict` cookies (`Secure` on HTTPS/production). All responses set `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, strict CSP, full HTML escaping, and CSV formula-injection neutralization.
  - **Never** commit `.env.local`, `ADMIN_LOG_TOKEN`, or `.local/ip-admin-log.json`.

## Reporting a Vulnerability

If you find a security issue (for example, in serverless auth, headers, build tooling, dependencies, or XSS/injection handling in UI code), please open a private security advisory on GitHub at:

https://github.com/Shreesha-Rao-K/claude-climb-racing/security/advisories/new

Please include reproduction steps, affected file paths, and expected vs. actual behavior.
