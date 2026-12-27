import type { HudHitRects, RenderState, TerrainSample } from '../core/types';
import { clamp, lerp, resizeCanvasForDpr } from './canvasUtils';
import { drawHud } from './drawHud';
import {
  drawCollectibles,
  drawParticles,
  drawScreenFloatingTexts,
  drawWorldFloatingTexts,
} from './drawItems';
import {
  drawBridges,
  drawSkyAndBackground,
  drawStagePreview,
  drawTerrain,
  drawWorldLandmarks,
  resolveStagePalette,
} from './drawTerrain';
import { drawVehicle, drawVehiclePreview } from './drawVehicles';

export type { HudHitRects };
export { drawVehiclePreview, drawStagePreview };
export { capturePolaroidSnapshot, drawPolaroidCardToCanvas } from './polaroid';

export const BASE_PIXELS_PER_METER = 34;

/** Computes responsive pixels-per-meter so gameplay framing matches 1280×720 across viewports. */
export function computeScalePxPerMeter(w: number, h: number, zoom = 1): number {
  const responsive = clamp(Math.min(w / 32, h / 18), 24, 46);
  return responsive * clamp(zoom, 0.55, 1.8);
}

/** Linearly interpolates terrain height from exported terrainPoints when state.getGroundY isn't provided. */
function interpolateGroundY(samples: TerrainSample[], x: number): number {
  if (samples.length === 0) return Number.NaN;
  if (x <= samples[0].x) return samples[0].isGap ? Number.NaN : samples[0].y;
  const last = samples[samples.length - 1];
  if (x >= last.x) return last.isGap ? Number.NaN : last.y;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].x <= x) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  if (a.isGap || b.isGap) return Number.NaN;
  const t = (x - a.x) / (b.x - a.x || 1);
  return lerp(a.y, b.y, t);
}

/**
 * Shared pure world renderer used by both the live GameRenderer and Polaroid crash snapshot capture.
 * Leaves HUD completely out so Polaroid snapshots show a clean dramatic crash photo!
 */
export function renderWorldScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: RenderState,
  overrides: {
    camX?: number;
    camY?: number;
    zoomOverride?: number;
    anchorScreenX?: number;
    anchorScreenY?: number;
  } = {}
): { scale: number; minWorldX: number; maxWorldX: number } {
  const palette = resolveStagePalette(state.stage, state.seasonBlend);
  const isPortrait = w < h;
  const rawCamX = overrides.camX ?? state.camera.x + state.camera.shakeX;
  // In portrait viewports, cap horizontal camera lead so the vehicle + antenna stay fully inside the frame
  const camX =
    overrides.camX === undefined && isPortrait
      ? Math.min(rawCamX, state.vehicle.x + 1.6)
      : rawCamX;
  const camY = overrides.camY ?? state.camera.y + state.camera.shakeY;
  const zoom = overrides.zoomOverride ?? state.camera.zoom;
  const scale = computeScalePxPerMeter(w, h, zoom);

  // Offset vehicle comfortably left-of-center (~27% landscape, ~34% portrait),
  // or dead-center inside Polaroid snapshots!
  const anchorX =
    overrides.anchorScreenX ??
    (overrides.camX !== undefined ? w * 0.5 : isPortrait ? w * 0.34 : w * 0.27);
  const anchorY = overrides.anchorScreenY ?? h * 0.54;

  // 1. Sky & parallax scenery
  drawSkyAndBackground(
    ctx,
    w,
    h,
    state.stage,
    palette,
    camX,
    camY,
    state.time,
    state.seasonBlend
  );

  // Compute visible world bounds for efficient culling
  const minWorldX = camX - anchorX / scale - 4;
  const maxWorldX = camX + (w - anchorX) / scale + 4;
  const minWorldY = camY - anchorY / scale - 4;
  const maxWorldY = camY + (h - anchorY) / scale + 4;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);

  // 2. Terrain polygons with soil craters & lime grass tufts
  drawTerrain(
    ctx,
    state.terrainPoints,
    state.stage,
    palette,
    maxWorldY,
    minWorldY,
    state.settings.drawDirt
  );

  // 3. Wooden rope suspension bridges (exact physics plank transforms!)
  if (state.bridges.length > 0) {
    drawBridges(ctx, state.bridges, palette);
  }

  // 4. Distance signs, red 1000m target flag, gold crown BEST flag
  const groundLookup =
    state.getGroundY ?? ((wx: number) => interpolateGroundY(state.terrainPoints, wx));
  drawWorldLandmarks(
    ctx,
    minWorldX,
    maxWorldX,
    groundLookup,
    state.hud.targetDistance,
    state.hud.bestDistance,
    state.signStep || 100,
    palette,
    state.time,
    state.bridges
  );

  // 5. Collectibles: gold coins (5/25/100/500), blue gems, red fuel jerrycans
  drawCollectibles(ctx, state.items, minWorldX, maxWorldX, state.time);

  // 6. Articulated vehicle rig (suspension springs, spinning tires, driver, pet, whip antenna)
  drawVehicle(ctx, state.vehicle, state.time);

  // 7. Particles (dirt clods gated by drawDirt, exhaust smoke, flames, sparks, leaves, snow)
  drawParticles(ctx, state.particles, state.settings.drawDirt);

  // 8. World-space floating popups (e.g. +25 coin burst)
  drawWorldFloatingTexts(ctx, state.floatingTexts, scale);

  ctx.restore();

  return { scale, minWorldX, maxWorldX };
}

