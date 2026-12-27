import { describe, expect, it } from 'vitest';
import {
  VEHICLE_LIST,
  VEHICLES_BY_ID,
  getUpgradeCost,
  isVehicleMaxed,
} from '../../src/data/vehicles';
import { STAGE_LIST, STAGES_BY_ID, SEASON_PALETTES } from '../../src/data/stages';
import { BOOSTER_LIST, BOOSTERS_BY_ID, SECOND_CHANCE_GEM_COST } from '../../src/data/boosters';
import {
  DAILY_TOOLBOX_REWARD,
  DEFAULT_DAILY_TEMPLATE_IDS,
  MISSION_POOL,
  SHOP_OFFERS,
} from '../../src/data/missions';
import { ACHIEVEMENT_LIST, ACHIEVEMENTS_BY_ID } from '../../src/data/achievements';
import {
  DRIVER_SKIN_LIST,
  PAINT_LIST,
  PEDAL_SKIN_LIST,
  PET_LIST,
} from '../../src/data/customization';

describe('Economy & reference data', () => {
  it('matches exact vehicle prices, fuel caps, power ratings, and max levels', () => {
    expect(VEHICLE_LIST.map((v) => v.id)).toEqual([
      'hill_climber',
      'super_hill_climber',
      'motocross_bike',
      'automobile',
    ]);

    expect(VEHICLES_BY_ID.hill_climber.price).toBe(0);
    expect(VEHICLES_BY_ID.hill_climber.fuelCap).toBe(40);
    expect(VEHICLES_BY_ID.hill_climber.powerRating).toBe(74);
    expect(VEHICLES_BY_ID.hill_climber.maxLevels).toEqual([13, 14, 16, 10]);

    expect(VEHICLES_BY_ID.super_hill_climber.price).toBe(10);
    expect(VEHICLES_BY_ID.super_hill_climber.fuelCap).toBe(40);
    expect(VEHICLES_BY_ID.super_hill_climber.powerRating).toBe(86);
    expect(VEHICLES_BY_ID.super_hill_climber.maxLevels).toEqual([11, 11, 11, 11]);

    expect(VEHICLES_BY_ID.motocross_bike.price).toBe(75000);
    expect(VEHICLES_BY_ID.motocross_bike.fuelCap).toBe(40);
    expect(VEHICLES_BY_ID.motocross_bike.powerRating).toBe(90);
    expect(VEHICLES_BY_ID.motocross_bike.maxLevels).toEqual([12, 12, 12, 10]);

    expect(VEHICLES_BY_ID.automobile.price).toBe(175000);
    expect(VEHICLES_BY_ID.automobile.fuelCap).toBe(40);
    expect(VEHICLES_BY_ID.automobile.powerRating).toBe(97);
    expect(VEHICLES_BY_ID.automobile.maxLevels).toEqual([12, 12, 12, 10]);
  });

  it('matches exact Hill Climber and Super Hill Climber upgrade checkpoints', () => {
    // Reference 03_menu_tune.jpg: Engine 4/13 -> 25 000, Suspension 4/14 -> 25 000,
    // Tires 3/16 -> 16 000, 4WD 3/10 -> 16 000
    expect(getUpgradeCost('hill_climber', 0, 4)).toBe(25000);
    expect(getUpgradeCost('hill_climber', 1, 4)).toBe(25000);
    expect(getUpgradeCost('hill_climber', 2, 3)).toBe(16000);
    expect(getUpgradeCost('hill_climber', 3, 3)).toBe(16000);

    // Super Hill Climber starts at 8,000 coins for level 1 -> 2 across all 4 slots
    for (const slot of [0, 1, 2, 3] as const) {
      expect(getUpgradeCost('super_hill_climber', slot, 1)).toBe(8000);
    }

    // Ensure every upgrade slot has monotonically non-decreasing positive costs for all maxLevels - 1 steps
    for (const vehicle of VEHICLE_LIST) {
      for (const upg of vehicle.upgrades) {
        expect(upg.costs.length).toBe(upg.maxLevel - 1);
        expect(vehicle.maxLevels[upg.slotIndex]).toBe(upg.maxLevel);
        for (let i = 0; i < upg.costs.length; i++) {
          expect(upg.costs[i]).toBeGreaterThan(0);
          if (i > 0) {
            expect(upg.costs[i]).toBeGreaterThanOrEqual(upg.costs[i - 1]);
          }
        }
        expect(getUpgradeCost(vehicle.id, upg.slotIndex, upg.maxLevel)).toBeNull();
      }
      expect(isVehicleMaxed(vehicle.id, vehicle.maxLevels)).toBe(true);
      expect(isVehicleMaxed(vehicle.id, [1, 1, 1, 1])).toBe(false);
    }
  });

  it('matches exact stage unlocks, targets, and seasonal palettes', () => {
    expect(STAGE_LIST.map((s) => s.id)).toEqual([
      'countryside',
      'seasons',
      'desert',
      'arctic',
      'moon',
    ]);
    expect(STAGES_BY_ID.countryside.price).toBe(0);
    expect(STAGES_BY_ID.seasons.price).toBe(50000);
    expect(STAGES_BY_ID.desert.price).toBe(15000);
    expect(STAGES_BY_ID.arctic.price).toBe(35000);
    expect(STAGES_BY_ID.moon.price).toBe(100000);

    for (const stage of STAGE_LIST) {
      expect(stage.targetDistance).toBe(1000);
      expect(stage.gravity).toBeGreaterThan(0);
      expect(stage.friction).toBeGreaterThan(0);
    }
    expect(STAGES_BY_ID.moon.gravity).toBeLessThan(STAGES_BY_ID.countryside.gravity * 0.4);
    expect(Object.keys(SEASON_PALETTES).sort()).toEqual(['autumn', 'spring', 'summer', 'winter']);
  });

  it('matches exact booster gem costs, toolbox reward, and customization prices', () => {
    expect(BOOSTERS_BY_ID.nitro.gemCost).toBe(30);
    expect(BOOSTERS_BY_ID.turbo.gemCost).toBe(40);
    expect(BOOSTERS_BY_ID.fuelBoost.gemCost).toBe(25);
    expect(BOOSTERS_BY_ID.spikedTires.gemCost).toBe(35);
    expect(BOOSTERS_BY_ID.parachute.gemCost).toBe(40);
    expect(BOOSTER_LIST.length).toBe(5);
    expect(SECOND_CHANCE_GEM_COST).toBe(20);

    expect(DAILY_TOOLBOX_REWARD).toEqual({
      coins: 45000,
      gems: 100,
      paintTokens: 1,
    });
    expect(DEFAULT_DAILY_TEMPLATE_IDS.length).toBe(3);
    for (const tplId of DEFAULT_DAILY_TEMPLATE_IDS) {
      expect(MISSION_POOL.some((m) => m.id === tplId)).toBe(true);
    }
    expect(SHOP_OFFERS.some((o) => o.costCurrency === 'free' && o.costAmount === 0)).toBe(true);

    // Pets: none free, all 5 paid pets = 110 paint tokens
    expect(PET_LIST.find((p) => p.id === 'none')?.paintCost).toBe(0);
    const paidPets = PET_LIST.filter((p) => p.id !== 'none');
    expect(paidPets.length).toBe(5);
    for (const pet of paidPets) {
      expect(pet.paintCost).toBe(110);
    }

    // Pedals: classic free, groove 100, rest 200
    expect(PEDAL_SKIN_LIST.find((p) => p.id === 'classic')?.paintCost).toBe(0);
    expect(PEDAL_SKIN_LIST.find((p) => p.id === 'groove')?.paintCost).toBe(100);
    for (const pedal of PEDAL_SKIN_LIST.filter((p) => p.id !== 'classic' && p.id !== 'groove')) {
      expect(pedal.paintCost).toBe(200);
    }

    // Paints & Driver skins in 55..110 range for paid items
    expect(PAINT_LIST.find((p) => p.id === 'classic_red')?.paintCost).toBe(0);
    for (const paint of PAINT_LIST.filter((p) => p.id !== 'classic_red')) {
      expect(paint.paintCost).toBeGreaterThanOrEqual(55);
      expect(paint.paintCost).toBeLessThanOrEqual(110);
    }
    expect(DRIVER_SKIN_LIST.find((d) => d.id === 'newton_bill')?.paintCost).toBe(0);
    for (const driver of DRIVER_SKIN_LIST.filter((d) => d.id !== 'newton_bill')) {
      expect(driver.paintCost).toBeGreaterThanOrEqual(55);
      expect(driver.paintCost).toBeLessThanOrEqual(110);
    }

    // Achievements unique IDs & positive targets
    expect(new Set(ACHIEVEMENT_LIST.map((a) => a.id)).size).toBe(ACHIEVEMENT_LIST.length);
    for (const ach of ACHIEVEMENT_LIST) {
      expect(ACHIEVEMENTS_BY_ID[ach.id]).toBe(ach);
      expect(ach.target).toBeGreaterThan(0);
    }
    expect(ACHIEVEMENTS_BY_ID.airborn.title).toBe('AIRBORNE');
    expect(MISSION_POOL.find((m) => m.id === 'drive_1500')?.title).toBe('DRIVE 1500M DISTANCE');
    expect(PAINT_LIST.find((p) => p.id === 'classic_red')?.description).toContain('Claude Climb');
    expect(getUpgradeCost('hill_climber', 0, 0)).toBeNull();
    expect(getUpgradeCost('hill_climber', 0, Number.NaN)).toBeNull();
    expect(getUpgradeCost('hill_climber', 0, Number.POSITIVE_INFINITY)).toBeNull();
    expect(VEHICLES_BY_ID.motocross_bike.factoryLook?.paint?.primary).toBe('#24aee8');
    expect(VEHICLES_BY_ID.automobile.factoryLook?.paint?.primary).toBe('#1f6f42');
    expect(VEHICLES_BY_ID.automobile.factoryLook?.driverHatStyle).toBe('top_hat');
    expect(STAGES_BY_ID.desert.bridgeStartDist).toBe(Number.POSITIVE_INFINITY);
    expect(STAGES_BY_ID.moon.bridgeStartDist).toBe(Number.POSITIVE_INFINITY);
  });
});
