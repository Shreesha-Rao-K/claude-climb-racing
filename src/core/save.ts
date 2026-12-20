import { ACHIEVEMENT_LIST } from '../data/achievements';
import {
  DRIVER_SKINS_BY_ID,
  PAINTS_BY_ID,
  PEDALS_BY_ID,
  PETS_BY_ID,
} from '../data/customization';
import {
  DAILY_TOOLBOX_REWARD,
  DEFAULT_DAILY_TEMPLATE_IDS,
  MISSION_POOL,
  MISSION_REFRESH_MS,
} from '../data/missions';
import { STAGES_BY_ID, STAGE_LIST } from '../data/stages';
import { VEHICLES_BY_ID, VEHICLE_LIST, isVehicleMaxed } from '../data/vehicles';
import { mulberry32, stringToSeed } from './rng';
import type {
  AchievementId,
  BoosterId,
  DriverSkinId,
  GameStats,
  LanguageOption,
  MissionProgress,
  MissionsState,
  PaintId,
  PedalSkinId,
  PetId,
  SaveData,
  SettingsData,
  StageId,
  VehicleId,
} from './types';

export const SAVE_KEY = 'hcr_clone_save_v1';
export const SAVE_VERSION = 1;

const VALID_LANGUAGES: LanguageOption[] = [
  'English',
  'Español',
  'Français',
  'Deutsch',
  'Português',
];

const BOOSTER_IDS: BoosterId[] = [
  'nitro',
  'turbo',
  'fuelBoost',
  'spikedTires',
  'parachute',
];

const VALID_ACHIEVEMENT_IDS = new Set<AchievementId>(
  ACHIEVEMENT_LIST.map((a) => a.id)
);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function generatePlayerId(): string {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback below.
  }
  // RFC4122 v4 fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getDayKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNextRefreshTimestamp(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(24, 0, 0, 0);
  const ts = d.getTime();
  return ts > now ? ts : now + MISSION_REFRESH_MS;
}

export function createDailyMissions(now = Date.now(), useDefaultFirstSet = true): MissionsState {
  const dayKey = getDayKey(now);
  let chosenIds: string[];

  if (useDefaultFirstSet) {
    chosenIds = [...DEFAULT_DAILY_TEMPLATE_IDS];
  } else {
    const rng = mulberry32(stringToSeed(`hcr-missions-${dayKey}`));
    const pool = [...MISSION_POOL];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    chosenIds = pool.slice(0, 3).map((t) => t.id);
  }

  const missions: MissionProgress[] = chosenIds.map((tid, idx) => {
    const tpl = MISSION_POOL.find((m) => m.id === tid) ?? MISSION_POOL[idx];
    return {
      id: `${dayKey}_${tpl.id}_${idx}`,
      templateId: tpl.id,
      title: tpl.title,
      type: tpl.type,
      target: tpl.target,
      progress: 0,
      claimed: false,
      rewardCoins: tpl.rewardCoins,
      rewardGems: tpl.rewardGems,
      rewardPaint: tpl.rewardPaint,
    };
  });

  return {
    dayKey,
    refreshAt: getNextRefreshTimestamp(now),
    difficulty: 'EASY',
    missions,
    toolboxClaimed: false,
    toolboxReward: { ...DAILY_TOOLBOX_REWARD },
  };
}

function createEmptyStats(): GameStats {
  return {
    totalDistance: 0,
    totalRaces: 0,
    totalFlips: 0,
    totalBackflips: 0,
    totalNeckFlips: 0,
    totalAirTime: 0,
    totalCoins: 0,
    totalGems: 0,
    totalFuelCans: 0,
    totalBridgesCrossed: 0,
    totalNitroUsed: 0,
    maxSingleRun: 0,
    bestRunCoins: 0,
    vehiclesMaxed: 0,
    stagesUnlocked: 1,
  };
}

function createDefaultPaintMap(): Record<VehicleId, PaintId> {
  return {
    hill_climber: 'classic_red',
    super_hill_climber: 'classic_red',
    motocross_bike: 'classic_red',
    automobile: 'classic_red',
  };
}

function createDefaultBestDistances(): Record<StageId, number> {
  return {
    countryside: 0,
    seasons: 0,
    desert: 0,
    arctic: 0,
    moon: 0,
  };
}

function createDefaultUpgrades(): Record<VehicleId, [number, number, number, number]> {
  return {
    hill_climber: [1, 1, 1, 1],
    super_hill_climber: [1, 1, 1, 1],
    motocross_bike: [1, 1, 1, 1],
    automobile: [1, 1, 1, 1],
  };
}