/**
 * Stateful high-DPI Canvas2D renderer for gameplay.
 * Owns resize/DPR management and caches the latest HudHitRects for pixel-accurate input.
 */
export class GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private hitRects: HudHitRects = {
    brake: { x: 0, y: 0, w: 0, h: 0 },
    gas: { x: 0, y: 0, w: 0, h: 0 },
    nitro: { x: 0, y: 0, w: 0, h: 0 },
    pause: { x: 0, y: 0, w: 0, h: 0 },
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Failed to acquire 2D rendering context');
    }
    this.ctx = context;
    this.resize();
  }

  public resize(cssWidth?: number, cssHeight?: number): { width: number; height: number; dpr: number } {
    const info = resizeCanvasForDpr(this.canvas, cssWidth, cssHeight, 2);
    this.width = info.width;
    this.height = info.height;
    this.dpr = info.dpr;
    return info;
  }

  public getSize(): { width: number; height: number; dpr: number } {
    return { width: this.width, height: this.height, dpr: this.dpr };
  }

  public getHitRects(): HudHitRects {
    return this.hitRects;
  }

  public render(state: RenderState): HudHitRects {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. World scene (sky, parallax, terrain, bridges, signs, items, vehicle, particles)
    renderWorldScene(ctx, w, h, state);

    // 2. Rotated sky stunt callouts (suppressed during Second Chance / Game Over modals so HTML headings stay clean)
    if (state.mode !== 'gameover' && state.mode !== 'second_chance') {
      drawScreenFloatingTexts(ctx, state.floatingTexts, w, h);
    }

    // 3. HUD overlay during active run states (dim world gently on pause/gameover via UI layer)
    const showHud =
      state.mode === 'ready' ||
      state.mode === 'running' ||
      state.mode === 'paused' ||
      state.mode === 'second_chance';

    if (showHud) {
      this.hitRects = drawHud(ctx, w, h, state.hud, {
        showPedals: state.settings.showPedals,
        pedalSkin: state.pedalSkin,
        time: state.time,
        hideInteractive: state.mode === 'paused' || state.mode === 'second_chance',
      });
    } else {
      this.hitRects = {
        brake: { x: 0, y: 0, w: 0, h: 0 },
        gas: { x: 0, y: 0, w: 0, h: 0 },
        nitro: { x: 0, y: 0, w: 0, h: 0 },
        pause: { x: 0, y: 0, w: 0, h: 0 },
      };
    }

    ctx.restore();
    return this.hitRects;
  }
}
