import { ACHIEVEMENT_LIST } from '../data/achievements';
import { BOOSTERS_BY_ID } from '../data/boosters';
import {
  DRIVER_SKINS_BY_ID,
  PAINTS_BY_ID,
  PEDALS_BY_ID,
  PETS_BY_ID,
} from '../data/customization';
import { SHOP_OFFERS } from '../data/missions';
import { STAGES_BY_ID } from '../data/stages';
import { VEHICLES_BY_ID, getUpgradeCost, isVehicleMaxed } from '../data/vehicles';
import { ensureMissionsFresh } from '../core/save';
import type {
  AchievementId,
  BoosterId,
  CustomCategory,
  DriverSkinId,
  PaintId,
  PedalSkinId,
  PetId,
  RewardBundle,
  SaveData,
  StageId,
  StuntSummary,
  VehicleId,
} from '../core/types';

export interface ActionResult {
  ok: boolean;
  error?: string;
  reward?: RewardBundle;
  costCoins?: number;
  costGems?: number;
  costPaint?: number;
  newlyUnlockedAchievements?: AchievementId[];
}

export interface RunResultInput {
  stageId: StageId;
  vehicleId: VehicleId;
  distance: number;
  coinsCollected: number;
  gemsCollected: number;
  fuelCansCollected: number;
  bridgesCrossed: number;
  stunts: StuntSummary;
}

export function checkAchievements(save: SaveData): AchievementId[] {
  const unlocked: AchievementId[] = [];
  save.stats.vehiclesMaxed = save.unlockedVehicles.filter((vid) =>
    isVehicleMaxed(vid, save.vehicleUpgrades[vid])
  ).length;
  save.stats.stagesUnlocked = save.unlockedStages.length;

  for (const ach of ACHIEVEMENT_LIST) {
    if (save.unlockedAchievements.includes(ach.id)) continue;
    const progress = ach.getProgress(save);
    if (progress >= ach.target) {
      save.unlockedAchievements.push(ach.id);
      save.coins += ach.rewardCoins;
      save.gems += ach.rewardGems;
      unlocked.push(ach.id);
    }
  }
  return unlocked;
}

export function buyVehicle(save: SaveData, vehicleId: VehicleId): ActionResult {
  const def = VEHICLES_BY_ID[vehicleId];
  if (!def) return { ok: false, error: 'Unknown vehicle.' };
  if (save.unlockedVehicles.includes(vehicleId)) {
    save.selectedVehicle = vehicleId;
    return { ok: true };
  }
  if (save.coins < def.price) {
    return { ok: false, error: 'Not enough coins.' };
  }
  save.coins -= def.price;
  save.unlockedVehicles.push(vehicleId);
  save.selectedVehicle = vehicleId;
  const newlyUnlockedAchievements = checkAchievements(save);
  return { ok: true, costCoins: def.price, newlyUnlockedAchievements };
}

export function buyStage(save: SaveData, stageId: StageId): ActionResult {
  const def = STAGES_BY_ID[stageId];
  if (!def) return { ok: false, error: 'Unknown stage.' };
  if (save.unlockedStages.includes(stageId)) {
    save.selectedStage = stageId;
    return { ok: true };
  }
  if (save.coins < def.price) {
    return { ok: false, error: 'Not enough coins.' };
  }
  save.coins -= def.price;
  save.unlockedStages.push(stageId);
  save.selectedStage = stageId;
  save.stats.stagesUnlocked = save.unlockedStages.length;
  const newlyUnlockedAchievements = checkAchievements(save);
  return { ok: true, costCoins: def.price, newlyUnlockedAchievements };
}

