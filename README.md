<div align="center">

# Claude Climb Racing

**A physics-driven 2D hill climbing racing game for the browser — built with TypeScript, Vite, Planck.js (Box2D), and procedural high-DPI Canvas2D graphics.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Physics](https://img.shields.io/badge/Physics-Planck.js%20(Box2D)-E34F26)](https://piqnt.com/planck.js/)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E.svg)](./LICENSE)
[![Ad-Free](https://img.shields.io/badge/Ads-None-0EA5E9)](./SECURITY.md)
[![Git SHA-256](https://img.shields.io/badge/Git-SHA--256-1E293B?logo=git&logoColor=white)](./SECURITY.md)

<img src="docs/screenshots/gameplay-bridge.png" alt="Claude Climb Racing gameplay crossing a flexing wooden suspension bridge" width="900" />

</div>

---

## About

**Claude Climb Racing** is an ad-free, open-source, browser-based physics racer inspired by classic 2D side-scrolling hill climbers. Every vehicle, terrain biome, suspension bridge, particle effect, icon, and HUD gauge is rendered procedurally on HTML5 Canvas2D and driven by a fixed-timestep **Box2D (Planck.js)** simulation.

There are no accounts, no ads, and no third-party ad trackers — gameplay progress, upgrades, best distances, customization unlocks, and settings are saved locally in your browser via `localStorage`. On page entry, a minimal server endpoint (`POST /api/log-visit`) records basic visit metadata (IP address, UTC timestamp, path, Vercel geo country/region, and User-Agent) viewable only by the site owner at the token-protected **`/ip-admin-log`** route.

---

## Screenshots

| Title Screen | Vehicle Garage |
| :---: | :---: |
| <img src="docs/screenshots/splash.png" alt="Claude Climb Racing title screen" width="440" /> | <img src="docs/screenshots/menu-vehicle.png" alt="Vehicle carousel in the garage" width="440" /> |

| Tune Upgrades | Nitro Boost Gameplay |
| :---: | :---: |
| <img src="docs/screenshots/menu-tune.png" alt="Per-vehicle upgrade cards" width="440" /> | <img src="docs/screenshots/gameplay-nitro.png" alt="Nitro boost active with glowing pedal and gauges" width="440" /> |

| Live Polaroid Crash Snapshot | Suspension Bridge Crossing |
| :---: | :---: |
| <img src="docs/screenshots/gameover-polaroid.png" alt="Game over screen with live Polaroid snapshot" width="440" /> | <img src="docs/screenshots/gameplay-bridge.png" alt="Crossing a flexing wooden rope suspension bridge" width="440" /> |

---

## Features

### Real Box2D Physics
- Fixed **60 Hz** simulation powered by **Planck.js** (`WheelJoint` suspension, beveled chassis colliders, spring-damped driver head with neck-snap `DRIVER DOWN` detection, and a 4-node Verlet whip antenna).
- **Dynamic rope suspension bridges** built from chained rigid-body wooden planks (`RevoluteJoint`) anchored across vertical canyons in Countryside, Seasons, and Arctic.
- Separate ground-driving torque and crisp mid-air pitch control for **Air Time**, **Flip**, **Backflip**, and **Neck Flip** stunts.
- Live **fuel bar distance indicator** showing exact meters to the next fuel jerrycan.
- **Grounded spawns** and smooth Catmull-Rom / Hermite streaming terrain with automatic chunk cleanup.

### Vehicles

| Vehicle | Unlock Cost | Fuel | Power | Notes |
| --- | ---: | ---: | ---: | --- |
| **Hill Climber** | Free | 40 | 74 | Classic open-top starter Jeep with whipping antenna |
| **Super Hill Climber** | 10 coins | 40 | 86 | Roll-cage off-roader with knobby tires and higher grip |
| **Motocross Bike** | 75,000 coins | 40 | 90 | Lightweight stunt bike tuned for fast flips and air control |
| **Automobile** | 175,000 coins | 40 | 97 | Vintage high-speed carriage with brass spoked wheels |

### Stages

| Stage | Unlock Cost | Environment |
| --- | ---: | --- |
| **Countryside** | Free | Rolling hills, cratered soil, grass tufts, flexing wooden bridges |
| **Desert** | 15,000 coins | Warm dunes, mesas, cacti, softer traction |
| **Arctic** | 35,000 coins | Icy low-friction slopes, falling snow, suspension bridges |
| **Seasons** | 50,000 coins | Dynamically cycles Spring → Summer → Autumn → Winter |
| **Moon** | 100,000 coins | Low gravity, starry horizon with Earth, huge hang time and multi-flips |

### Garage, Progression & Meta Systems
- **Explicit PLAY Title Screen** — unlocks Web Audio and HTML5 `<audio>` cleanly so menu music plays right on entry.
- **5-Tab Garage Navigation** — `SHOP` (ad-free in-game exchange + daily supply crate), `STAGE`, `VEHICLE`, `TUNE`, and `START`.
- **Per-Vehicle Upgrades** — `Engine`, `Suspension`, `Tires`, and `4WD` / drivetrain with segmented level bars and detail popups.
- **5 Consumable Boosters** — `Nitro Booster`, `Turbo Charger`, `Fuel Boost`, `Spiked Tires`, and `Parachute`.
- **Daily Missions** — rotating 3-card checkered board with an animated **Red Toolbox** reward reveal (`45,000` coins, `100` gems, `1` paint token).
- **Achievements** — scrollable 2-column progress grid tracking flips, backflips, air time, coins, maxed vehicles, and unlocked stages.
- **Customization** — unlock and equip **Vehicle Paints**, **Driver Skins**, riding **Pets** (Beagle, Squirrel, Black Cat, Rubber Duck, Tabby Cat), and **6 Pedal Skins**.
- **Polaroid Crash Snapshot & Second Chance** — captures the actual live crash frame into a tilted Polaroid card on Game Over, with an optional gem-based Second Chance revival.
- **Settings** — persistent UUID Player ID, Language, **Music**, **Sounds**, **Draw Dirt**, **Pedals** visibility toggle, About dialog, and 2-step Save Reset.

### Audio Engine
- Crossfading **Menu Theme** (`public/audio/menu-theme.mp3`) and **Gameplay Theme** (`public/audio/main-theme.mp3`) with ducking on pause and crash.
- Synthesized **Web Audio SFX**: RPM-linked engine audio tailored per vehicle, Nitro jet roar, rising-pitch coin streaks, gem sparkles, fuel refill, low-fuel warning beep, suspension landing thuds, bridge plank creaks, stunt fanfares, neck snap, Polaroid shutter, UI clicks, upgrade wrench, and toolbox fanfare.

---

## Controls

| Action | Keyboard | Mouse / Touch |
| --- | --- | --- |
| Gas (nose up in air) | `→` / `D` / `W` | **GAS** pedal (bottom right) |
| Brake (nose down in air) | `←` / `A` / `S` | **BRAKE** pedal (bottom left) |
| Nitro Booster | `Shift` / `Space` | Blue **Nitro** bottle |
| Pause / Resume | `P` / `Esc` | Pause icon (top right) |
| Quick Restart (Game Over) | `R` / `Enter` | **RETRY** button |

> On desktop, you can hide the on-screen pedals anytime via **Settings → Pedals**.

---

## Getting Started

### Prerequisites
- **Node.js** 18+ and **npm**
- **Git** 2.29+ (this repository uses the **SHA-256** object format)

### Run Locally

```bash
git clone https://github.com/Shreesha-Rao-K/claude-climb-racing.git
cd claude-climb-racing
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

### Build & Preview

```bash
npm run build
npm run preview
```

### Scripts & Testing

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Run TypeScript typechecking for client & unit tests (`tsc --noEmit`) |
| `npm run typecheck:api` | Run TypeScript typechecking for Vercel serverless API (`tsconfig.api.json`) |
| `npm run build` | Typecheck and build production bundle into `dist/` |
| `npm run preview` | Serve the production build on `http://localhost:4173` |
| `npm test` | Run Vitest unit tests & headless Planck.js physics smoke tests |
| `python tests/e2e/verify_app.py` | Run Playwright E2E + visual checks against `dist/` *(requires Python Playwright)* |

---

## Project Structure

```text
├── api/                    # Vercel serverless IP visit logger & protected /ip-admin-log viewer
│   └── _lib/               # Shared store, rate limit, auth, sanitization helpers
├── docs/screenshots/       # Showcase screenshots for README
├── public/audio/           # Menu and gameplay soundtrack MP3s
├── src/
│   ├── audio/              # Crossfading music + Web Audio SFX engine
│   ├── core/               # Types, seeded RNG, versioned localStorage save
│   ├── data/               # Vehicles, stages, boosters, missions, achievements, skins
│   ├── game/               # Terrain, collectibles, stunts, input, progression, controller
│   ├── physics/            # Planck.js world, terrain bodies, rope bridges, vehicle rigs
│   ├── render/             # High-DPI Canvas2D scene, vehicles, HUD, Polaroid snapshot
│   ├── styles/             # Responsive dark garage steel UI styling
│   ├── ui/                 # Carousels, Tune, Shop, Missions, Achievements, Customize, Settings
│   └── main.ts             # Splash screen, RAF loop, audio & input wiring
├── tests/
│   ├── unit/               # Vitest unit + headless physics smoke tests
│   └── e2e/                # Playwright end-to-end verification script
├── index.html
├── tsconfig.json
├── tsconfig.api.json
├── vercel.json
└── vite.config.ts
```

---

## Deployment (Vercel)

This repository includes a ready-to-use [`vercel.json`](./vercel.json) configured for Vite hosting (`base: '/'`), security headers (including CSP), stale-while-revalidate caching on `/audio/*`, and serverless routing for `/api/*` and `/ip-admin-log`:

- **Framework Preset**: `Vite`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variable**: Set **`ADMIN_LOG_TOKEN`** in **Vercel → Project Settings → Environment Variables** (or in `.env.local` for local `npm run dev`). Without `ADMIN_LOG_TOKEN`, `/ip-admin-log` fails closed with HTTP `503`.

### Visitor IP Admin Log (`/ip-admin-log`)
- Upon page load, the client sends a lightweight fire-and-forget `POST /api/log-visit` beacon (rate-limited at 10 req / 60s per IP, max 2 KB body, same-origin check).
- Visit entries (IP, UTC timestamp, path, country/region, User-Agent, referer) are stored with a **max 1,000-entry ring buffer** and **30-day TTL**:
  - **Vercel production**: ephemeral **in-memory** buffer (resets on serverless cold starts and is not shared across concurrent instances). The store interface in `api/_lib/ipLogStore.ts` allows swapping in Upstash Redis / Vercel KV or Postgres later.
  - **Local `npm run dev`**: persisted atomically to `.local/ip-admin-log.json` (gitignored).
- Visit `/ip-admin-log` and authenticate with `ADMIN_LOG_TOKEN` (hashed `timingSafeEqual` + `HttpOnly; SameSite=Strict` signed session cookie, or `Authorization: Bearer <token>`) to view, export JSON/CSV, or clear logs. All admin responses enforce `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY`, and full HTML/CSV sanitization.

Import the repository directly in [Vercel](https://vercel.com/new) and deploy.

> **Note for SHA-256 repositories:** If your CI or Git provider integration does not yet support cloning SHA-256 GitHub repositories directly, deploy straight from a local checkout with:
> ```bash
> npx vercel --prod
> ```

---

## Contributing

Contributions, bug reports, and physics/visual improvements are welcome:

1. Fork the repository and create a feature branch.
2. Run `npm run typecheck`, `npm test`, and `npm run build` before opening a pull request.
3. For security issues, please review [`SECURITY.md`](./SECURITY.md).

---

## License & Attribution

- **Source Code**: Released under the [MIT License](./LICENSE) © 2026 [Shreesha-Rao-K](https://github.com/Shreesha-Rao-K).
- **Audio Assets Disclaimer**: The soundtrack files in `public/audio/` (`menu-theme.mp3` and `main-theme.mp3`) are originally from *Hill Climb Racing* by **Fingersoft** and are **not** covered by the MIT License. They are excluded from redistribution rights — please replace them with your own royalty-free audio if hosting or redistributing commercially.
- **Trademark Notice**: This is an unofficial fan-made project created for educational and demonstration purposes and is not affiliated with, endorsed by, or sponsored by Fingersoft.
