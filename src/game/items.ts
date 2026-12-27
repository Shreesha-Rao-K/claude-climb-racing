import { clamp, hash01, lerp } from '../core/rng';
import type { CoinValue, CollectibleState, Vec2 } from '../core/types';
import type { TerrainGenerator } from './terrain';

const FIRST_FUEL_X = 90;
const INITIAL_FUEL_SPACING = 90;
const MAX_FUEL_SPACING = 130;

/**
 * Streams coins (5/25/100/500), floating gems, and fairly spaced fuel cans.
 * Coordinates use Canvas +Y DOWN SI meters matching TerrainGenerator & RenderState.
 */
export class ItemManager {
  private readonly terrain: TerrainGenerator;
  private readonly seed: number;
  private items: CollectibleState[] = [];
  private nextItemId = 1;

  private generatedCoinX = 12;
  private generatedGemX = 42;
  private nextFuelX = FIRST_FUEL_X;
  private fuelIndex = 0;
  private generatedBridgeCoinIds = new Set<number>();

  constructor(terrain: TerrainGenerator, seed = 0) {
    this.terrain = terrain;
    this.seed = ((terrain.seed ^ (seed * 2654435761)) >>> 0);
    this.ensureGeneratedTo(180);
  }

  reset(): void {
    this.items = [];
    this.nextItemId = 1;
    this.generatedCoinX = 12;
    this.generatedGemX = 42;
    this.nextFuelX = FIRST_FUEL_X;
    this.fuelIndex = 0;
    this.generatedBridgeCoinIds.clear();
    this.ensureGeneratedTo(180);
  }

  private pushItem(type: CollectibleState['type'], x: number, y: number, value: number): void {
    this.items.push({
      id: this.nextItemId++,
      type,
      x,
      y,
      value,
      collected: false,
      phase: hash01(this.nextItemId, this.seed + 7) * Math.PI * 2,
    });
  }

  private pickCoinValue(x: number, indexInArc: number, salt: number): CoinValue {
    const r = hash01(Math.floor(x * 10) + indexInArc * 13, this.seed + salt);
    if (x > 420 && r > 0.9) return 500;
    if (x > 160 && r > 0.78) return 100;
    if (indexInArc === 0 && r > 0.32) return 25;
    if (r > 0.72) return 25;
    return 5;
  }

  private placeSafeFuel(candidateX: number): number {
    let x = candidateX;
    const bridge = this.terrain.getBridgeAt(x, 6.0);
    if (bridge) {
      // Shift fuel can safely onto the solid bank right before or after the bridge.
      const distToStart = Math.abs(x - bridge.startX);
      const distToEnd = Math.abs(x - bridge.endX);
      x = distToStart <= distToEnd ? bridge.startX - 7.5 : bridge.endX + 7.5;
    }
    const y = this.terrain.getHeight(x) - 1.15;
    this.pushItem('fuel', x, y, 1);
    return x;
  }

  ensureGeneratedTo(maxX: number): void {
    // 1. Place fuel cans at guaranteed fair, escalating intervals.
    while (this.nextFuelX <= maxX + 140) {
      const placedX = this.placeSafeFuel(this.nextFuelX);
      this.fuelIndex += 1;
      const spacing = clamp(
        INITIAL_FUEL_SPACING + this.fuelIndex * 6.5,
        INITIAL_FUEL_SPACING,
        MAX_FUEL_SPACING
      );
      this.nextFuelX = Math.max(this.nextFuelX + spacing, placedX + spacing * 0.9);
    }

    // 2. Place coin arcs right across wooden suspension bridges (like 07_play_bridge_flex.jpg).
    const bridges = this.terrain.getBridgesInRange(0, maxX + 40);
    for (const b of bridges) {
      if (this.generatedBridgeCoinIds.has(b.id)) continue;
      this.generatedBridgeCoinIds.add(b.id);
      const count = 5;
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const cx = lerp(b.startX + 1.5, b.endX - 1.5, t);
        const arcLift = Math.sin(t * Math.PI) * 1.45;
        const cy = this.terrain.getSurfaceY(cx) - 1.35 - arcLift;
        const val: CoinValue = i === 0 || i === 1 ? 25 : i === 2 ? 100 : i === 3 ? 25 : 5;
        this.pushItem('coin', cx, cy, val);
      }
    }