export function buyUpgrade(
  save: SaveData,
  vehicleId: VehicleId,
  slotIndex: 0 | 1 | 2 | 3
): ActionResult {
  const def = VEHICLES_BY_ID[vehicleId];
  if (!def) return { ok: false, error: 'Unknown vehicle.' };
  if (!save.unlockedVehicles.includes(vehicleId)) {
    return { ok: false, error: 'Vehicle is locked.' };
  }
  const levels = save.vehicleUpgrades[vehicleId];
  const current = levels[slotIndex];
  const cost = getUpgradeCost(vehicleId, slotIndex, current);
  if (cost === null) {
    return { ok: false, error: 'Already at max level.' };
  }
  if (save.coins < cost) {
    return { ok: false, error: 'Not enough coins.' };
  }
  save.coins -= cost;
  levels[slotIndex] = current + 1;
  const newlyUnlockedAchievements = checkAchievements(save);
  return { ok: true, costCoins: cost, newlyUnlockedAchievements };
}

export function buyBooster(
  save: SaveData,
  boosterId: BoosterId,
  quantity = 1
): ActionResult {
  const def = BOOSTERS_BY_ID[boosterId];
  if (!def) return { ok: false, error: 'Unknown booster.' };
  if (!Number.isFinite(quantity) || quantity < 1) {
    return { ok: false, error: 'Invalid quantity.' };
  }
  const qty = Math.min(20, Math.floor(quantity));
  const totalCost = def.gemCost * qty;
  if (!Number.isFinite(totalCost) || totalCost < 0) {
    return { ok: false, error: 'Invalid cost.' };
  }
  if (save.gems < totalCost) {
    return { ok: false, error: 'Not enough gems.' };
  }
  save.gems -= totalCost;
  save.boosters[boosterId] = (save.boosters[boosterId] ?? 0) + qty;
  return { ok: true, costGems: totalCost };
}

export function countClaimableMissions(save: SaveData, now = Date.now()): number {
  ensureMissionsFresh(save, now);
  let count = 0;
  for (const m of save.missions.missions) {
    if (!m.claimed && m.progress >= m.target) count += 1;
  }
  if (canClaimToolbox(save, now)) count += 1;
  return count;
}

export function canClaimToolbox(save: SaveData, now = Date.now()): boolean {
  ensureMissionsFresh(save, now);
  if (save.missions.toolboxClaimed) return false;
  return save.missions.missions.every((m) => m.progress >= m.target);
}

export function claimMission(
  save: SaveData,
  missionId: string,
  now = Date.now()
): ActionResult {
  ensureMissionsFresh(save, now);
  const mission = save.missions.missions.find((m) => m.id === missionId);
  if (!mission) return { ok: false, error: 'Mission not found.' };
  if (mission.claimed) return { ok: false, error: 'Already claimed.' };
  if (mission.progress < mission.target) {
    return { ok: false, error: 'Mission not yet completed.' };
  }
  mission.claimed = true;
  const reward: RewardBundle = {
    coins: mission.rewardCoins,
    gems: mission.rewardGems,
    paintTokens: mission.rewardPaint,
  };
  save.coins += reward.coins;
  save.gems += reward.gems;
  save.paintTokens += reward.paintTokens;
  return { ok: true, reward };
}

export function claimMissionToolbox(save: SaveData, now = Date.now()): ActionResult {
  ensureMissionsFresh(save, now);
  if (save.missions.toolboxClaimed) {
    return { ok: false, error: 'Toolbox already claimed.' };
  }
  if (!save.missions.missions.every((m) => m.progress >= m.target)) {
    return { ok: false, error: 'Complete all 3 daily missions first.' };
  }
  save.missions.toolboxClaimed = true;
  const reward: RewardBundle = { ...save.missions.toolboxReward };
  save.coins += reward.coins;
  save.gems += reward.gems;
  save.paintTokens += reward.paintTokens;
  return { ok: true, reward };
}

