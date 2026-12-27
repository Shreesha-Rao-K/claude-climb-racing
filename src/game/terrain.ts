import { clamp, fbm1D, hash01, lerp, smoothstep, stringToSeed } from '../core/rng';
import type { StageDef, StageId, TerrainSample } from '../core/types';
import { STAGES_BY_ID } from '../data/stages';

export interface BridgePlan {
  id: number;
  startX: number;
  endX: number;
  startY: number;
  endY: number;
  width: number;
  plankCount: number;
  canyonDepth: number;
  sag: number;
  postHeight: number;
}

const CANYON_DEPTH = 24;
const APPROACH_BLEND_DIST = 12.0;
const MIN_X = -20;

/**
 * Deterministic procedural terrain generator.
 * All returned heights (`y`) use Canvas orientation in SI meters:
 *   - `y = 0` at spawn (`x = 0`)
 *   - negative `y` = UP (hill peak)
 *   - positive `y` = DOWN (valley / canyon bottom)
 */
export class TerrainGenerator {
  readonly stage: StageDef;
  readonly seed: number;
  private bridges: BridgePlan[] = [];
  private generatedBridgeX = 0;
  private nextBridgeId = 1;

  constructor(stageId: StageId, runSeed = 0) {
    this.stage = STAGES_BY_ID[stageId] ?? STAGES_BY_ID.countryside;
    this.seed = (stringToSeed(`hcr-stage-${this.stage.id}`) ^ (runSeed >>> 0)) >>> 0;
    this.generatedBridgeX = this.stage.bridgeStartDist - 2;
    if (this.stage.hasBridges) {
      this.ensureBridgesUpTo(420);
    }
  }

  /**
   * Computes smooth base hill height (no canyon carving) in Canvas +Y DOWN meters.
   */
  private baseHeight(x: number): number {
    if (!Number.isFinite(x)) return 0;

    // Gentle safe spawn area so wheels sit solidly on nearly flat ground at x = 0.
    const safeBlend = smoothstep(7, 46, x);
    if (x <= 0) {
      // Flat deck behind spawn rising gently toward a natural backstop hill.
      const backRise = smoothstep(-2, -18, x);
      return -backRise * 5.2;
    }

    const diff = smoothstep(25, 1100, x);
    const ampScale = this.stage.hillAmp * (0.48 + diff * 0.72);
    const rough = this.stage.roughness;

    // Broad rolling hills (authentic HCR wavelength ~35-70m).
    const longWave =
      Math.sin(x * 0.052 + 0.35) * 2.15 +
      Math.sin(x * 0.023 + 1.1) * 3.1 * (0.4 + diff * 0.6);

    // Medium playful crests & bowls (like exact_flip_air.jpg and 08_play_airtime.jpg).
    const midWave =
      Math.sin(x * 0.115 - 0.5) * (1.25 + diff * 1.1) * rough +
      Math.cos(x * 0.178 + 0.9) * (0.55 + diff * 0.65) * rough;

    // Deterministic organic variation via fBM (smooth, never jagged spikes).
    const noise = fbm1D(x * 0.032, 3, this.seed) * (2.6 + diff * 3.2) * rough;

    // Subtle overall climb trend past 120m so climbs feel rewarding.
    const gentleTrend = -smoothstep(120, 1200, x) * 14.0 * (this.stage.id === 'moon' ? 0.45 : 1.0);

    // Negative Y is uphill in Canvas coords.
    const raw = (longWave + midWave + noise) * ampScale + gentleTrend;
    const height = raw * safeBlend;

    // Guarantee gentle readable rise on approach to first fuel/bridge stretch (~60-100m).
    const earlyWave = Math.sin(x * 0.095) * 0.9 * smoothstep(8, 28, x) * (1 - smoothstep(75, 110, x));
    return clamp(height + earlyWave, -140, 140);
  }