function createDefaultBoosters(): Record<BoosterId, number> {
  return {
    nitro: 0,
    turbo: 0,
    fuelBoost: 0,
    spikedTires: 0,
    parachute: 0,
  };
}

export function createDefaultSave(now = Date.now()): SaveData {
  return {
    version: SAVE_VERSION,
    playerId: generatePlayerId(),
    coins: 0,
    gems: 50,
    paintTokens: 2,
    unlockedVehicles: ['hill_climber'],
    selectedVehicle: 'hill_climber',
    vehicleUpgrades: createDefaultUpgrades(),
    unlockedStages: ['countryside'],
    selectedStage: 'countryside',
    bestDistances: createDefaultBestDistances(),
    boosters: createDefaultBoosters(),
    custom: {
      ownedPaints: ['classic_red'],
      ownedDrivers: ['newton_bill'],
      ownedPets: ['none'],
      ownedPedals: ['classic'],
      equipped: {
        paint: createDefaultPaintMap(),
        driver: 'newton_bill',
        pet: 'none',
        pedal: 'classic',
      },
    },
    missions: createDailyMissions(now, true),
    unlockedAchievements: [],
    stats: createEmptyStats(),
    lastDailyChestAt: 0,
    settings: {
      music: true,
      sounds: true,
      drawDirt: true,
      showPedals: true,
      language: 'English',
    },
  };
}

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function toSafeNonNegFloat(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, value);
}

function uniqueValid<T extends string>(
  raw: unknown,
  isValid: (v: string) => v is T,
  required: T[]
): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const req of required) {
    out.push(req);
    seen.add(req);
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && isValid(item) && !seen.has(item)) {
        out.push(item);
        seen.add(item);
      }
    }
  }
  return out;
}

function isVehicleId(v: string): v is VehicleId {
  return v in VEHICLES_BY_ID;
}

function isStageId(v: string): v is StageId {
  return v in STAGES_BY_ID;
}

function isPaintId(v: string): v is PaintId {
  return v in PAINTS_BY_ID;
}

function isDriverSkinId(v: string): v is DriverSkinId {
  return v in DRIVER_SKINS_BY_ID;
}

function isPetId(v: string): v is PetId {
  return v in PETS_BY_ID;
}

function isPedalSkinId(v: string): v is PedalSkinId {
  return v in PEDALS_BY_ID;
}

function sanitizeMissions(raw: unknown, now: number): MissionsState {
  if (!raw || typeof raw !== 'object') {
    return createDailyMissions(now, true);
  }
  const obj = raw as Partial<MissionsState>;
  const dayKey = getDayKey(now);
  const expired =
    typeof obj.refreshAt !== 'number' ||
    !Number.isFinite(obj.refreshAt) ||
    obj.refreshAt <= now ||
    obj.dayKey !== dayKey;

  if (expired || !Array.isArray(obj.missions) || obj.missions.length !== 3) {
    return createDailyMissions(now, false);
  }

  const missions: MissionProgress[] = obj.missions.map((m, i) => {
    const fallbackTpl = MISSION_POOL[i] ?? MISSION_POOL[0];
    const mo = (m && typeof m === 'object' ? m : {}) as Partial<MissionProgress>;
    const tpl =
      MISSION_POOL.find((t) => t.id === mo.templateId) ?? fallbackTpl;
    const target = Math.max(1, toSafeNonNegInt(mo.target, tpl.target));
    const progress = Math.min(target, toSafeNonNegInt(mo.progress, 0));
    return {
      id: typeof mo.id === 'string' && mo.id ? mo.id : `${dayKey}_${tpl.id}_${i}`,
      templateId: tpl.id,
      title: typeof mo.title === 'string' && mo.title ? mo.title : tpl.title,
      type: tpl.type,
      target,
      progress,
      claimed: Boolean(mo.claimed),
      rewardCoins: toSafeNonNegInt(mo.rewardCoins, tpl.rewardCoins),
      rewardGems: toSafeNonNegInt(mo.rewardGems, tpl.rewardGems),
      rewardPaint: toSafeNonNegInt(mo.rewardPaint, tpl.rewardPaint),
    };
  });

  return {
    dayKey,
    refreshAt: getNextRefreshTimestamp(now),
    difficulty: obj.difficulty === 'MEDIUM' || obj.difficulty === 'HARD' ? obj.difficulty : 'EASY',
    missions,
    toolboxClaimed: Boolean(obj.toolboxClaimed),
    toolboxReward: { ...DAILY_TOOLBOX_REWARD },
  };
}