export function unlockCustomItem(
  save: SaveData,
  category: CustomCategory,
  itemId: string
): ActionResult {
  if (category === 'vehicle') {
    const id = itemId as PaintId;
    const def = PAINTS_BY_ID[id];
    if (!def) return { ok: false, error: 'Unknown paint.' };
    if (save.custom.ownedPaints.includes(id)) return { ok: true };
    if (save.paintTokens < def.paintCost) return { ok: false, error: 'Not enough paint tokens.' };
    save.paintTokens -= def.paintCost;
    save.custom.ownedPaints.push(id);
    return { ok: true, costPaint: def.paintCost };
  }
  if (category === 'driver') {
    const id = itemId as DriverSkinId;
    const def = DRIVER_SKINS_BY_ID[id];
    if (!def) return { ok: false, error: 'Unknown driver skin.' };
    if (save.custom.ownedDrivers.includes(id)) return { ok: true };
    if (save.paintTokens < def.paintCost) return { ok: false, error: 'Not enough paint tokens.' };
    save.paintTokens -= def.paintCost;
    save.custom.ownedDrivers.push(id);
    return { ok: true, costPaint: def.paintCost };
  }
  if (category === 'pets') {
    const id = itemId as PetId;
    const def = PETS_BY_ID[id];
    if (!def) return { ok: false, error: 'Unknown pet.' };
    if (save.custom.ownedPets.includes(id)) return { ok: true };
    if (save.paintTokens < def.paintCost) return { ok: false, error: 'Not enough paint tokens.' };
    save.paintTokens -= def.paintCost;
    save.custom.ownedPets.push(id);
    return { ok: true, costPaint: def.paintCost };
  }
  if (category === 'pedals') {
    const id = itemId as PedalSkinId;
    const def = PEDALS_BY_ID[id];
    if (!def) return { ok: false, error: 'Unknown pedal skin.' };
    if (save.custom.ownedPedals.includes(id)) return { ok: true };
    if (save.paintTokens < def.paintCost) return { ok: false, error: 'Not enough paint tokens.' };
    save.paintTokens -= def.paintCost;
    save.custom.ownedPedals.push(id);
    return { ok: true, costPaint: def.paintCost };
  }
  return { ok: false, error: 'Unknown category.' };
}

export function equipCustomItem(
  save: SaveData,
  category: CustomCategory,
  itemId: string,
  vehicleId?: VehicleId
): ActionResult {
  if (category === 'vehicle') {
    const id = itemId as PaintId;
    if (!save.custom.ownedPaints.includes(id)) return { ok: false, error: 'Paint is locked.' };
    const targetVehicle = vehicleId ?? save.selectedVehicle;
    save.custom.equipped.paint[targetVehicle] = id;
    save.custom.equipped.paintCustomized = {
      ...(save.custom.equipped.paintCustomized ?? {}),
      [targetVehicle]: true,
    };
    return { ok: true };
  }
  if (category === 'driver') {
    const id = itemId as DriverSkinId;
    if (!save.custom.ownedDrivers.includes(id)) return { ok: false, error: 'Driver skin is locked.' };
    save.custom.equipped.driver = id;
    save.custom.equipped.driverCustomized = true;
    return { ok: true };
  }
  if (category === 'pets') {
    const id = itemId as PetId;
    if (!save.custom.ownedPets.includes(id)) return { ok: false, error: 'Pet is locked.' };
    save.custom.equipped.pet = id;
    return { ok: true };
  }
  if (category === 'pedals') {
    const id = itemId as PedalSkinId;
    if (!save.custom.ownedPedals.includes(id)) return { ok: false, error: 'Pedal skin is locked.' };
    save.custom.equipped.pedal = id;
    return { ok: true };
  }
  return { ok: false, error: 'Unknown category.' };
}

export function getShopOfferCooldownRemaining(
  save: SaveData,
  offerId: string,
  now = Date.now()
): number {
  const offer = SHOP_OFFERS.find((o) => o.id === offerId);
  if (!offer || !offer.cooldownMs) return 0;
  if (offer.costCurrency === 'free' && offer.id === 'daily_free_crate') {
    const lastClaim = Number.isFinite(save.lastDailyChestAt) ? save.lastDailyChestAt : 0;
    if (lastClaim <= 0) return 0;
    const elapsed = now - lastClaim;
    // Clamp clock rollback safely to [0, cooldownMs] so future timestamps never lock out for years.
    if (elapsed < 0) return offer.cooldownMs;
    return elapsed >= offer.cooldownMs ? 0 : Math.min(offer.cooldownMs, offer.cooldownMs - elapsed);
  }
  return 0;
}