  ensureBridgesUpTo(maxX: number): void {
    if (!this.stage.hasBridges) return;
    while (this.generatedBridgeX < maxX) {
      const idx = this.nextBridgeId;
      const startX =
        idx === 1
          ? this.stage.bridgeStartDist + (hash01(idx, this.seed + 17) - 0.5) * 4
          : this.generatedBridgeX +
            lerp(
              this.stage.bridgeIntervalMin,
              this.stage.bridgeIntervalMax,
              hash01(idx, this.seed + 31)
            );

      const width = lerp(14.5, 17.5, hash01(idx, this.seed + 53));
      const plankCount = width > 16 ? 16 : 14;
      const endX = startX + width;

      // Anchor bridge endpoints at smooth base height with gentle capped grade difference.
      const rawStartY = this.baseHeight(startX);
      const rawEndY = this.baseHeight(endX);
      const startY = rawStartY;
      const endY = clamp(rawEndY, startY - 1.4, startY + 1.4);

      this.bridges.push({
        id: idx,
        startX,
        endX,
        startY,
        endY,
        width,
        plankCount,
        canyonDepth: CANYON_DEPTH,
        sag: clamp(width * 0.055, 0.72, 1.05),
        postHeight: 2.35,
      });

      this.nextBridgeId += 1;
      this.generatedBridgeX = endX;
    }
  }

  getBridgesInRange(minX: number, maxX: number): BridgePlan[] {
    if (!this.stage.hasBridges) return [];
    this.ensureBridgesUpTo(maxX + 120);
    return this.bridges.filter((b) => b.endX >= minX && b.startX <= maxX);
  }

  getBridgeAt(x: number, margin = 0): BridgePlan | null {
    if (!this.stage.hasBridges) return null;
    if (x + margin > this.generatedBridgeX) {
      this.ensureBridgesUpTo(x + margin + 120);
    }
    for (const b of this.bridges) {
      if (x >= b.startX - margin && x <= b.endX + margin) {
        return b;
      }
    }
    return null;
  }

  /**
   * Returns smooth terrain ground height (dropping sharply inside canyon gaps).
   * Always returns a finite number.
   */
  getHeight(x: number): number {
    if (!Number.isFinite(x)) return 0;
    const cx = Math.max(MIN_X, x);
    if (this.stage.hasBridges) {
      this.ensureBridgesUpTo(cx + 80);
      for (const b of this.bridges) {
        // Inside the canyon gap itself.
        if (cx > b.startX && cx < b.endX) {
          const abyssY = Math.max(b.startY, b.endY) + b.canyonDepth;
          const wallSpan = 1.65;
          if (cx < b.startX + wallSpan) {
            const t = (cx - b.startX) / wallSpan;
            return lerp(b.startY + 0.12, abyssY, t * t);
          }
          if (cx > b.endX - wallSpan) {
            const t = (b.endX - cx) / wallSpan;
            return lerp(b.endY + 0.12, abyssY, t * t);
          }
          return abyssY;
        }
        // Smooth approach apron leading onto the bridge deck (full blend to exact rim height).
        if (cx >= b.startX - APPROACH_BLEND_DIST && cx <= b.startX) {
          const t = smoothstep(b.startX - APPROACH_BLEND_DIST, b.startX, cx);
          return lerp(this.baseHeight(cx), b.startY, t);
        }
        // Smooth exit apron departing the bridge deck (full blend eliminates any lip step).
        if (cx >= b.endX && cx <= b.endX + APPROACH_BLEND_DIST) {
          const t = 1 - smoothstep(b.endX, b.endX + APPROACH_BLEND_DIST, cx);
          return lerp(this.baseHeight(cx), b.endY, t);
        }
      }
    }
    return this.baseHeight(cx);
  }

