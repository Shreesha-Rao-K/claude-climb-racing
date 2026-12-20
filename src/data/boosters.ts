import type { BoosterDef, BoosterId } from '../core/types';

export const SECOND_CHANCE_GEM_COST = 20;

export const BOOSTER_LIST: BoosterDef[] = [
  {
    id: 'nitro',
    name: 'NITRO BOOSTER',
    shortName: 'NITRO',
    description: 'Fires a burst of blue rocket thrust forward whenever you tap the bottle or Shift.',
    gemCost: 30,
    isActive: true,
    color: '#259eff',
  },
  {
    id: 'turbo',
    name: 'TURBO CHARGER',
    shortName: 'TURBO',
    description: 'Adds +25% extra engine torque and faster RPM climb for an entire run.',
    gemCost: 40,
    isActive: false,
    color: '#ff9624',
  },
  {
    id: 'fuelBoost',
    name: 'FUEL BOOST',
    shortName: 'FUEL',
    description: 'Reduces fuel burn rate by 35% so you can stretch further between jerrycans.',
    gemCost: 25,
    isActive: false,
    color: '#ef3c2d',
  },
  {
    id: 'spikedTires',
    name: 'SPIKED TIRES',
    shortName: 'SPIKES',
    description: 'Massive grip boost on steep hills, desert dunes, and slippery Arctic ice.',
    gemCost: 35,
    isActive: false,
    color: '#88d42f',
  },
  {
    id: 'parachute',
    name: 'PARACHUTE',
    shortName: 'GLIDER',
    description: 'Slows extreme falls and gently levels your vehicle in mid-air.',
    gemCost: 40,
    isActive: false,
    color: '#b66cff',
  },
];

export const BOOSTERS_BY_ID: Record<BoosterId, BoosterDef> = BOOSTER_LIST.reduce(
  (acc, b) => {
    acc[b.id] = b;
    return acc;
  },
  {} as Record<BoosterId, BoosterDef>
);
