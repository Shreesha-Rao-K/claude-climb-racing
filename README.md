# Claude Climb Racing

A physics-driven 2D hill climbing racing game built for the browser with **Vite**, **TypeScript**, **Planck.js (Box2D)**, and high-DPI procedural **Canvas2D** rendering.

> **100% ad-free fan-made web clone** with local `localStorage` persistence, soundtrack integration, and responsive desktop/touch support.

## Features

- **Real Box2D Physics (Planck.js)**
  - Fixed `60 Hz` substepped simulation with spring-damped `WheelJoint` suspension, mid-air pitch control, bobbing driver head joint (`DRIVER DOWN` neck-snap detection), and 4-node Verlet whip antenna.
  - **Flexing wooden rope suspension bridges** built from dynamic chained planks (`RevoluteJoint`) spanning deep canyons in Countryside, Seasons, and Arctic.
  - Fuel bar displaying live distance in meters to the next fuel can.
- **4 Playable Vehicles**
  - **Hill Climber** (starter open-top Jeep)
  - **Super Hill Climber** (roll-cage off-roader, `10` coins)
  - **Motocross Bike** (nimble stunt bike, `75,000` coins)
  - **Automobile** (vintage brass-wheeled carriage, `175,000` coins)
- **5 Playable Stages**
  - **Countryside** (unlocked), **Desert** (`15,000`), **Arctic** (`35,000`), **Seasons** (`50,000`, cycling Spring → Summer → Autumn → Winter), and low-gravity **Moon** (`100,000`), plus locked blueprint teasers.
- **Full Garage & Meta Systems**
  - Title/splash screen with explicit **PLAY** button to unlock browser audio autoplay and start the menu theme.
  - Bottom 5-tab bar: `SHOP` (ad-free coin/gem/paint exchange + daily supply crate), `STAGE`, `VEHICLE`, `TUNE` (`Engine`, `Suspension`, `Tires`, `4WD` per-vehicle upgrades with detail popups), and `START`.
  - **5 Consumable Boosters** (`Nitro`, `Turbo Charger`, `Fuel Boost`, `Spiked Tires`, `Parachute`).
  - **Daily Missions** with an animated **Red Toolbox** reward reveal (`45,000` coins, `100` gems, `1` paint token).
  - **Achievements** (2-column scrollable progress grid), **Customization** (Vehicle paints, Driver skins, riding Pets, and 6 Pedal skins), **Settings** (UUID Player ID, Music, Sounds, Draw Dirt, Pedals toggle, Reset Save).
  - Live **Polaroid crash snapshot** card captured directly from the game canvas on `DRIVER DOWN` or `OUT OF FUEL`, plus optional gem-based **Second Chance** revival.
- **Audio Engine**
  - Crossfading menu theme (`public/audio/menu-theme.mp3`) and gameplay theme (`public/audio/main-theme.mp3`), plus synthesized Web Audio engine purr/rev modulated by RPM and vehicle type, Nitro roar, coin streak chimes, fuel refill, low-fuel double beep, suspension thuds, bridge creaks, stunts, neck snap, shutter, and toolbox fanfare.

## Controls

| Action | Keyboard | Mouse / Touch |
| --- | --- | --- |
| Gas (nose up in air) | `→` / `D` / `W` | **GAS** pedal (bottom right) |
| Brake (nose down in air) | `←` / `A` / `S` | **BRAKE** pedal (bottom left) |
| Nitro Booster | `Shift` / `Space` | Angled blue **Nitro** bottle |
| Pause / Resume | `P` / `Esc` | Two-bar button (top right) |
| Restart on Game Over | `R` / `Enter` | **RETRY** button |

## Local Development

```bash
npm install
npm run dev
```

Build and preview the production bundle:

```bash
npm run build
npm run preview
```

## Testing

```bash
# Typecheck
npm run typecheck

# Vitest unit & headless Planck.js physics smoke tests
npm test

# Playwright end-to-end & visual verification (requires built dist/)
python tests/e2e/verify_app.py
```

## Deploying to Vercel

1. Import `https://github.com/Shreesha-Rao-K/claude-climb-racing` in Vercel.
2. Vercel auto-detects the Vite configuration via `vercel.json`:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Deploy — all assets (including `public/audio/*.mp3`) are served directly as static files with long-lived immutable audio caching.

## Repository Notes

- **Hash Format**: Initialized with Git **SHA-256** (`git init --object-format=sha256`).
- **License**: Source code is licensed under the [MIT License](./LICENSE).
- **Audio Attribution Notice**: The soundtrack MP3 files in `public/audio/` (`menu-theme.mp3` and `main-theme.mp3`) originate from *Hill Climb Racing* by **Fingersoft** and are excluded from the MIT code license. Replace them with your own royalty-free audio if redistributing commercially.