  /**
   * Returns true if `x` lies strictly inside a bridge canyon gap.
   */
  isGap(x: number): boolean {
    if (!this.stage.hasBridges) return false;
    this.ensureBridgesUpTo(x + 40);
    for (const b of this.bridges) {
      if (x > b.startX && x < b.endX) return true;
    }
    return false;
  }

  /**
   * Returns drivable surface height: terrain height on solid ground, or the
   * catenary bridge rest curve over canyon gaps. Useful for spawning coins/items
   * and drawing menu stage previews.
   */
  getSurfaceY(x: number): number {
    const b = this.getBridgeAt(x, 0);
    if (b && x > b.startX && x < b.endX) {
      const t = clamp((x - b.startX) / b.width, 0, 1);
      const lineY = lerp(b.startY, b.endY, t);
      const sagOffset = 4 * t * (1 - t) * b.sag;
      return lineY + sagOffset;
    }
    return this.getHeight(x);
  }

  /**
   * Finite-difference slope dy/dx (in Canvas +Y DOWN meters).
   * Clamped against canyon cliff edges.
   */
  getSlope(x: number): number {
    const eps = 0.25;
    if (this.isGap(x - eps) || this.isGap(x + eps)) {
      const b = this.getBridgeAt(x, eps + 0.1);
      if (b) {
        const t = clamp((x - b.startX) / b.width, 0, 1);
        const linearSlope = (b.endY - b.startY) / Math.max(1, b.width);
        const sagSlope = (4 * (1 - 2 * t) * b.sag) / Math.max(1, b.width);
        return clamp(linearSlope + sagSlope, -0.5, 0.5);
      }
      return 0;
    }
    const y0 = this.getHeight(x - eps);
    const y1 = this.getHeight(x + eps);
    return clamp((y1 - y0) / (2 * eps), -4, 4);
  }

  /** Returns terrain samples across [minX, maxX] spaced by `step`, pinned cleanly to bridge cliff rims. */
  sampleRange(minX: number, maxX: number, step = 1.0): TerrainSample[] {
    const samples: TerrainSample[] = [];
    const safeStep = Math.max(0.25, step);
    const start = Math.floor(minX / safeStep) * safeStep;
    for (let x = start; x <= maxX + safeStep * 0.5; x += safeStep) {
      const gap = this.isGap(x);
      samples.push({
        x,
        y: this.getHeight(x),
        isGap: gap,
        slope: this.getSlope(x),
      });
    }
    if (this.stage.hasBridges) {
      const bridges = this.getBridgesInRange(minX - safeStep, maxX + safeStep);
      const filtered: TerrainSample[] = [];
      for (const s of samples) {
        let tooCloseToRim = false;
        for (const b of bridges) {
          if (Math.abs(s.x - b.startX) < 0.04 || Math.abs(s.x - b.endX) < 0.04) {
            tooCloseToRim = true;
            break;
          }
        }
        if (!tooCloseToRim) filtered.push(s);
      }
      for (const b of bridges) {
        if (b.startX >= start - safeStep && b.startX <= maxX + safeStep) {
          filtered.push({ x: b.startX, y: b.startY, isGap: false, slope: 0 });
          filtered.push({ x: b.startX + 0.02, y: b.startY + 0.05, isGap: true, slope: 0 });
        }
        if (b.endX >= start - safeStep && b.endX <= maxX + safeStep) {
          filtered.push({ x: b.endX - 0.02, y: b.endY + 0.05, isGap: true, slope: 0 });
          filtered.push({ x: b.endX, y: b.endY, isGap: false, slope: 0 });
        }
      }
      filtered.sort((a, b) => a.x - b.x);
      return filtered;
    }
    return samples;
  }

  /** Smooth cycling season index 0..4 (Spring -> Summer -> Autumn -> Winter). */
  getSeasonBlend(distanceX: number): number {
    if (this.stage.id !== 'seasons') return 0;
    const d = Math.max(0, Number.isFinite(distanceX) ? distanceX : 0);
    return (d / 250) % 4;
  }
}
