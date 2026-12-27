import { describe, expect, it } from 'vitest';
import {
  SAVE_CORRUPT_BACKUP_KEY,
  SAVE_KEY,
  SAVE_VERSION,
  createDefaultSave,
  ensureMissionsFresh,
  formatSpacedNumber,
  loadSave,
  migrateSave,
  persistSave,
  resetSave,
  type StorageLike,
} from '../../src/core/save';
import { DAILY_TOOLBOX_REWARD } from '../../src/data/missions';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('Save system & migrations', () => {
  it('initializes fresh save with exact wallet, defaults, and UUID playerId', () => {
    const now = new Date('2026-12-20T10:00:00Z').getTime();
    const save = createDefaultSave(now);

    expect(save.version).toBe(SAVE_VERSION);
    expect(save.playerId).toMatch(UUID_REGEX);
    expect(save.coins).toBe(0);
    expect(save.gems).toBe(50);
    expect(save.paintTokens).toBe(2);
    expect(save.unlockedVehicles).toEqual(['hill_climber']);
    expect(save.selectedVehicle).toBe('hill_climber');
    expect(save.vehicleUpgrades.hill_climber).toEqual([1, 1, 1, 1]);
    expect(save.unlockedStages).toEqual(['countryside']);
    expect(save.selectedStage).toBe('countryside');
    expect(save.bestDistances).toEqual({
      countryside: 0,
      seasons: 0,
      desert: 0,
      arctic: 0,
      moon: 0,
    });
    expect(save.settings).toEqual({
      music: true,
      sounds: true,
      drawDirt: true,
      showPedals: true,
      language: 'English',
    });
    expect(save.missions.missions.length).toBe(3);
    expect(save.missions.toolboxReward).toEqual(DAILY_TOOLBOX_REWARD);
  });

  it('persists, reloads, and resets cleanly via StorageLike', () => {
    const store = createMemoryStorage();
    const now = new Date('2026-12-20T10:00:00Z').getTime();
    const initial = loadSave(store, now);
    initial.coins = 13340;
    initial.gems = 256;
    initial.settings.music = false;
    initial.settings.drawDirt = false;
    initial.bestDistances.countryside = 847;
    expect(persistSave(initial, store)).toBe(true);

    const reloaded = loadSave(store, now + 1000);
    expect(reloaded.playerId).toBe(initial.playerId);
    expect(reloaded.coins).toBe(13340);
    expect(reloaded.gems).toBe(256);
    expect(reloaded.settings.music).toBe(false);
    expect(reloaded.settings.drawDirt).toBe(false);
    expect(reloaded.bestDistances.countryside).toBe(847);

    const reset = resetSave(store, now + 2000);
    expect(reset.coins).toBe(0);
    expect(reset.gems).toBe(50);
    expect(reset.paintTokens).toBe(2);
    expect(loadSave(store, now + 3000).coins).toBe(0);
  });

  it('recovers gracefully from corrupt JSON or non-object payloads', () => {
    const store = createMemoryStorage();
    const now = new Date('2026-12-20T10:00:00Z').getTime();

    store.setItem(SAVE_KEY, '{corrupt json!!!');
    const recovered = loadSave(store, now);
    expect(recovered.coins).toBe(0);
    expect(recovered.gems).toBe(50);
    expect(recovered.playerId).toMatch(UUID_REGEX);
    expect(store.getItem(SAVE_CORRUPT_BACKUP_KEY)).toBe('{corrupt json!!!');

    expect(migrateSave(null, now).coins).toBe(0);
    expect(migrateSave('oops', now).gems).toBe(50);
  });

  it('handles QuotaExceededError cleanly and rejects tampered playerId / missions / proto keys', () => {
    const now = new Date('2026-12-20T10:00:00Z').getTime();
    const save = createDefaultSave(now);
    const throwingStore: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(persistSave(save, throwingStore)).toBe(false);

    const futureRefresh = now + 10 * 60 * 60 * 1000;
    const tampered = JSON.parse(
      JSON.stringify({
        playerId: '<script>alert(1)</script>',
        coins: 500,
        bestDistances: { countryside: 600, moon: 100 },
        stats: { maxSingleRun: 120, totalDistance: 150 },
        vehicleUpgrades: { hill_climber: [3, 2] }, // short array
        lastDailyChestAt: -999,
        __proto__: { polluted: true },
        missions: {
          dayKey: save.missions.dayKey,
          refreshAt: futureRefresh,
          missions: [
            {
              templateId: 'drive_1500',
              target: 1, // tampered lower target!
              progress: 1200,
              rewardCoins: 999999999,
              claimed: false,
            },
            {
              templateId: 'deleted_template_xyz',
              target: 1,
              progress: 50,
              claimed: true,
            },
            {
              templateId: 'play_6_races',
              target: 6,
              progress: 2,
              claimed: false,
            },
          ],
        },
      })
    );
    const cleaned = migrateSave(tampered, now);
    expect(cleaned.playerId).toMatch(UUID_REGEX);
    expect(cleaned.stats.maxSingleRun).toBeGreaterThanOrEqual(600);
    expect(cleaned.stats.totalDistance).toBeGreaterThanOrEqual(600);
    expect(cleaned.vehicleUpgrades.hill_climber).toEqual([3, 2, 1, 1]);
    expect(cleaned.lastDailyChestAt).toBe(0);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(cleaned.missions.refreshAt).toBe(futureRefresh);
    // Derived from pool, never trusts tampered target/rewards
    expect(cleaned.missions.missions[0].target).toBe(1500);
    expect(cleaned.missions.missions[0].rewardCoins).toBe(15000);
    expect(cleaned.missions.missions[0].progress).toBe(1200);
    // Unknown template reset cleanly (not inheriting old progress/claimed)
    expect(cleaned.missions.missions[1].progress).toBe(0);
    expect(cleaned.missions.missions[1].claimed).toBe(false);
  });

  it('sanitizes invalid fields, clamps upgrades, removes duplicates, and preserves valid state', () => {
    const now = new Date('2026-12-20T10:00:00Z').getTime();
    const migrated = migrateSave(
      {
        playerId: 'short',
        coins: -500,
        gems: Number.NaN,
        paintTokens: 12.9,
        unlockedVehicles: ['super_hill_climber', 'super_hill_climber', 'ghost_car'],
        selectedVehicle: 'automobile', // not unlocked -> fallback hill_climber
        vehicleUpgrades: {
          hill_climber: [13, 14, 16, 10], // maxed!
          super_hill_climber: [999, 0, -5, 'bad'],
        },
        unlockedStages: ['moon', 'moon', 'mars'],
        selectedStage: 'arctic', // not unlocked -> fallback countryside
        bestDistances: { countryside: -12, moon: 1234.5 },
        boosters: { nitro: 3.7, turbo: -2 },
        custom: {
          ownedPaints: ['royal_purple', 'invalid'],
          equipped: {
            paint: { hill_climber: 'hazard_yellow' }, // unowned -> fallback classic_red
            driver: 'space_suit', // unowned -> fallback newton_bill
            pet: 'dog', // unowned -> fallback none
            pedal: 'golden_harp', // unowned -> fallback classic
          },
        },
        unlockedAchievements: ['first_trip', 'first_trip', 'fake_ach'],
        settings: {
          music: 'yes',
          sounds: false,
          drawDirt: false,
          showPedals: false,
          language: 'Klingon',
        },
        missions: {
          dayKey: '2020-01-01',
          refreshAt: 0,
          missions: [],
        },
      },
      now
    );

    expect(migrated.playerId).toMatch(UUID_REGEX);
    expect(migrated.coins).toBe(0);
    expect(migrated.gems).toBe(50);
    expect(migrated.paintTokens).toBe(12);
    expect(migrated.unlockedVehicles).toEqual(['hill_climber', 'super_hill_climber']);
    expect(migrated.selectedVehicle).toBe('hill_climber');
    expect(migrated.vehicleUpgrades.hill_climber).toEqual([13, 14, 16, 10]);
    expect(migrated.vehicleUpgrades.super_hill_climber).toEqual([11, 1, 1, 1]);
    expect(migrated.unlockedStages).toEqual(['countryside', 'moon']);
    expect(migrated.selectedStage).toBe('countryside');
    expect(migrated.bestDistances.countryside).toBe(0);
    expect(migrated.bestDistances.moon).toBe(1234.5);
    expect(migrated.boosters.nitro).toBe(3);
    expect(migrated.boosters.turbo).toBe(0);
    expect(migrated.custom.equipped.paint.hill_climber).toBe('classic_red');
    expect(migrated.custom.equipped.driver).toBe('newton_bill');
    expect(migrated.custom.equipped.pet).toBe('none');
    expect(migrated.custom.equipped.pedal).toBe('classic');
    expect(migrated.unlockedAchievements).toEqual(['first_trip']);
    expect(migrated.stats.vehiclesMaxed).toBe(1);
    expect(migrated.stats.stagesUnlocked).toBe(2);
    expect(migrated.settings).toEqual({
      music: true,
      sounds: false,
      drawDirt: false,
      showPedals: false,
      language: 'English',
    });
    expect(migrated.missions.missions.length).toBe(3);

    // Ensure next day triggers refresh
    const tomorrow = now + 24 * 60 * 60 * 1000;
    expect(ensureMissionsFresh(migrated, tomorrow)).toBe(true);
    expect(migrated.missions.missions.length).toBe(3);
    expect(ensureMissionsFresh(migrated, tomorrow)).toBe(false);
  });

  it('formats spaced numbers cleanly', () => {
    expect(formatSpacedNumber(0)).toBe('0');
    expect(formatSpacedNumber(999)).toBe('999');
    expect(formatSpacedNumber(1000)).toBe('1 000');
    expect(formatSpacedNumber(45000)).toBe('45 000');
    expect(formatSpacedNumber(13340)).toBe('13 340');
    expect(formatSpacedNumber(-1250)).toBe('-1 250');
    expect(formatSpacedNumber(Number.NaN)).toBe('0');
  });
});
