# Security Policy

## Repository Integrity

This repository uses Git's **SHA-256** object format (`--object-format=sha256`) for commit, tree, and blob hashing.

## Architecture & Scope

- **Static client-side web app** built with Vite, TypeScript, Planck.js (Box2D), and HTML5 Canvas2D.
- **No backend server, database, accounts, ads, analytics, or external API keys.**
- Player progress, settings, and customization are persisted strictly in browser `localStorage`.

## Reporting a Vulnerability

If you find a security issue (for example, in build tooling, dependencies, or XSS/injection handling in UI code), please open a private security advisory on GitHub at:

https://github.com/Shreesha-Rao-K/claude-climb-racing/security/advisories/new

Please include reproduction steps, affected file paths, and expected vs. actual behavior.
