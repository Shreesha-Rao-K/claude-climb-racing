import type { BridgeState, SeasonName, StageDef, StagePalette, TerrainSample } from '../core/types';
import { SEASON_PALETTES } from '../data/stages';
import {
  clamp,
  drawCrownIcon,
  drawStrokedText,
  FONT_DISPLAY,
  hash1,
  hash2,
  INK,
  lerp,
  lerpColor,
  roundRectPath,
  shadeColor,
} from './canvasUtils';

const SEASON_ORDER: SeasonName[] = ['spring', 'summer', 'autumn', 'winter'];

function lerpPalette(a: StagePalette, b: StagePalette, t: number): StagePalette {
  return {
    skyTop: lerpColor(a.skyTop, b.skyTop, t),
    skyBottom: lerpColor(a.skyBottom, b.skyBottom, t),
    horizonGlow: t < 0.5 ? a.horizonGlow : b.horizonGlow,
    farHill: lerpColor(a.farHill, b.farHill, t),
    midHill: lerpColor(a.midHill, b.midHill, t),
    soilTop: lerpColor(a.soilTop, b.soilTop, t),
    soilBottom: lerpColor(a.soilBottom, b.soilBottom, t),
    soilCrater: lerpColor(a.soilCrater, b.soilCrater, t),
    grassTop: lerpColor(a.grassTop, b.grassTop, t),
    grassBottom: lerpColor(a.grassBottom, b.grassBottom, t),
    grassOutline: lerpColor(a.grassOutline, b.grassOutline, t),
    grassTuft: lerpColor(a.grassTuft, b.grassTuft, t),
    bridgePlank: lerpColor(a.bridgePlank, b.bridgePlank, t),
    bridgeRail: lerpColor(a.bridgeRail, b.bridgeRail, t),
    bridgeCable: lerpColor(a.bridgeCable, b.bridgeCable, t),
    postWood: lerpColor(a.postWood, b.postWood, t),
    signWood: lerpColor(a.signWood, b.signWood, t),
    dustColor: lerpColor(a.dustColor, b.dustColor, t),
  };
}

/** Returns smoothly blended StagePalette (handles Seasons 4-biome cycling). */
export function resolveStagePalette(stage: StageDef, seasonBlend: number): StagePalette {
  if (stage.id !== 'seasons') return stage.palette;
  const wrapped = ((seasonBlend % 4) + 4) % 4;
  const idxA = Math.floor(wrapped) % 4;
  const idxB = (idxA + 1) % 4;
  const frac = wrapped - Math.floor(wrapped);
  // Hold each biome cleanly, then blend smoothly over the final 30% of each cycle
  const blendT = frac < 0.7 ? 0 : (frac - 0.7) / 0.3;
  return lerpPalette(
    SEASON_PALETTES[SEASON_ORDER[idxA]],
    SEASON_PALETTES[SEASON_ORDER[idxB]],
    blendT
  );
}

/** Draws sky gradient, celestial bodies, subtle clouds, and ambient parallax silhouettes. */
export function drawSkyAndBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stage: StageDef,
  palette: StagePalette,
  camX: number,
  camY: number,
  time: number,
  seasonBlend: number
): void {
  // Sky vertical gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(0.76, palette.skyBottom);
  skyGrad.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit horizon glow
  const glowGrad = ctx.createRadialGradient(
    w * 0.56,
    h * 0.32,
    w * 0.02,
    w * 0.56,
    h * 0.42,
    w * 0.65
  );
  glowGrad.addColorStop(0, palette.horizonGlow);
  glowGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, w, h);

  if (stage.id === 'moon') {
    drawMoonSky(ctx, w, h, camX, time);
    return;
  }

  if (stage.id === 'desert') {
    drawDesertBackdrop(ctx, w, h, palette, camX);
    return;
  }

  if (stage.id === 'arctic') {
    drawArcticBackdrop(ctx, w, h, palette, camX, time);
    return;
  }

  // Countryside & Seasons: clean open sky matching reference clarity with very subtle distant layers
  drawSoftClouds(ctx, w, h, camX, time, stage.id === 'seasons' ? 0.24 : 0.14);

  if (stage.id === 'seasons') {
    drawParallaxRidge(ctx, w, h, camX * 0.06, camY * 0.02, h * 0.72, 34, 0.0045, palette.farHill, 0.55);
    drawParallaxRidge(ctx, w, h, camX * 0.12 + 20, camY * 0.04, h * 0.78, 28, 0.0068, palette.midHill, 0.45);
    drawAmbientWeather(ctx, w, h, time, camX, seasonBlend);
  } else {
    // Very faint airy hill silhouette on Countryside so foreground bright green crest pops cleanly
    drawParallaxRidge(ctx, w, h, camX * 0.04, camY * 0.01, h * 0.75, 22, 0.0042, palette.farHill, 0.3);
  }
}

function drawMoonSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  camX: number,
  time: number
): void {
  // Deterministic starfield with subtle twinkle
  const starCount = 110;
  for (let i = 0; i < starCount; i++) {
    const sx = ((hash1(i * 3.17) * (w + 400) - camX * (0.04 + hash1(i * 9.7) * 0.08)) % (w + 400) + (w + 400)) % (w + 400) - 200;
    const sy = hash1(i * 7.41) * h * 0.78;
    const sr = 0.7 + hash1(i * 11.3) * 1.9;
    const twinkle = 0.55 + 0.45 * Math.sin(time * (1.2 + hash1(i * 2.1) * 2.4) + i);
    ctx.fillStyle = `rgba(240, 248, 255, ${twinkle.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Earth hanging serenely over the lunar horizon (clamped gently, never wraps/snaps negatively)
  const ex = clamp(w * 0.76 - camX * 0.015, w * 0.56, w * 0.84);
  const ey = h * 0.28;
  const er = Math.min(w, h) * 0.115;

  const halo = ctx.createRadialGradient(ex, ey, er * 0.7, ex, ey, er * 1.65);
  halo.addColorStop(0, 'rgba(95, 190, 255, 0.42)');
  halo.addColorStop(1, 'rgba(95, 190, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(ex, ey, er * 1.65, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, Math.PI * 2);
  ctx.clip();

  const ocean = ctx.createRadialGradient(ex - er * 0.35, ey - er * 0.35, er * 0.1, ex, ey, er);
  ocean.addColorStop(0, '#6bc8ff');
  ocean.addColorStop(0.55, '#196bd1');
  ocean.addColorStop(1, '#082552');
  ctx.fillStyle = ocean;
  ctx.fillRect(ex - er, ey - er, er * 2, er * 2);

  // Stylized continents
  ctx.fillStyle = '#48b865';
  ctx.beginPath();
  ctx.ellipse(ex - er * 0.22, ey - er * 0.15, er * 0.34, er * 0.22, -0.35, 0, Math.PI * 2);
  ctx.ellipse(ex + er * 0.28, ey + er * 0.18, er * 0.28, er * 0.2, 0.4, 0, Math.PI * 2);
  ctx.ellipse(ex + er * 0.12, ey - er * 0.46, er * 0.22, er * 0.11, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Swirled clouds
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.beginPath();
  ctx.ellipse(ex - er * 0.1, ey - er * 0.34, er * 0.55, er * 0.09, -0.18, 0, Math.PI * 2);
  ctx.ellipse(ex + er * 0.18, ey + er * 0.05, er * 0.48, er * 0.08, 0.15, 0, Math.PI * 2);
  ctx.ellipse(ex - er * 0.32, ey + er * 0.34, er * 0.42, er * 0.08, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Crescent shadow
  ctx.fillStyle = 'rgba(4, 10, 26, 0.62)';
  ctx.beginPath();
  ctx.arc(ex + er * 0.48, ey + er * 0.26, er * 1.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawParallaxRidge(ctx, w, h, camX * 0.06, 0, h * 0.72, 26, 0.005, '#2d3345', 0.85);
  drawParallaxRidge(ctx, w, h, camX * 0.12 + 40, 0, h * 0.78, 30, 0.007, '#3f4659', 0.7);
}

function drawDesertBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: StagePalette,
  camX: number
): void {
  // Warm desert sun
  const sx = w * 0.72;
  const sy = h * 0.22;
  const sunGrad = ctx.createRadialGradient(sx, sy, 10, sx, sy, 105);
  sunGrad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
  sunGrad.addColorStop(0.32, 'rgba(255, 232, 130, 0.65)');
  sunGrad.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sx, sy, 105, 0, Math.PI * 2);
  ctx.fill();

  // Distant sandstone mesas
  ctx.save();
  ctx.fillStyle = palette.farHill;
  ctx.globalAlpha = 0.6;
  const tileW = 420;
  const offset = ((camX * 2.2) % tileW + tileW) % tileW;
  for (let x = -offset - tileW; x < w + tileW; x += tileW) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, h * 0.68);
    ctx.lineTo(x + 55, h * 0.66);
    ctx.lineTo(x + 82, h * 0.54);
    ctx.lineTo(x + 178, h * 0.54);
    ctx.lineTo(x + 206, h * 0.65);
    ctx.lineTo(x + 275, h * 0.67);
    ctx.lineTo(x + 305, h * 0.59);
    ctx.lineTo(x + 365, h * 0.59);
    ctx.lineTo(x + 392, h * 0.68);
    ctx.lineTo(x + tileW, h * 0.68);
    ctx.lineTo(x + tileW, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  drawParallaxRidge(ctx, w, h, camX * 0.14, 0, h * 0.72, 26, 0.0046, palette.midHill, 0.55);
}

function drawArcticBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: StagePalette,
  camX: number,
  time: number
): void {
  // Jagged snow-capped mountain range
  const tileW = 360;
  const offset = ((camX * 2.4) % tileW + tileW) % tileW;
  for (let x = -offset - tileW; x < w + tileW; x += tileW) {
    ctx.fillStyle = palette.farHill;
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, h * 0.68);
    ctx.lineTo(x + 95, h * 0.44);
    ctx.lineTo(x + 185, h * 0.64);
    ctx.lineTo(x + 270, h * 0.48);
    ctx.lineTo(x + tileW, h * 0.68);
    ctx.lineTo(x + tileW, h);
    ctx.closePath();
    ctx.fill();

    // Crisp sunlit snow caps
    ctx.fillStyle = 'rgba(244, 251, 255, 0.78)';
    ctx.beginPath();
    ctx.moveTo(x + 95, h * 0.44);
    ctx.lineTo(x + 132, h * 0.525);
    ctx.lineTo(x + 110, h * 0.51);
    ctx.lineTo(x + 92, h * 0.53);
    ctx.lineTo(x + 70, h * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 270, h * 0.48);
    ctx.lineTo(x + 305, h * 0.56);
    ctx.lineTo(x + 280, h * 0.545);
    ctx.lineTo(x + 245, h * 0.54);
    ctx.closePath();
    ctx.fill();
  }

  // Gentle falling snowflakes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  for (let i = 0; i < 48; i++) {
    const speed = 18 + hash1(i * 5.2) * 32;
    const x = (((hash1(i * 11.7) * (w + 160) - camX * 14 + Math.sin(time * 0.8 + i) * 26) % (w + 160)) + (w + 160)) % (w + 160) - 80;
    const y = (((hash1(i * 3.9) * h + time * speed) % (h + 20)) + (h + 20)) % (h + 20) - 10;
    const r = 1.3 + hash1(i * 8.3) * 2.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAmbientWeather(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  camX: number,
  seasonBlend: number
): void {
  const s = ((seasonBlend % 4) + 4) % 4;
  // Spring petals (0..1), Autumn leaves (2..3), Winter snow (3..4)
  if (s >= 0.8 && s < 1.9) return;
  const isSpring = s < 0.8;
  const isAutumn = s >= 1.9 && s < 2.9;
  const count = isSpring ? 24 : isAutumn ? 26 : 42;

  ctx.save();
  for (let i = 0; i < count; i++) {
    const speed = isSpring ? 24 : isAutumn ? 34 : 30;
    const x = (((hash1(i * 13.7) * (w + 160) - camX * 16 + Math.sin(time * 1.4 + i) * 32) % (w + 160)) + (w + 160)) % (w + 160) - 80;
    const y = (((hash1(i * 4.3) * h + time * (speed + hash1(i) * 18)) % (h + 20)) + (h + 20)) % (h + 20) - 10;
    if (isSpring) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 182, 210, 0.78)' : 'rgba(255, 224, 238, 0.75)';
      ctx.beginPath();
      ctx.ellipse(x, y, 3.8, 2.2, time + i, 0, Math.PI * 2);
      ctx.fill();
    } else if (isAutumn) {
      ctx.fillStyle = i % 3 === 0 ? '#e36b24' : i % 3 === 1 ? '#f2a529' : '#c93a20';
      ctx.beginPath();
      ctx.ellipse(x, y, 4.8, 2.5, time * 1.6 + i, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + hash1(i * 7.1) * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSoftClouds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  camX: number,
  time: number,
  alpha: number
): void {
  ctx.save();
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  const span = w + 360;
  for (let i = 0; i < 6; i++) {
    const cx = (((hash1(i * 19.3) * span - camX * 1.4 - time * 3) % span) + span) % span - 180;
    const cy = h * (0.14 + hash1(i * 7.7) * 0.24);
    const s = 0.7 + hash1(i * 11.1) * 0.7;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 24 * s, cy + 4 * s, 30 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26 * s, cy + 4 * s, 34 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParallaxRidge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  offsetX: number,
  offsetY: number,
  baseY: number,
  amp: number,
  freq: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const step = 18;
  for (let x = 0; x <= w + step; x += step) {
    const wx = x + offsetX * 26;
    const y =
      baseY -
      offsetY +
      Math.sin(wx * freq) * amp +
      Math.sin(wx * freq * 0.43 + 2.1) * (amp * 0.55);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Splits terrain samples into contiguous non-gap solid ground spans so canyon chasms stay open. */
function splitTerrainSpans(samples: TerrainSample[]): TerrainSample[][] {
  const spans: TerrainSample[][] = [];
  let current: TerrainSample[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.isGap) {
      if (current.length >= 2) spans.push(current);
      current = [];
    } else {
      current.push(s);
    }
  }
  if (current.length >= 2) spans.push(current);
  return spans;
}

/**
 * Draws solid rolling terrain polygons with cratered earth texture (gated by drawDirt),
 * bright lime grass crust with dark outline, slope-aligned grass tufts, and chasm walls.
 * Expects ctx already transformed to WORLD space (1 unit = 1 meter, +Y down).
 */
export function drawTerrain(
  ctx: CanvasRenderingContext2D,
  samples: TerrainSample[],
  stage: StageDef,
  palette: StagePalette,
  viewBottomWorldY: number,
  viewTopWorldY: number,
  drawDirt: boolean
): void {
  if (samples.length < 2) return;
  const spans = splitTerrainSpans(samples);
  const crustThickness = 0.44;
  const outlineW = 0.095;
  const bottomY = viewBottomWorldY + 14;
  const pattern = drawDirt ? getSoilCraterPattern(ctx) : null;

  for (const span of spans) {
    const minX = span[0].x;
    const maxX = span[span.length - 1].x;

    // 1. Desert background cacti planted subtly behind crest
    if (stage.id === 'desert') {
      drawDesertCacti(ctx, span, palette);
    }

    // 2. Soil fill clipped polygon (terrain-anchored depth bands — never slides with camera!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(span[0].x, bottomY);
    for (let i = 0; i < span.length; i++) {
      ctx.lineTo(span[i].x, span[i].y);
    }
    ctx.lineTo(span[span.length - 1].x, bottomY);
    ctx.closePath();
    ctx.fillStyle = palette.soilBottom;
    ctx.fill();

    // Dark side cliff rim shading inside canyon edges
    ctx.save();
    ctx.clip();

    // Terrain-following soil depth bands anchored strictly to the hilltop profile
    const buildSurfacePath = () => {
      ctx.beginPath();
      ctx.moveTo(span[0].x, span[0].y);
      for (let i = 1; i < span.length; i++) {
        ctx.lineTo(span[i].x, span[i].y);
      }
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    buildSurfacePath();
    ctx.strokeStyle = lerpColor(palette.soilTop, palette.soilBottom, 0.68);
    ctx.lineWidth = 17;
    ctx.stroke();

    buildSurfacePath();
    ctx.strokeStyle = lerpColor(palette.soilTop, palette.soilBottom, 0.34);
    ctx.lineWidth = 9.5;
    ctx.stroke();

    buildSurfacePath();
    ctx.strokeStyle = palette.soilTop;
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // Subtle shadowed band directly beneath grass crust (gives 3D overhang depth!)
    ctx.beginPath();
    ctx.moveTo(span[0].x, span[0].y + crustThickness * 0.65);
    for (let i = 1; i < span.length; i++) {
      ctx.lineTo(span[i].x, span[i].y + crustThickness * 0.65);
    }
    ctx.strokeStyle = 'rgba(20, 14, 8, 0.34)';
    ctx.lineWidth = 0.46;
    ctx.stroke();

    // 3. Recessed circular soil crater/pebble dimples (cached seamless 512x512 tile!)
    if (drawDirt) {
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(minX - 0.5, viewTopWorldY - 2, maxX - minX + 1, bottomY - viewTopWorldY + 4);
      } else {
        drawSoilCraters(ctx, minX, maxX, viewTopWorldY, viewBottomWorldY + 2, palette);
      }
    }

    // Vertical dark rim on canyon drop-offs
    ctx.strokeStyle = 'rgba(18, 12, 6, 0.52)';
    ctx.lineWidth = 0.28;
    ctx.beginPath();
    ctx.moveTo(span[0].x, span[0].y);
    ctx.lineTo(span[0].x, bottomY);
    ctx.moveTo(span[span.length - 1].x, span[span.length - 1].y);
    ctx.lineTo(span[span.length - 1].x, bottomY);
    ctx.stroke();
    ctx.restore();

    // 4. Crisp outline on soil side cliffs
    ctx.strokeStyle = palette.grassOutline;
    ctx.lineWidth = outlineW;
    ctx.beginPath();
    ctx.moveTo(span[0].x, span[0].y + 0.15);
    ctx.lineTo(span[0].x, bottomY);
    ctx.moveTo(span[span.length - 1].x, span[span.length - 1].y + 0.15);
    ctx.lineTo(span[span.length - 1].x, bottomY);
    ctx.stroke();

    // 5. Grass/Snow/Sand/Regolith crust band along hilltop (world-locked bevel, zero span-avg shimmer!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(span[0].x, span[0].y);
    for (let i = 1; i < span.length; i++) {
      ctx.lineTo(span[i].x, span[i].y);
    }
    for (let i = span.length - 1; i >= 0; i--) {
      ctx.lineTo(span[i].x, span[i].y + crustThickness);
    }
    ctx.closePath();
    ctx.fillStyle = palette.grassBottom;
    ctx.fill();

    ctx.clip();
    ctx.beginPath();
    for (let i = 0; i < span.length; i++) {
      if (i === 0) ctx.moveTo(span[i].x, span[i].y);
      else ctx.lineTo(span[i].x, span[i].y);
    }
    ctx.strokeStyle = palette.grassTop;
    ctx.lineWidth = crustThickness * 1.15;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Bright upper highlight lip (extra crisp pop!)
    ctx.beginPath();
    for (let i = 0; i < span.length; i++) {
      if (i === 0) ctx.moveTo(span[i].x, span[i].y + 0.08);
      else ctx.lineTo(span[i].x, span[i].y + 0.08);
    }
    ctx.strokeStyle = shadeColor(palette.grassTop, 0.25);
    ctx.lineWidth = 0.14;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Dark outline top & bottom of grass crust
    ctx.beginPath();
    for (let i = 0; i < span.length; i++) {
      if (i === 0) ctx.moveTo(span[i].x, span[i].y);
      else ctx.lineTo(span[i].x, span[i].y);
    }
    ctx.strokeStyle = palette.grassOutline;
    ctx.lineWidth = outlineW;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < span.length; i++) {
      if (i === 0) ctx.moveTo(span[i].x, span[i].y + crustThickness);
      else ctx.lineTo(span[i].x, span[i].y + crustThickness);
    }
    ctx.strokeStyle = 'rgba(22, 32, 12, 0.65)';
    ctx.lineWidth = outlineW * 0.68;
    ctx.stroke();

    // 6. Stylized slope-aligned grass tuft sprigs (exact Countryside look!)
    drawGrassTufts(ctx, span, stage, palette);

    ctx.restore();
  }
}

const SOIL_TILE_PX = 512;
const SOIL_TILE_WORLD_METERS = 10.4; // 4 x 4 grid of 2.6m cells
let cachedCraterTile: HTMLCanvasElement | null = null;
const craterPatternByCtx = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();

function getSoilCraterTile(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedCraterTile) return cachedCraterTile;

  const tile = document.createElement('canvas');
  tile.width = SOIL_TILE_PX;
  tile.height = SOIL_TILE_PX;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const cells = 4;
  const cellPx = SOIL_TILE_PX / cells;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const hVal = hash2(gx * 1.13 + 7.1, gy * 2.07 + 3.3);
      if (hVal < 0.2) continue;
      const cx = (gx + 0.2 + hash2(gx + 1, gy + 11) * 0.6) * cellPx;
      const cy = (gy + 0.2 + hash2(gx + 17, gy + 2) * 0.6) * cellPx;
      const r = (0.14 + hash2(gx + 5, gy + 29) * 0.21) * cellPx;

      // Wrap-stamp across tile edges for completely seamless repeating soil dimples
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const px = cx + ox * SOIL_TILE_PX;
          const py = cy + oy * SOIL_TILE_PX;
          if (px + r < 0 || px - r > SOIL_TILE_PX || py + r < 0 || py - r > SOIL_TILE_PX) {
            continue;
          }
          tctx.fillStyle = 'rgba(18, 11, 5, 0.26)';
          tctx.beginPath();
          tctx.arc(px, py, r, 0, Math.PI * 2);
          tctx.fill();

          tctx.fillStyle = 'rgba(10, 6, 2, 0.24)';
          tctx.beginPath();
          tctx.arc(px, py, r * 0.96, Math.PI * 0.9, Math.PI * 1.85);
          tctx.fill();

          tctx.strokeStyle = 'rgba(255, 240, 215, 0.14)';
          tctx.lineWidth = r * 0.14;
          tctx.beginPath();
          tctx.arc(px, py, r * 0.92, Math.PI * 0.08, Math.PI * 0.86);
          tctx.stroke();
        }
      }
    }
  }

  cachedCraterTile = tile;
  return tile;
}

function getSoilCraterPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (craterPatternByCtx.has(ctx)) {
    return craterPatternByCtx.get(ctx) ?? null;
  }
  const tile = getSoilCraterTile();
  if (!tile || typeof ctx.createPattern !== 'function') return null;
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern && typeof DOMMatrix !== 'undefined' && typeof pattern.setTransform === 'function') {
    const scale = SOIL_TILE_WORLD_METERS / SOIL_TILE_PX;
    pattern.setTransform(new DOMMatrix().scale(scale, scale));
    craterPatternByCtx.set(ctx, pattern);
    return pattern;
  }
  craterPatternByCtx.set(ctx, null);
  return null;
}

function drawSoilCraters(
  ctx: CanvasRenderingContext2D,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  palette: StagePalette
): void {
  ctx.save();
  const cell = 2.6;
  const x0 = Math.floor(minX / cell);
  const x1 = Math.ceil(maxX / cell);
  const y0 = Math.floor((minY - 2) / cell);
  const y1 = Math.ceil((maxY + 2) / cell);

  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      const hVal = hash2(gx * 1.13, gy * 2.07);
      if (hVal < 0.24) continue;
      const cx = (gx + 0.22 + hash2(gx, gy + 11) * 0.56) * cell;
      const cy = (gy + 0.22 + hash2(gx + 17, gy) * 0.56) * cell;
      const r = 0.38 + hash2(gx + 5, gy + 29) * 0.56;

      // Soft recessed dark dimple body
      ctx.fillStyle = palette.soilCrater;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Inner upper-left cast shadow crescent (gives signature HCR concave pebble look!)
      ctx.fillStyle = '#120b05';
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.96, Math.PI * 0.9, Math.PI * 1.85);
      ctx.fill();

      // Soft lower-right highlight rim
      ctx.strokeStyle = shadeColor(palette.soilTop, 0.22);
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 0.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.92, Math.PI * 0.08, Math.PI * 0.86);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawGrassTufts(
  ctx: CanvasRenderingContext2D,
  span: TerrainSample[],
  stage: StageDef,
  palette: StagePalette
): void {
  if (stage.id === 'moon') {
    // Small crater pebble rims on lunar regolith
    for (let i = 2; i < span.length - 2; i += 4) {
      const s = span[i];
      if (hash1(Math.round(s.x * 10)) < 0.62) continue;
      ctx.save();
      ctx.translate(s.x, s.y + 0.04);
      ctx.rotate(Math.atan(s.slope));
      ctx.fillStyle = '#9aa1b0';
      ctx.strokeStyle = palette.grassOutline;
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.arc(0, 0, 0.15 + hash1(s.x) * 0.1, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  for (let i = 1; i < span.length - 1; i++) {
    const s = span[i];
    const bucket = Math.floor(s.x * 0.6);
    if (i > 1 && Math.floor(span[i - 1].x * 0.6) === bucket) continue;
    const r = hash1(bucket * 13.37);
    if (r < 0.42) continue;

    const angle = Math.atan(s.slope);
    const scale = 0.72 + hash1(bucket * 7.11) * 0.52;

    ctx.save();
    ctx.translate(s.x, s.y + 0.05);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    ctx.fillStyle = stage.id === 'seasons' ? palette.grassTop : palette.grassTuft;
    ctx.strokeStyle = palette.grassOutline;
    ctx.lineWidth = 0.065;
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(-0.34, 0.06);
    ctx.lineTo(-0.24, -0.26);
    ctx.lineTo(-0.08, -0.05);
    ctx.lineTo(0.02, -0.34);
    ctx.lineTo(0.14, -0.05);
    ctx.lineTo(0.28, -0.24);
    ctx.lineTo(0.36, 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Occasional tiny blossom on Seasons spring
    if (stage.id === 'seasons' && r > 0.78) {
      ctx.fillStyle = palette.grassTuft;
      ctx.beginPath();
      ctx.arc(0.02, -0.3, 0.09, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawDesertCacti(
  ctx: CanvasRenderingContext2D,
  span: TerrainSample[],
  palette: StagePalette
): void {
  for (let i = 3; i < span.length - 3; i++) {
    const s = span[i];
    const bucket = Math.floor(s.x / 18);
    if (Math.floor(span[i - 1].x / 18) === bucket) continue;
    if (hash1(bucket * 29.3) < 0.48) continue;

    const scale = 0.8 + hash1(bucket * 5.7) * 0.55;
    ctx.save();
    ctx.translate(s.x, s.y + 0.15);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#4e9143';
    ctx.strokeStyle = palette.grassOutline;
    ctx.lineWidth = 0.08;
    ctx.lineCap = 'round';

    // Trunk
    roundRectPath(ctx, -0.18, -2.0, 0.36, 2.2, 0.18);
    ctx.fill();
    ctx.stroke();

    // Left arm
    ctx.beginPath();
    ctx.moveTo(-0.14, -0.95);
    ctx.lineTo(-0.56, -0.95);
    ctx.quadraticCurveTo(-0.68, -0.95, -0.68, -1.15);
    ctx.lineTo(-0.68, -1.55);
    ctx.strokeStyle = palette.grassOutline;
    ctx.lineWidth = 0.34;
    ctx.stroke();
    ctx.strokeStyle = '#4e9143';
    ctx.lineWidth = 0.19;
    ctx.stroke();

    // Right arm
    ctx.beginPath();
    ctx.moveTo(0.14, -1.25);
    ctx.lineTo(0.56, -1.25);
    ctx.quadraticCurveTo(0.68, -1.25, 0.68, -1.42);
    ctx.lineTo(0.68, -1.78);
    ctx.strokeStyle = palette.grassOutline;
    ctx.lineWidth = 0.34;
    ctx.stroke();
    ctx.strokeStyle = '#4e9143';
    ctx.lineWidth = 0.19;
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Draws flexing wooden rope suspension bridges using exact Box2D plank coordinates & angles.
 * Expects ctx already transformed to WORLD space (1 unit = 1 meter, +Y down).
 */
export function drawBridges(
  ctx: CanvasRenderingContext2D,
  bridges: BridgeState[],
  palette: StagePalette
): void {
  for (const bridge of bridges) {
    const postH = Math.max(1.2, bridge.postHeight || 1.6);
    const leftTopX = bridge.startX - 0.15;
    const leftTopY = bridge.startY - postH;
    const rightTopX = bridge.endX + 0.15;
    const rightTopY = bridge.endY - postH;

    ctx.save();

    // Back anchor ropes extending down into ground behind posts
    ctx.strokeStyle = palette.bridgeCable;
    ctx.lineWidth = 0.08;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bridge.startX - 1.5, bridge.startY + 0.2);
    ctx.lineTo(leftTopX, leftTopY + 0.18);
    ctx.moveTo(bridge.endX + 1.5, bridge.endY + 0.2);
    ctx.lineTo(rightTopX, rightTopY + 0.18);
    ctx.stroke();

    // Upper sagging handrail rope anchored along each plank's surface normal
    if (bridge.planks.length > 0) {
      const railH = postH * 0.62;
      const cablePts: Array<{ x: number; y: number }> = [{ x: leftTopX, y: leftTopY + 0.2 }];
      for (let i = 0; i < bridge.planks.length; i++) {
        const p = bridge.planks[i];
        cablePts.push({
          x: p.x + Math.sin(p.angle) * railH,
          y: p.y - Math.cos(p.angle) * railH,
        });
      }
      cablePts.push({ x: rightTopX, y: rightTopY + 0.2 });

      // Vertical suspender cords from upper cable down to plank deck
      ctx.strokeStyle = 'rgba(30, 24, 18, 0.72)';
      ctx.lineWidth = 0.045;
      ctx.beginPath();
      for (let i = 0; i < bridge.planks.length; i += 2) {
        const p = bridge.planks[i];
        const topPt = cablePts[i + 1];
        const deckX = p.x + Math.sin(p.angle) * (p.halfH * 0.4);
        const deckY = p.y - Math.cos(p.angle) * (p.halfH * 0.4);
        ctx.moveTo(topPt.x, topPt.y);
        ctx.lineTo(deckX, deckY);
      }
      ctx.stroke();

      // Main upper rope
      ctx.strokeStyle = palette.bridgeCable;
      ctx.lineWidth = 0.085 + bridge.stress * 0.015;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cablePts[0].x, cablePts[0].y);
      for (let i = 1; i < cablePts.length; i++) {
        ctx.lineTo(cablePts[i].x, cablePts[i].y);
      }
      ctx.stroke();

      // Lower deck cable running tightly underneath all planks
      ctx.strokeStyle = palette.bridgeCable;
      ctx.lineWidth = 0.11;
      ctx.beginPath();
      ctx.moveTo(bridge.startX - 0.1, bridge.startY + 0.12);
      for (let i = 0; i < bridge.planks.length; i++) {
        const p = bridge.planks[i];
        ctx.lineTo(p.x, p.y + p.halfH * 0.4);
      }
      ctx.lineTo(bridge.endX + 0.1, bridge.endY + 0.12);
      ctx.stroke();
    }

    // Wooden anchor cliff posts
    drawBridgePost(ctx, leftTopX, bridge.startY + 0.35, postH + 0.35, palette);
    drawBridgePost(ctx, rightTopX, bridge.endY + 0.35, postH + 0.35, palette);

    // Individual flexing wooden planks at exact physics transforms
    for (let i = 0; i < bridge.planks.length; i++) {
      const p = bridge.planks[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      const pw = p.halfW * 2.04;
      const ph = Math.max(0.24, p.halfH * 2.2);

      // Slight warm wood tone variance per plank
      const tint = (i % 2 === 0 ? 0.06 : -0.05);
      const fill = shadeColor(palette.bridgePlank, tint);

      roundRectPath(ctx, -pw * 0.5, -ph * 0.5, pw, ph, 0.05);
      ctx.fillStyle = fill;
      ctx.fill();

      // Top highlight plank face
      ctx.fillStyle = shadeColor(palette.bridgePlank, 0.24);
      ctx.fillRect(-pw * 0.46, -ph * 0.44, pw * 0.92, ph * 0.32);

      // Dark wood outline
      roundRectPath(ctx, -pw * 0.5, -ph * 0.5, pw, ph, 0.05);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.065;
      ctx.stroke();

      // End rivet nails
      ctx.fillStyle = '#25211c';
      ctx.beginPath();
      ctx.arc(-pw * 0.34, 0, 0.036, 0, Math.PI * 2);
      ctx.arc(pw * 0.34, 0, 0.036, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }
}

function drawBridgePost(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  bottomY: number,
  height: number,
  palette: StagePalette
): void {
  const pw = 0.34;
  ctx.save();
  const grad = ctx.createLinearGradient(centerX - pw * 0.5, 0, centerX + pw * 0.5, 0);
  grad.addColorStop(0, shadeColor(palette.postWood, 0.16));
  grad.addColorStop(1, shadeColor(palette.postWood, -0.22));
  ctx.fillStyle = grad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.075;
  roundRectPath(ctx, centerX - pw * 0.5, bottomY - height, pw, height, 0.06);
  ctx.fill();
  ctx.stroke();

  // Rope knot collar wrapping near top of post
  ctx.fillStyle = '#b9935a';
  roundRectPath(ctx, centerX - pw * 0.62, bottomY - height + 0.16, pw * 1.24, 0.18, 0.05);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Draws wooden 100m distance signs, red 1000m target flag, and gold crown BEST flag. */
export function drawWorldLandmarks(
  ctx: CanvasRenderingContext2D,
  minWorldX: number,
  maxWorldX: number,
  getGroundY: (x: number) => number,
  targetDistance: number,
  bestDistance: number,
  signStep: number,
  palette: StagePalette,
  time: number,
  bridges: BridgeState[] = []
): void {
  const inBridgeSpan = (wx: number) =>
    bridges.some((b) => wx >= b.startX - 1.5 && wx <= b.endX + 1.5);

  const step = Math.max(50, signStep || 100);
  const startSign = Math.max(step, Math.floor(minWorldX / step) * step);

  for (let d = startSign; d <= maxWorldX; d += step) {
    if (inBridgeSpan(d)) continue;
    const gy = getGroundY(d);
    if (!Number.isFinite(gy)) continue;
    if (d === targetDistance) continue; // Red flag owns target mark
    drawDistanceSign(ctx, d, gy, `${d}m`, palette);
  }

  // Red 1000m goal pennant flag
  if (targetDistance >= minWorldX - 4 && targetDistance <= maxWorldX + 4 && !inBridgeSpan(targetDistance)) {
    const gy = getGroundY(targetDistance);
    if (Number.isFinite(gy)) {
      drawTargetFlag(ctx, targetDistance, gy, `${targetDistance}m`, time);
    }
  }

  // Gold crown BEST distance marker flag
  if (
    bestDistance >= 10 &&
    bestDistance >= minWorldX - 4 &&
    bestDistance <= maxWorldX + 4 &&
    !inBridgeSpan(bestDistance)
  ) {
    const gy = getGroundY(bestDistance);
    if (Number.isFinite(gy)) {
      drawBestFlag(ctx, bestDistance, gy, `${Math.round(bestDistance)}m`, time);
    }
  }
}

function drawDistanceSign(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  label: string,
  palette: StagePalette
): void {
  ctx.save();
  ctx.translate(x, groundY);
  // Post
  ctx.fillStyle = palette.postWood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.065;
  ctx.fillRect(-0.09, -1.9, 0.18, 2.05);
  ctx.strokeRect(-0.09, -1.9, 0.18, 2.05);

  // Wooden signboard
  const boardW = label.length >= 4 ? 1.8 : 1.5;
  roundRectPath(ctx, -boardW * 0.5, -2.5, boardW, 0.78, 0.12);
  ctx.fillStyle = palette.signWood;
  ctx.fill();
  ctx.stroke();

  // Nail rivets
  ctx.fillStyle = '#2d241b';
  ctx.beginPath();
  ctx.arc(-boardW * 0.4, -2.11, 0.045, 0, Math.PI * 2);
  ctx.arc(boardW * 0.4, -2.11, 0.045, 0, Math.PI * 2);
  ctx.fill();

  // Render crisp sign text at pixel font size via temporary inverse scale (avoids DirectWrite sub-1px kerning quirks)
  ctx.save();
  ctx.translate(0, -2.09);
  ctx.scale(1 / 32, 1 / 32);
  ctx.font = `900 16px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff9df';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeText(label, 0, 0);
  ctx.fillText(label, 0, 0);
  ctx.restore();
  ctx.restore();
}

function drawTargetFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  label: string,
  time: number
): void {
  ctx.save();
  ctx.translate(x, groundY);
  const wave = Math.sin(time * 5.2) * 0.14;

  // White/steel flagpole
  ctx.fillStyle = '#eef2f5';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.06;
  ctx.fillRect(-0.07, -3.55, 0.14, 3.7);
  ctx.strokeRect(-0.07, -3.55, 0.14, 3.7);

  // Red pennant fluttering
  ctx.fillStyle = '#e62c22';
  ctx.beginPath();
  ctx.moveTo(0.06, -3.45);
  ctx.quadraticCurveTo(0.95, -3.45 + wave, 1.85, -3.0 + wave * 1.4);
  ctx.lineTo(0.06, -2.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden finial ball
  ctx.fillStyle = '#ffd629';
  ctx.beginPath();
  ctx.arc(0, -3.62, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(0.9, -3.95);
  ctx.scale(1 / 32, 1 / 32);
  drawStrokedText(ctx, label, 0, 0, {
    size: 22,
    font: `900 22px ${FONT_DISPLAY}`,
    fill: '#ffffff',
    stroke: INK,
    lineWidth: 4.2,
  });
  ctx.restore();
  ctx.restore();
}

function drawBestFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  label: string,
  time: number
): void {
  ctx.save();
  ctx.translate(x, groundY);
  const bob = Math.sin(time * 3.4) * 0.06;

  ctx.fillStyle = '#d9b532';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.055;
  ctx.fillRect(-0.06, -2.95, 0.12, 3.1);
  ctx.strokeRect(-0.06, -2.95, 0.12, 3.1);

  drawCrownIcon(ctx, 0, -3.22 + bob, 0.92, 0.62);
  ctx.save();
  ctx.translate(0, -3.72 + bob);
  ctx.scale(1 / 32, 1 / 32);
  drawStrokedText(ctx, 'BEST', 0, 0, {
    size: 14,
    font: `900 14px ${FONT_DISPLAY}`,
    fill: '#ffe45e',
    stroke: INK,
    lineWidth: 3.2,
  });
  ctx.restore();
  ctx.save();
  ctx.translate(0, -2.4);
  ctx.scale(1 / 32, 1 / 32);
  drawStrokedText(ctx, label, 0, 0, {
    size: 15,
    font: `900 15px ${FONT_DISPLAY}`,
    fill: '#ffffff',
    stroke: INK,
    lineWidth: 3.2,
  });
  ctx.restore();
  ctx.restore();
}

/**
 * Renders a crisp live Stage Preview thumbnail for the STAGE carousel cards.
 * Seasons renders the iconic 4-vertical-biome split matching 25_stage_seasons.jpg!
 */
export function drawStagePreview(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stage: StageDef,
  _bestDistance = 0,
  time = 0
): void {
  ctx.save();
  if (stage.id === 'seasons') {
    const bandW = w / 4;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(i * bandW, 0, bandW + 0.5, h);
      ctx.clip();
      const pal = SEASON_PALETTES[SEASON_ORDER[i]];
      renderSingleStageThumb(ctx, w, h, stage, pal, time + i, i);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  renderSingleStageThumb(ctx, w, h, stage, stage.palette, time, 0);
  ctx.restore();
}

function renderSingleStageThumb(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stage: StageDef,
  palette: StagePalette,
  time: number,
  seasonBlend = 0
): void {
  drawSkyAndBackground(ctx, w, h, stage, palette, 2.5, 0, time, seasonBlend);

  // Rolling iconic hill silhouette
  const pts: Array<{ x: number; y: number }> = [];
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * w;
    const y =
      h * 0.68 -
      Math.sin(t * Math.PI * 1.15 - 0.15) * (h * 0.16) -
      Math.cos(t * Math.PI * 2.4) * (h * 0.06);
    pts.push({ x, y });
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.lineTo(w, h);
  ctx.closePath();

  const sg = ctx.createLinearGradient(0, h * 0.45, 0, h);
  sg.addColorStop(0, palette.soilTop);
  sg.addColorStop(1, palette.soilBottom);
  ctx.fillStyle = sg;
  ctx.fill();

  ctx.clip();
  // Subtle crater dots inside preview
  ctx.fillStyle = palette.soilCrater;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 14; i++) {
    const cx = hash1(i * 19.1) * w;
    const cy = h * 0.58 + hash1(i * 7.3) * h * 0.42;
    const r = lerp(5, 13, hash1(i * 3.7));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crust highlight + outline
  const crustH = clamp(h * 0.075, 7, 13);
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    ctx.lineTo(pts[i].x, pts[i].y + crustH);
  }
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.8);
  cg.addColorStop(0, palette.grassTop);
  cg.addColorStop(1, palette.grassBottom);
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = palette.grassOutline;
  ctx.lineWidth = 2;
  ctx.stroke();
}
