import { describe, expect, it } from 'vitest';
import { createDefaultSave } from '../../src/core/save';
import { StuntDetector } from '../../src/game/stunts';
import {
  buyBooster,
  buyStage,
  buyUpgrade,
  buyVehicle,
  canClaimToolbox,
  claimMission,
  claimMissionToolbox,
  countClaimableMissions,
  equipCustomItem,
  exchangeShopItem,
  unlockCustomItem,
  updateStatsAfterRun,
} from '../../src/game/progression';

describe('StuntDetector', () => {
  it('triggers AIR TIME bonuses (+15, +30, +45) after debounce and threshold', () => {
    const detector = new StuntDetector();
    detector.reset(0);
    const dt = 0.05;
    const events: Array<{ kind: string; bonus: number }> = [];

    for (let i = 0; i < 40; i++) {
      // 40 * 0.05s = 2.0s airborne
      const out = detector.update(dt, true, 0, false);
      for (const e of out) events.push({ kind: e.kind, bonus: e.bonus });
    }

    expect(events).toEqual([
      { kind: 'air_time', bonus: 15 },
      { kind: 'air_time', bonus: 30 },
      { kind: 'air_time', bonus: 45 },
    ]);
    expect(detector.summary.airTimeCount).toBe(3);
    expect(detector.summary.bonusCoins).toBe(90);
    expect(detector.summary.maxAirTime).toBeGreaterThanOrEqual(1.9);
    expect(detector.summary.totalAirTime).toBeGreaterThanOrEqual(1.9);

    // Second jump accumulates into totalAirTime while keeping maxAirTime at peak
    detector.update(dt, false, 0, false);
    for (let i = 0; i < 20; i++) {
      detector.update(dt, true, 0, false);
    }
    detector.update(dt, false, 0, false);
    expect(detector.summary.totalAirTime).toBeGreaterThanOrEqual(2.8);
    expect(detector.summary.maxAirTime).toBeLessThan(2.2);
  });

  it('triggers FLIP (+1000) for CW frontflip and BACKFLIP (+1000) for CCW backflip', () => {
    const detector = new StuntDetector();
    detector.reset(0);
    const dt = 0.05;
    let angle = 0;
    const seen: Array<{ kind: string; bonus: number }> = [];

    // Debounce enter air
    for (let i = 0; i < 4; i++) {
      detector.update(dt, true, angle, false);
    }

    // Rotate +2pi (CW -> frontflip in Canvas +Y down)
    for (let i = 0; i < 16; i++) {
      angle += (Math.PI * 2) / 15;
      for (const e of detector.update(dt, true, angle, false)) {
        if (e.kind === 'flip' || e.kind === 'backflip') {
          seen.push({ kind: e.kind, bonus: e.bonus });
        }
      }
    }
    expect(seen).toEqual([{ kind: 'flip', bonus: 1000 }]);

    // Land and take off again for a backflip
    detector.update(dt, false, 0, false);
    angle = 0;
    for (let i = 0; i < 4; i++) {
      detector.update(dt, true, angle, false);
    }
    seen.length = 0;

    // Rotate -2pi (CCW -> backflip)
    for (let i = 0; i < 16; i++) {
      angle -= (Math.PI * 2) / 15;
      for (const e of detector.update(dt, true, angle, false)) {
        if (e.kind === 'flip' || e.kind === 'backflip') {
          seen.push({ kind: e.kind, bonus: e.bonus });
        }
      }
    }
    expect(seen).toEqual([{ kind: 'backflip', bonus: 1000 }]);
    expect(detector.summary.flips).toBe(1);
    expect(detector.summary.backflips).toBe(1);
    expect(detector.summary.bonusCoins).toBeGreaterThanOrEqual(2000);
  });

  it('triggers NECK FLIP (+500) when head strikes ground after >180 deg rotation', () => {
    const detector = new StuntDetector();
    detector.reset(0);
    const dt = 0.05;
    let angle = 0;

    for (let i = 0; i < 10; i++) {
      angle -= Math.PI / 8; // rotate past -180 deg
      detector.update(dt, true, angle, false);
    }
    const crashEvents = detector.update(dt, true, angle, true);
    const neck = crashEvents.find((e) => e.kind === 'neck_flip');
    expect(neck).toBeDefined();
    expect(neck?.bonus).toBe(500);
    expect(detector.summary.neckFlips).toBe(1);

    // Must not double-award on subsequent frame
    const dup = detector.update(dt, true, angle, true);
    expect(dup.find((e) => e.kind === 'neck_flip')).toBeUndefined();
  });
});