export function migrateSave(raw: unknown, now = Date.now()): SaveData {
  const base = createDefaultSave(now);
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const obj = raw as Record<string, unknown>;

  const playerId =
    typeof obj.playerId === 'string' && obj.playerId.trim().length >= 8
      ? obj.playerId.trim()
      : base.playerId;

  const unlockedVehicles = uniqueValid(obj.unlockedVehicles, isVehicleId, ['hill_climber']);
  const selectedVehicle =
    typeof obj.selectedVehicle === 'string' &&
    isVehicleId(obj.selectedVehicle) &&
    unlockedVehicles.includes(obj.selectedVehicle)
      ? obj.selectedVehicle
      : 'hill_climber';

  const rawUpgrades =
    obj.vehicleUpgrades && typeof obj.vehicleUpgrades === 'object'
      ? (obj.vehicleUpgrades as Record<string, unknown>)
      : {};
  const vehicleUpgrades = createDefaultUpgrades();
  for (const v of VEHICLE_LIST) {
    const arr = rawUpgrades[v.id];
    if (Array.isArray(arr)) {
      vehicleUpgrades[v.id] = [
        Math.max(1, Math.min(v.maxLevels[0], toSafeNonNegInt(arr[0], 1))),
        Math.max(1, Math.min(v.maxLevels[1], toSafeNonNegInt(arr[1], 1))),
        Math.max(1, Math.min(v.maxLevels[2], toSafeNonNegInt(arr[2], 1))),
        Math.max(1, Math.min(v.maxLevels[3], toSafeNonNegInt(arr[3], 1))),
      ];
    }
  }

  const unlockedStages = uniqueValid(obj.unlockedStages, isStageId, ['countryside']);
  const selectedStage =
    typeof obj.selectedStage === 'string' &&
    isStageId(obj.selectedStage) &&
    unlockedStages.includes(obj.selectedStage)
      ? obj.selectedStage
      : 'countryside';

  const rawBest =
    obj.bestDistances && typeof obj.bestDistances === 'object'
      ? (obj.bestDistances as Record<string, unknown>)
      : {};
  const bestDistances = createDefaultBestDistances();
  for (const s of STAGE_LIST) {
    bestDistances[s.id] = toSafeNonNegFloat(rawBest[s.id], 0);
  }

  const rawBoosters =
    obj.boosters && typeof obj.boosters === 'object'
      ? (obj.boosters as Record<string, unknown>)
      : {};
  const boosters = createDefaultBoosters();
  for (const bid of BOOSTER_IDS) {
    boosters[bid] = toSafeNonNegInt(rawBoosters[bid], 0);
  }

  const rawCustom =
    obj.custom && typeof obj.custom === 'object'
      ? (obj.custom as Record<string, unknown>)
      : {};
  const ownedPaints = uniqueValid(rawCustom.ownedPaints, isPaintId, ['classic_red']);
  const ownedDrivers = uniqueValid(rawCustom.ownedDrivers, isDriverSkinId, ['newton_bill']);
  const ownedPets = uniqueValid(rawCustom.ownedPets, isPetId, ['none']);
  const ownedPedals = uniqueValid(rawCustom.ownedPedals, isPedalSkinId, ['classic']);

  const rawEquipped =
    rawCustom.equipped && typeof rawCustom.equipped === 'object'
      ? (rawCustom.equipped as Record<string, unknown>)
      : {};
  const rawPaintMap =
    rawEquipped.paint && typeof rawEquipped.paint === 'object'
      ? (rawEquipped.paint as Record<string, unknown>)
      : {};
  const paint = createDefaultPaintMap();
  for (const v of VEHICLE_LIST) {
    const p = rawPaintMap[v.id];
    paint[v.id] =
      typeof p === 'string' && isPaintId(p) && ownedPaints.includes(p)
        ? p
        : 'classic_red';
  }

  const driver =
    typeof rawEquipped.driver === 'string' &&
    isDriverSkinId(rawEquipped.driver) &&
    ownedDrivers.includes(rawEquipped.driver)
      ? rawEquipped.driver
      : 'newton_bill';
  const pet =
    typeof rawEquipped.pet === 'string' &&
    isPetId(rawEquipped.pet) &&
    ownedPets.includes(rawEquipped.pet)
      ? rawEquipped.pet
      : 'none';
  const pedal =
    typeof rawEquipped.pedal === 'string' &&
    isPedalSkinId(rawEquipped.pedal) &&
    ownedPedals.includes(rawEquipped.pedal)
      ? rawEquipped.pedal
      : 'classic';

  const unlockedAchievements: AchievementId[] = [];
  const achSeen = new Set<AchievementId>();
  if (Array.isArray(obj.unlockedAchievements)) {
    for (const a of obj.unlockedAchievements) {
      if (
        typeof a === 'string' &&
        VALID_ACHIEVEMENT_IDS.has(a as AchievementId) &&
        !achSeen.has(a as AchievementId)
      ) {
        const id = a as AchievementId;
        unlockedAchievements.push(id);
        achSeen.add(id);
      }
    }
  }

  const rawStats =
    obj.stats && typeof obj.stats === 'object'
      ? (obj.stats as Record<string, unknown>)
      : {};
  const stats: GameStats = {
    totalDistance: toSafeNonNegFloat(rawStats.totalDistance, 0),
    totalRaces: toSafeNonNegInt(rawStats.totalRaces, 0),
    totalFlips: toSafeNonNegInt(rawStats.totalFlips, 0),
    totalBackflips: toSafeNonNegInt(rawStats.totalBackflips, 0),
    totalNeckFlips: toSafeNonNegInt(rawStats.totalNeckFlips, 0),
    totalAirTime: toSafeNonNegFloat(rawStats.totalAirTime, 0),
    totalCoins: toSafeNonNegInt(rawStats.totalCoins, 0),
    totalGems: toSafeNonNegInt(rawStats.totalGems, 0),
    totalFuelCans: toSafeNonNegInt(rawStats.totalFuelCans, 0),
    totalBridgesCrossed: toSafeNonNegInt(rawStats.totalBridgesCrossed, 0),
    totalNitroUsed: toSafeNonNegInt(rawStats.totalNitroUsed, 0),
    maxSingleRun: toSafeNonNegFloat(rawStats.maxSingleRun, 0),
    bestRunCoins: toSafeNonNegInt(rawStats.bestRunCoins, 0),
    vehiclesMaxed: unlockedVehicles.filter((vid) =>
      isVehicleMaxed(vid, vehicleUpgrades[vid])
    ).length,
    stagesUnlocked: unlockedStages.length,
  };

  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};
  const settings: SettingsData = {
    music: typeof rawSettings.music === 'boolean' ? rawSettings.music : true,
    sounds: typeof rawSettings.sounds === 'boolean' ? rawSettings.sounds : true,
    drawDirt: typeof rawSettings.drawDirt === 'boolean' ? rawSettings.drawDirt : true,
    showPedals: typeof rawSettings.showPedals === 'boolean' ? rawSettings.showPedals : true,
    language:
      typeof rawSettings.language === 'string' &&
      VALID_LANGUAGES.includes(rawSettings.language as LanguageOption)
        ? (rawSettings.language as LanguageOption)
        : 'English',
  };

  return {
    version: SAVE_VERSION,
    playerId,
    coins: toSafeNonNegInt(obj.coins, base.coins),
    gems: toSafeNonNegInt(obj.gems, base.gems),
    paintTokens: toSafeNonNegInt(obj.paintTokens, base.paintTokens),
    unlockedVehicles,
    selectedVehicle,
    vehicleUpgrades,
    unlockedStages,
    selectedStage,
    bestDistances,
    boosters,
    custom: {
      ownedPaints,
      ownedDrivers,
      ownedPets,
      ownedPedals,
      equipped: { paint, driver, pet, pedal },
    },
    missions: sanitizeMissions(obj.missions, now),
    unlockedAchievements,
    stats,
    lastDailyChestAt: toSafeNonNegInt(obj.lastDailyChestAt, 0),
    settings,
  };
}