    // 3. Place hill-hugging & dip coin arcs.
    while (this.generatedCoinX <= maxX) {
      const startX = this.generatedCoinX;
      const inBridge = this.terrain.getBridgeAt(startX, 4.5);
      if (inBridge) {
        this.generatedCoinX = inBridge.endX + 8.5;
        continue;
      }

      const arcLen = 4 + Math.floor(hash01(Math.floor(startX), this.seed + 101) * 3);
      const spacing = 2.85;
      const isHighArc = hash01(Math.floor(startX * 0.5), this.seed + 131) > 0.72;
      const valleyDip = this.terrain.getSurfaceY(startX + 4) > this.terrain.getSurfaceY(startX) + 0.5;

      for (let i = 0; i < arcLen; i++) {
        const cx = startX + i * spacing;
        if (this.terrain.getBridgeAt(cx, 1.5)) break;
        const t = arcLen > 1 ? i / (arcLen - 1) : 0.5;
        const jumpLift = isHighArc && !valleyDip ? Math.sin(t * Math.PI) * 1.75 : 0;
        const cy = this.terrain.getSurfaceY(cx) - 1.05 - jumpLift;
        const val =
          i === 0 && valleyDip && startX > 180
            ? (100 as CoinValue)
            : this.pickCoinValue(cx, i, 211);
        this.pushItem('coin', cx, cy, val);
      }

      const gap = 10 + hash01(Math.floor(startX), this.seed + 149) * 10;
      this.generatedCoinX += arcLen * spacing + gap;
    }

    // 4. Place floating blue gems near interesting spots (~1 every 42..76m).
    while (this.generatedGemX <= maxX) {
      const gx = this.generatedGemX;
      const nearBridge = this.terrain.getBridgeAt(gx, 0);
      const lift = nearBridge ? 3.2 : 1.75 + hash01(Math.floor(gx), this.seed + 307) * 1.1;
      const gy = this.terrain.getSurfaceY(gx) - lift;
      this.pushItem('gem', gx, gy, 1);
      this.generatedGemX += lerp(42, 76, hash01(Math.floor(gx), this.seed + 313));
    }
  }

  pruneBehind(minX: number): void {
    this.items = this.items.filter((item) => item.x >= minX && (!item.collected || item.x >= minX + 10));
  }

  getVisibleItems(minX: number, maxX: number): CollectibleState[] {
    return this.items.filter((item) => !item.collected && item.x >= minX && item.x <= maxX);
  }

  /**
   * Computes live horizontal distance in meters to the next uncollected fuel can ahead.
   */
  getDistanceToNextFuel(vehicleX: number): number | null {
    this.ensureGeneratedTo(vehicleX + 160);
    let bestDist = Infinity;
    for (const item of this.items) {
      if (item.type !== 'fuel' || item.collected) continue;
      if (item.x >= vehicleX + 0.25) {
        const d = Math.max(0, item.x - vehicleX);
        if (d < bestDist) bestDist = d;
      }
    }
    return Number.isFinite(bestDist) ? Math.round(bestDist) : null;
  }

  /**
   * Checks collision against multiple vehicle circles (chassis, front wheel, rear wheel, head)
   * so pickups feel generous and responsive at high speed and mid-air flips.
   */
  collect(hitPoints: Array<{ pos: Vec2; radius: number }>): CollectibleState[] {
    const collectedNow: CollectibleState[] = [];
    for (const item of this.items) {
      if (item.collected) continue;
      const itemR = item.type === 'fuel' ? 0.92 : item.type === 'gem' ? 0.78 : 0.76;
      for (const hp of hitPoints) {
        const dx = item.x - hp.pos.x;
        const dy = item.y - hp.pos.y;
        const rr = itemR + hp.radius;
        if (dx * dx + dy * dy <= rr * rr) {
          item.collected = true;
          collectedNow.push(item);
          break;
        }
      }
    }
    return collectedNow;
  }
}