describe('Progression economy & rewards', () => {
  it('handles vehicle/stage unlocks, upgrades, and booster purchases accurately', () => {
    const save = createDefaultSave(new Date('2026-12-20T10:00:00Z').getTime());
    save.coins = 10;
    expect(buyVehicle(save, 'motocross_bike').ok).toBe(false);
    expect(buyVehicle(save, 'super_hill_climber').ok).toBe(true);
    expect(save.coins).toBe(0);
    expect(save.selectedVehicle).toBe('super_hill_climber');

    save.coins = 50000;
    expect(buyStage(save, 'seasons').ok).toBe(true);
    expect(save.coins).toBe(0);
    expect(save.unlockedStages).toContain('seasons');

    // Upgrade hill_climber engine from level 4 -> 5 costs 25,000
    save.vehicleUpgrades.hill_climber[0] = 4;
    save.coins = 24999;
    expect(buyUpgrade(save, 'hill_climber', 0).ok).toBe(false);
    save.coins = 25000;
    expect(buyUpgrade(save, 'hill_climber', 0).ok).toBe(true);
    expect(save.vehicleUpgrades.hill_climber[0]).toBe(5);
    expect(save.coins).toBe(0);

    // Fresh save starts with 50 gems -> can buy 1 nitro (30 gems), cannot buy 2 (60 gems) or NaN/0/-1
    expect(buyBooster(save, 'nitro', 2).ok).toBe(false);
    expect(buyBooster(save, 'nitro', Number.NaN).ok).toBe(false);
    expect(buyBooster(save, 'nitro', 0).ok).toBe(false);
    expect(buyBooster(save, 'nitro', -3).ok).toBe(false);
    expect(save.gems).toBe(50);
    expect(buyBooster(save, 'nitro', 1).ok).toBe(true);
    expect(save.gems).toBe(20);
    expect(save.boosters.nitro).toBe(1);
  });

  it('tracks run stats, daily missions, toolbox reward (45000/100/1), and achievements', () => {
    const now = new Date('2026-12-20T10:00:00Z').getTime();
    const save = createDefaultSave(now);

    // Complete all 3 default daily missions across 6 runs
    for (let i = 0; i < 6; i++) {
      updateStatsAfterRun(
        save,
        {
          stageId: 'countryside',
          vehicleId: 'hill_climber',
          distance: i === 0 ? 520 : 250,
          coinsCollected: 300,
          gemsCollected: 2,
          fuelCansCollected: 2,
          bridgesCrossed: 1,
          stunts: {
            nitroUsed: 0,
            airTimeCount: 2,
            flips: 2,
            backflips: 2,
            neckFlips: 1,
            maxAirTime: 1.5,
            totalAirTime: 3.0,
            bonusCoins: 100,
          },
        },
        now
      );
    }

    expect(save.unlockedAchievements).toContain('first_trip');
    expect(save.unlockedAchievements).toContain('the_classic');
    expect(save.unlockedAchievements).toContain('bottoms_up');
    expect(save.unlockedAchievements).toContain('casual_backflipper');
    expect(save.unlockedAchievements).toContain('bridge_hopper');
    expect(save.unlockedAchievements).toContain('neck_check');
    // Cumulative air time uses totalAirTime (6 * 3.0 = 18s), not maxAirTime (6 * 1.5 = 9s)
    expect(save.stats.totalAirTime).toBeCloseTo(18, 4);

    expect(countClaimableMissions(save, now)).toBe(4); // 3 missions + toolbox
    expect(canClaimToolbox(save, now)).toBe(true);

    const coinsBefore = save.coins;
    const gemsBefore = save.gems;
    const paintBefore = save.paintTokens;

    const tbRes = claimMissionToolbox(save, now);
    expect(tbRes.ok).toBe(true);
    expect(tbRes.reward).toEqual({ coins: 45000, gems: 100, paintTokens: 1 });
    expect(save.coins).toBe(coinsBefore + 45000);
    expect(save.gems).toBe(gemsBefore + 100);
    expect(save.paintTokens).toBe(paintBefore + 1);
    expect(claimMissionToolbox(save, now).ok).toBe(false);

    // Individual mission claim
    const m0 = save.missions.missions[0];
    expect(claimMission(save, m0.id, now).ok).toBe(true);
    expect(claimMission(save, m0.id, now).ok).toBe(false);
  });

  it('handles customization unlock/equip and free daily supply crate cooldown', () => {
    const now = new Date('2026-12-20T10:00:00Z').getTime();
    const save = createDefaultSave(now);

    expect(unlockCustomItem(save, 'pets', 'dog').ok).toBe(false); // only 2 paint
    save.paintTokens = 110;
    expect(equipCustomItem(save, 'pets', 'dog').ok).toBe(false); // locked
    expect(unlockCustomItem(save, 'pets', 'dog').ok).toBe(true);
    expect(save.paintTokens).toBe(0);
    expect(equipCustomItem(save, 'pets', 'dog').ok).toBe(true);
    expect(save.custom.equipped.pet).toBe('dog');

    // Daily supply crate free once per 24h & resists backwards clock skew
    expect(exchangeShopItem(save, 'daily_free_crate', now).ok).toBe(true);
    expect(exchangeShopItem(save, 'daily_free_crate', now + 1000).ok).toBe(false);
    expect(exchangeShopItem(save, 'daily_free_crate', now - 365 * 24 * 60 * 60 * 1000).ok).toBe(false);
    expect(exchangeShopItem(save, 'daily_free_crate', now + 24 * 60 * 60 * 1000 + 1).ok).toBe(true);

    // Non-free exchanges & insufficient funds checks
    save.coins = 0;
    save.gems = 24;
    expect(exchangeShopItem(save, 'gems_to_coins_sm', now).ok).toBe(false);
    save.gems = 140;
    expect(exchangeShopItem(save, 'gems_to_coins_sm', now).ok).toBe(true); // -25g, +15000c
    expect(exchangeShopItem(save, 'gems_to_coins_lg', now).ok).toBe(true); // -80g, +60000c
    expect(exchangeShopItem(save, 'gems_to_paint_55', now).ok).toBe(true); // -35g, +55p
    expect(save.gems).toBe(0);
    expect(save.coins).toBe(75000);
    expect(save.paintTokens).toBe(57); // +2 from the two daily crates claimed above
    expect(exchangeShopItem(save, 'coins_to_gems', now).ok).toBe(true); // -25000c, +30g
    expect(exchangeShopItem(save, 'coins_to_paint', now).ok).toBe(true); // -18000c, +30p
    expect(save.coins).toBe(32000);
    expect(save.gems).toBe(30);
    expect(save.paintTokens).toBe(87);
  });

  it('prevents upright neck-flip false positive and handles all remaining achievements', () => {
    const detector = new StuntDetector();
    detector.reset(0);
    // Upright graze must NOT award NECK FLIP
    const graze = detector.update(0.05, false, 0, true);
    expect(graze.find((e) => e.kind === 'neck_flip')).toBeUndefined();
    expect(detector.allowImmediateNeckFlip(0.2)).toBeNull();

    // Test moon_grinder, globetrotter, numismatist, maxed_out
    const now = new Date('2026-12-20T10:00:00Z').getTime();
    const save = createDefaultSave(now);
    save.unlockedStages = ['countryside', 'seasons', 'desert', 'arctic', 'moon'];
    save.bestDistances.moon = 1200;
    save.vehicleUpgrades.hill_climber = [13, 14, 16, 10];
    updateStatsAfterRun(
      save,
      {
        stageId: 'moon',
        vehicleId: 'hill_climber',
        distance: 1200,
        coinsCollected: 5200,
        gemsCollected: 5,
        fuelCansCollected: 4,
        bridgesCrossed: 0,
        stunts: {
          nitroUsed: 1,
          airTimeCount: 5,
          flips: 100,
          backflips: 10,
          neckFlips: 0,
          maxAirTime: 4,
          totalAirTime: 105,
          bonusCoins: 1000,
        },
      },
      now
    );
    expect(save.unlockedAchievements).toContain('moon_grinder');
    expect(save.unlockedAchievements).toContain('globetrotter');
    expect(save.unlockedAchievements).toContain('numismatist');
    expect(save.unlockedAchievements).toContain('maxed_out');
    expect(save.unlockedAchievements).toContain('airborn');
    expect(save.unlockedAchievements).toContain('on_a_roll');
  });
});