export function loadSave(storage?: StorageLike, now = Date.now()): SaveData {
  const store = storage ?? getDefaultStorage();
  if (!store) return createDefaultSave(now);
  try {
    const raw = store.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave(now);
    const parsed: unknown = JSON.parse(raw);
    return migrateSave(parsed, now);
  } catch {
    return createDefaultSave(now);
  }
}

export function persistSave(save: SaveData, storage?: StorageLike): boolean {
  const store = storage ?? getDefaultStorage();
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function resetSave(storage?: StorageLike, now = Date.now()): SaveData {
  const fresh = createDefaultSave(now);
  persistSave(fresh, storage);
  return fresh;
}

export function ensureMissionsFresh(save: SaveData, now = Date.now()): boolean {
  const currentDay = getDayKey(now);
  if (
    !save.missions ||
    save.missions.dayKey !== currentDay ||
    save.missions.refreshAt <= now
  ) {
    save.missions = createDailyMissions(now, false);
    return true;
  }
  return false;
}

/** Space-grouped thousands formatter matching the game's bold numeric counters (e.g. "45 000"). */
export function formatSpacedNumber(value: number): string {
  const n = Math.floor(Number.isFinite(value) ? value : 0);
  const sign = n < 0 ? '-' : '';
  return sign + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