export function exchangeShopItem(
  save: SaveData,
  offerId: string,
  now = Date.now()
): ActionResult {
  const offer = SHOP_OFFERS.find((o) => o.id === offerId);
  if (!offer) return { ok: false, error: 'Offer not found.' };

  if (offer.costCurrency === 'free') {
    const remaining = getShopOfferCooldownRemaining(save, offerId, now);
    if (remaining > 0) {
      return { ok: false, error: 'Daily supply crate already claimed.' };
    }
    if (offer.id === 'daily_free_crate') {
      save.lastDailyChestAt = now;
    }
  } else if (offer.costCurrency === 'coins') {
    if (save.coins < offer.costAmount) {
      return { ok: false, error: 'Not enough coins.' };
    }
    save.coins -= offer.costAmount;
  } else if (offer.costCurrency === 'gems') {
    if (save.gems < offer.costAmount) {
      return { ok: false, error: 'Not enough gems.' };
    }
    save.gems -= offer.costAmount;
  }

  save.coins += offer.reward.coins;
  save.gems += offer.reward.gems;
  save.paintTokens += offer.reward.paintTokens;
  return {
    ok: true,
    reward: { ...offer.reward },
    costCoins: offer.costCurrency === 'coins' ? offer.costAmount : 0,
    costGems: offer.costCurrency === 'gems' ? offer.costAmount : 0,
  };
}

export function updateStatsAfterRun(
  save: SaveData,
  run: RunResultInput,
  now = Date.now()
): AchievementId[] {
  ensureMissionsFresh(save, now);
  const dist = Math.max(0, Math.floor(run.distance));
  const totalRunCoins = Math.max(0, Math.floor(run.coinsCollected + run.stunts.bonusCoins));
  const totalRunGems = Math.max(0, Math.floor(run.gemsCollected));

  const totalRunAir = Math.max(0, Number.isFinite(run.stunts.totalAirTime) ? run.stunts.totalAirTime : run.stunts.maxAirTime);

  save.stats.totalRaces += 1;
  save.stats.totalDistance += dist;
  save.stats.totalFlips += run.stunts.flips;
  save.stats.totalBackflips += run.stunts.backflips;
  save.stats.totalNeckFlips += run.stunts.neckFlips;
  save.stats.totalAirTime += totalRunAir;
  save.stats.totalCoins += totalRunCoins;
  save.stats.totalGems += totalRunGems;
  save.stats.totalFuelCans += Math.max(0, Math.floor(run.fuelCansCollected));
  save.stats.totalBridgesCrossed += Math.max(0, Math.floor(run.bridgesCrossed));
  save.stats.totalNitroUsed += Math.max(0, Math.floor(run.stunts.nitroUsed));

  if (dist > save.stats.maxSingleRun) save.stats.maxSingleRun = dist;
  if (totalRunCoins > save.stats.bestRunCoins) save.stats.bestRunCoins = totalRunCoins;

  const prevBest = save.bestDistances[run.stageId] ?? 0;
  if (dist > prevBest) {
    save.bestDistances[run.stageId] = dist;
  }

  // Update Daily Mission progress
  for (const m of save.missions.missions) {
    if (m.claimed) continue;
    let next = m.progress;
    switch (m.type) {
      case 'distance_total':
        next += dist;
        break;
      case 'races_played':
        next += 1;
        break;
      case 'distance_single_run':
        next = Math.max(next, dist);
        break;
      case 'flips_total':
        next += run.stunts.flips;
        break;
      case 'backflips_total':
        next += run.stunts.backflips;
        break;
      case 'coins_total':
        next += totalRunCoins;
        break;
      case 'air_time_total':
        next += Math.floor(totalRunAir);
        break;
      case 'fuel_cans_total':
        next += Math.max(0, Math.floor(run.fuelCansCollected));
        break;
      default:
        break;
    }
    m.progress = Math.min(m.target, next);
  }

  return checkAchievements(save);
}
