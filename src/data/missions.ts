import type { MissionTemplate, RewardBundle, ShopOfferDef } from '../core/types';

/** Exact Red Toolbox reward observed in reference Daily Missions screen. */
export const DAILY_TOOLBOX_REWARD: RewardBundle = {
  coins: 45000,
  gems: 100,
  paintTokens: 1,
};

export const MISSION_REFRESH_MS = 24 * 60 * 60 * 1000;

export const MISSION_POOL: MissionTemplate[] = [
  {
    id: 'drive_1500',
    title: 'DRIVE 1500M DISTANCE',
    type: 'distance_total',
    target: 1500,
    rewardCoins: 15000,
    rewardGems: 20,
    rewardPaint: 0,
  },
  {
    id: 'play_6_races',
    title: 'PLAY 6 RACES',
    type: 'races_played',
    target: 6,
    rewardCoins: 10000,
    rewardGems: 15,
    rewardPaint: 0,
  },
  {
    id: 'single_run_400',
    title: 'DRIVE 400M IN ONE RUN',
    type: 'distance_single_run',
    target: 400,
    rewardCoins: 20000,
    rewardGems: 25,
    rewardPaint: 0,
  },
  {
    id: 'perform_5_flips',
    title: 'PERFORM 5 FLIPS',
    type: 'flips_total',
    target: 5,
    rewardCoins: 12000,
    rewardGems: 20,
    rewardPaint: 0,
  },
  {
    id: 'perform_3_backflips',
    title: 'DO 3 BACKFLIPS',
    type: 'backflips_total',
    target: 3,
    rewardCoins: 12000,
    rewardGems: 20,
    rewardPaint: 0,
  },
  {
    id: 'collect_1500_coins',
    title: 'COLLECT 1500 COINS',
    type: 'coins_total',
    target: 1500,
    rewardCoins: 15000,
    rewardGems: 20,
    rewardPaint: 0,
  },
  {
    id: 'air_time_12s',
    title: 'GET 12S AIR TIME',
    type: 'air_time_total',
    target: 12,
    rewardCoins: 12000,
    rewardGems: 15,
    rewardPaint: 0,
  },
  {
    id: 'collect_8_fuel',
    title: 'GRAB 8 FUEL CANS',
    type: 'fuel_cans_total',
    target: 8,
    rewardCoins: 10000,
    rewardGems: 15,
    rewardPaint: 0,
  },
];

export const DEFAULT_DAILY_TEMPLATE_IDS: [string, string, string] = [
  'drive_1500',
  'play_6_races',
  'single_run_400',
];

/** Ad-free in-game Shop exchange offers (strictly in-game currency or cooldown crate). */
export const SHOP_OFFERS: ShopOfferDef[] = [
  {
    id: 'daily_free_crate',
    title: 'DAILY SUPPLY CRATE',
    description: 'Free garage bonus chest available once every 24 hours.',
    costCurrency: 'free',
    costAmount: 0,
    reward: { coins: 5000, gems: 20, paintTokens: 1 },
    cooldownMs: 24 * 60 * 60 * 1000,
    badge: 'FREE',
  },
  {
    id: 'gems_to_coins_sm',
    title: 'GARAGE COIN STASH',
    description: 'Trade gems for quick upgrade cash.',
    costCurrency: 'gems',
    costAmount: 25,
    reward: { coins: 15000, gems: 0, paintTokens: 0 },
  },
  {
    id: 'gems_to_coins_lg',
    title: 'PRO COIN VAULT',
    description: 'Big coin payout to unlock stages and vehicles faster.',
    costCurrency: 'gems',
    costAmount: 80,
    reward: { coins: 60000, gems: 0, paintTokens: 0 },
    badge: 'BEST',
  },
  {
    id: 'gems_to_paint_55',
    title: 'PAINT BUCKET PACK',
    description: 'Stock up on paint tokens for skins, pets, and pedals.',
    costCurrency: 'gems',
    costAmount: 35,
    reward: { coins: 0, gems: 0, paintTokens: 55 },
  },
  {
    id: 'coins_to_gems',
    title: 'GEM EXCHANGE',
    description: 'Convert spare racing coins into blue gems for boosters.',
    costCurrency: 'coins',
    costAmount: 25000,
    reward: { coins: 0, gems: 30, paintTokens: 0 },
  },
  {
    id: 'coins_to_paint',
    title: 'CUSTOMIZER BUCKET',
    description: 'Convert spare coins directly into 30 paint tokens.',
    costCurrency: 'coins',
    costAmount: 18000,
    reward: { coins: 0, gems: 0, paintTokens: 30 },
  },
];
