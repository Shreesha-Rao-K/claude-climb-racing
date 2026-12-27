import { describe, expect, it } from 'vitest';
import { STAGE_LIST } from '../../src/data/stages';
import { TerrainGenerator } from '../../src/game/terrain';
import { ItemManager } from '../../src/game/items';

describe('TerrainGenerator & ItemManager across all 5 stages', () => {
  it('produces continuous finite heights with a safe nearly-flat spawn deck on all stages', () => {
    for (const stage of STAGE_LIST) {
      const terrain = new TerrainGenerator(stage.id, 42);

      // Spawn deck around x=0 must be flat, grounded near y=0, and gentle
      expect(Math.abs(terrain.getHeight(0))).toBeLessThan(0.05);
      expect(Math.abs(terrain.getHeight(-1))).toBeLessThan(0.05);
      expect(Math.abs(terrain.getHeight(2))).toBeLessThan(0.05);
      expect(Math.abs(terrain.getSlope(0))).toBeLessThan(0.05);
      expect(terrain.isGap(0)).toBe(false);

      let prevY = terrain.getHeight(-10);
      for (let x = -10; x <= 600; x += 0.5) {
        const y = terrain.getHeight(x);
        const surfY = terrain.getSurfaceY(x);
        const slope = terrain.getSlope(x);
        expect(Number.isFinite(y)).toBe(true);
        expect(Number.isFinite(surfY)).toBe(true);
        expect(Number.isFinite(slope)).toBe(true);

        // Outside gaps and bridge cliff transitions, height must be smooth
        if (!terrain.isGap(x) && !terrain.isGap(x - 0.5)) {
          expect(Math.abs(y - prevY)).toBeLessThan(2.5);
        }
        prevY = y;
      }

      // Edge cases
      expect(Number.isFinite(terrain.getHeight(Number.NaN))).toBe(true);
      expect(Number.isFinite(terrain.getHeight(Number.POSITIVE_INFINITY))).toBe(true);
    }
  });

  it('places valid suspension bridges on Countryside, Seasons, and Arctic only', () => {
    for (const stage of STAGE_LIST) {
      const terrain = new TerrainGenerator(stage.id, 7);
      const bridges = terrain.getBridgesInRange(0, 600);

      if (!stage.hasBridges) {
        expect(bridges.length).toBe(0);
        expect(terrain.isGap(120)).toBe(false);
        continue;
      }

      expect(bridges.length).toBeGreaterThanOrEqual(2);
      // First bridge starts near stage.bridgeStartDist (~118-128m)
      expect(bridges[0].startX).toBeGreaterThanOrEqual(stage.bridgeStartDist - 5);
      expect(bridges[0].startX).toBeLessThanOrEqual(stage.bridgeStartDist + 5);

      for (const b of bridges) {
        expect(b.endX - b.startX).toBeCloseTo(b.width, 5);
        expect(b.width).toBeGreaterThanOrEqual(14);
        expect(b.width).toBeLessThanOrEqual(18);
        expect(b.plankCount).toBeGreaterThanOrEqual(12);
        expect(b.plankCount).toBeLessThanOrEqual(16);
        expect(Math.abs(b.endY - b.startY)).toBeLessThanOrEqual(1.41);
        expect(b.canyonDepth).toBeGreaterThanOrEqual(15);

        // Midpoint is inside canyon gap while cliff rims are solid
        const midX = (b.startX + b.endX) * 0.5;
        expect(terrain.isGap(midX)).toBe(true);
        expect(terrain.isGap(b.startX)).toBe(false);
        expect(terrain.isGap(b.endX)).toBe(false);
        expect(terrain.getHeight(midX)).toBeGreaterThan(Math.max(b.startY, b.endY) + 10);
        expect(terrain.getSurfaceY(midX)).toBeLessThan(terrain.getHeight(midX) - 10);
      }
    }
  });

  it('produces zero bridge exit-lip steps (<0.05m) and keeps landmarks outside gaps across multiple seeds', () => {
    for (const stage of STAGE_LIST.filter((s) => s.hasBridges)) {
      for (const seed of [0, 7, 42, 99, 1234]) {
        const terrain = new TerrainGenerator(stage.id, seed);
        const bridges = terrain.getBridgesInRange(0, 1500);
        expect(bridges.length).toBeGreaterThanOrEqual(4);
        for (const b of bridges) {
          // Compare bridge rim height with solid ground 0.02m outside rim
          const leftStep = Math.abs(terrain.getHeight(b.startX) - terrain.getHeight(b.startX - 0.02));
          const rightStep = Math.abs(terrain.getHeight(b.endX) - terrain.getHeight(b.endX + 0.02));
          expect(leftStep, `${stage.id} seed=${seed} bridge#${b.id} leftStep=${leftStep}`).toBeLessThan(0.05);
          expect(rightStep, `${stage.id} seed=${seed} bridge#${b.id} rightStep=${rightStep}`).toBeLessThan(0.05);
          expect(Math.abs(terrain.getHeight(b.startX) - b.startY)).toBeLessThan(0.05);
          expect(Math.abs(terrain.getHeight(b.endX) - b.endY)).toBeLessThan(0.05);
        }
        // Target 1000m landmark should never sit inside a bridge gap
        expect(terrain.isGap(stage.targetDistance)).toBe(false);
      }
    }
  });

  it('cycles Seasons blend cleanly across 0..4 every 250m', () => {
    const seasons = new TerrainGenerator('seasons', 0);
    expect(seasons.getSeasonBlend(0)).toBeCloseTo(0, 4);
    expect(seasons.getSeasonBlend(250)).toBeCloseTo(1, 4);
    expect(seasons.getSeasonBlend(500)).toBeCloseTo(2, 4);
    expect(seasons.getSeasonBlend(750)).toBeCloseTo(3, 4);
    expect(seasons.getSeasonBlend(1000)).toBeCloseTo(0, 4);
  });

  it('generates fair reachable fuel cans (never inside gaps), coins (including bridge arcs), and gems', () => {
    for (const stage of STAGE_LIST) {
      const terrain = new TerrainGenerator(stage.id, 13);
      const items = new ItemManager(terrain, 13);
      items.ensureGeneratedTo(700);

      const visible = items.getVisibleItems(0, 700);
      const coins = visible.filter((i) => i.type === 'coin');
      const gems = visible.filter((i) => i.type === 'gem');
      const fuels = visible.filter((i) => i.type === 'fuel').sort((a, b) => a.x - b.x);

      expect(coins.length).toBeGreaterThan(40);
      expect(gems.length).toBeGreaterThanOrEqual(7);
      expect(fuels.length).toBeGreaterThanOrEqual(5);

      // Fuel cans never spawn inside canyon gaps and spacing stays reachable
      expect(fuels[0].x).toBeGreaterThanOrEqual(75);
      expect(fuels[0].x).toBeLessThanOrEqual(115);
      for (let i = 0; i < fuels.length; i++) {
        expect(terrain.isGap(fuels[i].x)).toBe(false);
        if (i > 0) {
          const spacing = fuels[i].x - fuels[i - 1].x;
          expect(spacing).toBeGreaterThan(60);
          expect(spacing).toBeLessThanOrEqual(160);
        }
      }

      // Live distanceToNextFuel decreases accurately as x approaches and passes first fuel can
      const dStart = items.getDistanceToNextFuel(0);
      const dMid = items.getDistanceToNextFuel(fuels[0].x * 0.5);
      const dNear = items.getDistanceToNextFuel(fuels[0].x - 5);
      const dAfter = items.getDistanceToNextFuel(fuels[0].x + 0.5);
      expect(dStart).toBe(Math.round(fuels[0].x));
      expect(dMid).toBe(Math.round(fuels[0].x - fuels[0].x * 0.5));
      expect(dNear).toBe(5);
      // After passing first fuel can, indicator switches cleanly to second fuel can (no lingering 0m)
      expect(dAfter).toBe(Math.round(fuels[1].x - (fuels[0].x + 0.5)));

      // Bridge stages have coins arched over the first bridge
      if (stage.hasBridges) {
        const firstBridge = terrain.getBridgesInRange(0, 300)[0];
        const bridgeCoins = coins.filter(
          (c) => c.x > firstBridge.startX && c.x < firstBridge.endX
        );
        expect(bridgeCoins.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
