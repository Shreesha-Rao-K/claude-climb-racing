import type { VehicleDef, VehicleId } from '../core/types';

export const VEHICLE_LIST: VehicleDef[] = [
  {
    id: 'hill_climber',
    name: 'HILL CLIMBER',
    tagline: 'Classic open-top off-roader. Balanced wheelies and agile air control.',
    price: 0,
    fuelCap: 40,
    powerRating: 74,
    maxLevels: [13, 14, 16, 10],
    enginePitchBase: 76,
    engineTone: 'jeep',
    bodyAccent: '#e23228',
    upgrades: [
      {
        key: 'engine',
        slotIndex: 0,
        label: 'ENGINE',
        description: 'Upgrading the engine increases horse power and top speed for steeper climbs.',
        maxLevel: 13,
        // costs[3] = 25000 (Level 4 -> 5 exact reference checkpoint)
        costs: [
          500, 2000, 6000, 25000, 42000, 65000, 95000, 135000, 185000, 245000,
          320000, 410000,
        ],
      },
      {
        key: 'suspension',
        slotIndex: 1,
        label: 'SUSPENSION',
        description: 'Lower weight point and better shock absorption improve stability over rough hills.',
        maxLevel: 14,
        // costs[3] = 25000 (Level 4 -> 5 exact reference checkpoint)
        costs: [
          500, 2000, 6000, 25000, 42000, 65000, 95000, 130000, 175000, 230000,
          295000, 370000, 460000,
        ],
      },
      {
        key: 'tires',
        slotIndex: 2,
        label: 'TIRES',
        description: 'Improved tires result in better traction and better power delivery to the ground.',
        maxLevel: 16,
        // costs[2] = 16000 (Level 3 -> 4 exact reference checkpoint)
        costs: [
          500, 2500, 16000, 25000, 40000, 60000, 85000, 115000, 150000, 195000,
          250000, 315000, 390000, 475000, 575000,
        ],
      },
      {
        key: 'fourth',
        slotIndex: 3,
        label: '4WD',
        description: 'Four wheel drive delivers stronger acceleration and superior hill climbing grip.',
        maxLevel: 10,
        // costs[2] = 16000 (Level 3 -> 4 exact reference checkpoint)
        costs: [
          500, 2500, 16000, 28000, 48000, 75000, 115000, 170000, 245000,
        ],
      },
    ],
    physics: {
      chassisHalfW: 1.55,
      chassisHalfH: 0.48,
      wheelBase: 2.24,
      wheelRadius: 0.52,
      frontWheelOffsetY: 0.56,
      rearWheelOffsetY: 0.56,
      wheelDensity: 1.65,
      chassisDensity: 1.15,
      chassisRestitution: 0.08,
      headOffsetX: -0.22,
      headOffsetY: -1.16,
      headRadius: 0.34,
      hasAntenna: true,
      antennaAnchorX: -1.42,
      antennaAnchorY: -0.34,
      petOffsetX: -0.96,
      petOffsetY: -0.66,
      baseTorque: 92,
      maxMotorSpeed: 29,
      airPitchTorque: 52,
      baseSuspensionHz: 4.3,
      baseSuspensionDamping: 0.72,
      baseTireFriction: 1.55,
      fuelBurnRate: 1.0,
    },
  },
  {
    id: 'super_hill_climber',
    name: 'SUPER HILL CLIMBER',
    tagline: 'Roll-cage monster jeep with knobby tires, heavy torque, and planted suspension.',
    price: 10,
    fuelCap: 40,
    powerRating: 86,
    maxLevels: [11, 11, 11, 11],
    enginePitchBase: 60,
    engineTone: 'super',
    bodyAccent: '#d9261f',
    upgrades: [
      {
        key: 'engine',
        slotIndex: 0,
        label: 'ENGINE',
        description: 'Supercharged V8 output pushes massive torque up extreme canyon grades.',
        maxLevel: 11,
        costs: [
          8000, 16000, 28000, 45000, 68000, 98000, 138000, 190000, 255000,
          340000,
        ],
      },
      {
        key: 'suspension',
        slotIndex: 1,
        label: 'SUSPENSION',
        description: 'Heavy coil-over shocks smooth out bridge drops and brutal landings.',
        maxLevel: 11,
        costs: [
          8000, 16000, 28000, 45000, 68000, 98000, 138000, 190000, 255000,
          340000,
        ],
      },
      {
        key: 'tires',
        slotIndex: 2,
        label: 'TIRES',
        description: 'Deep knobby off-road treads bite hard into dirt, dunes, and icy slopes.',
        maxLevel: 11,
        costs: [
          8000, 16000, 28000, 45000, 68000, 98000, 138000, 190000, 255000,
          340000,
        ],
      },
      {
        key: 'fourth',
        slotIndex: 3,
        label: '4WD',
        description: 'Locked heavy-duty 4WD sends balanced grunt to both oversize wheels.',
        maxLevel: 11,
        costs: [
          8000, 16000, 28000, 45000, 68000, 98000, 138000, 190000, 255000,
          340000,
        ],
      },
    ],
    physics: {
      chassisHalfW: 1.72,
      chassisHalfH: 0.56,
      wheelBase: 2.52,
      wheelRadius: 0.64,
      frontWheelOffsetY: 0.66,
      rearWheelOffsetY: 0.66,
      wheelDensity: 1.85,
      chassisDensity: 1.32,
      chassisRestitution: 0.06,
      headOffsetX: -0.18,
      headOffsetY: -1.24,
      headRadius: 0.34,
      hasAntenna: true,
      antennaAnchorX: -1.56,
      antennaAnchorY: -0.44,
      petOffsetX: -1.08,
      petOffsetY: -0.78,
      baseTorque: 128,
      maxMotorSpeed: 33,
      airPitchTorque: 58,
      baseSuspensionHz: 4.8,
      baseSuspensionDamping: 0.78,
      baseTireFriction: 1.85,
      fuelBurnRate: 1.02,
    },
  },
  {
    id: 'motocross_bike',
    name: 'MOTOCROSS BIKE',
    tagline: 'Featherweight dirt bike engineered for massive air and lightning-fast flips.',
    price: 75000,
    fuelCap: 40,
    powerRating: 90,
    maxLevels: [12, 12, 12, 10],
    enginePitchBase: 142,
    engineTone: 'bike',
    bodyAccent: '#1ca6f2',
    factoryLook: {
      paint: {
        primary: '#24aee8',
        secondary: '#1273a8',
        accent: '#182433',
        stripe: '#e8f7ff',
      },
    },
    upgrades: [
      {
        key: 'engine',
        slotIndex: 0,
        label: 'ENGINE',
        description: 'High-revving two-stroke motor launches off every crest with crisp snap.',
        maxLevel: 12,
        costs: [
          10000, 20000, 35000, 56000, 84000, 120000, 168000, 225000, 295000,
          380000, 480000,
        ],
      },
      {
        key: 'suspension',
        slotIndex: 1,
        label: 'SUSPENSION',
        description: 'Long-travel inverted forks soak up towering landings without bucking.',
        maxLevel: 12,
        costs: [
          10000, 20000, 35000, 56000, 84000, 120000, 168000, 225000, 295000,
          380000, 480000,
        ],
      },
      {
        key: 'tires',
        slotIndex: 2,
        label: 'TIRES',
        description: 'Razor-edged motocross knobbies dig deep for instant wheelie acceleration.',
        maxLevel: 12,
        costs: [
          10000, 20000, 35000, 56000, 84000, 120000, 168000, 225000, 295000,
          380000, 480000,
        ],
      },
      {
        key: 'fourth',
        slotIndex: 3,
        label: 'BALANCE',
        description: 'Sharpens mid-air pitch control for cleaner multi-flips and smooth landings.',
        maxLevel: 10,
        costs: [
          10000, 22000, 40000, 68000, 108000, 160000, 225000, 310000, 420000,
        ],
      },
    ],
    physics: {
      chassisHalfW: 1.24,
      chassisHalfH: 0.36,
      wheelBase: 1.98,
      wheelRadius: 0.5,
      frontWheelOffsetY: 0.54,
      rearWheelOffsetY: 0.54,
      wheelDensity: 1.25,
      chassisDensity: 0.9,
      chassisRestitution: 0.1,
      headOffsetX: -0.05,
      headOffsetY: -1.16,
      headRadius: 0.33,
      hasAntenna: false,
      antennaAnchorX: 0,
      antennaAnchorY: 0,
      petOffsetX: -0.82,
      petOffsetY: -0.62,
      baseTorque: 106,
      maxMotorSpeed: 37,
      airPitchTorque: 84,
      baseSuspensionHz: 5.4,
      baseSuspensionDamping: 0.68,
      baseTireFriction: 1.75,
      fuelBurnRate: 0.98,
    },
  },
  {
    id: 'automobile',
    name: 'AUTOMOBILE',
    tagline: 'Vintage brass-trimmed carriage with sky-high top speed and bouncy charm.',
    price: 175000,
    fuelCap: 40,
    powerRating: 97,
    maxLevels: [12, 12, 12, 10],
    enginePitchBase: 52,
    engineTone: 'vintage',
    bodyAccent: '#1e7a44',
    factoryLook: {
      paint: {
        primary: '#1f6f42',
        secondary: '#124628',
        accent: '#1d221f',
        stripe: '#d4af37',
      },
      driverHatStyle: 'top_hat',
    },
    upgrades: [
      {
        key: 'engine',
        slotIndex: 0,
        label: 'ENGINE',
        description: 'Tuned grand-touring cylinder block pushes blistering speed on open valleys.',
        maxLevel: 12,
        costs: [
          15000, 30000, 52000, 82000, 122000, 172000, 235000, 315000, 410000,
          520000, 650000,
        ],
      },
      {
        key: 'suspension',
        slotIndex: 1,
        label: 'SUSPENSION',
        description: 'Upgraded leaf springs tame the tall carriage bounce at high speed.',
        maxLevel: 12,
        costs: [
          15000, 30000, 52000, 82000, 122000, 172000, 235000, 315000, 410000,
          520000, 650000,
        ],
      },
      {
        key: 'tires',
        slotIndex: 2,
        label: 'TIRES',
        description: 'Reinforced tall rubber rims grip firmly without losing vintage momentum.',
        maxLevel: 12,
        costs: [
          15000, 30000, 52000, 82000, 122000, 172000, 235000, 315000, 410000,
          520000, 650000,
        ],
      },
      {
        key: 'fourth',
        slotIndex: 3,
        label: 'DRIVETRAIN',
        description: 'Modernized dual-axle gearbox adds torque and smoother throttle delivery.',
        maxLevel: 10,
        costs: [
          15000, 32000, 58000, 96000, 148000, 215000, 300000, 405000, 535000,
        ],
      },
    ],
    physics: {
      chassisHalfW: 1.68,
      chassisHalfH: 0.58,
      wheelBase: 2.58,
      wheelRadius: 0.62,
      frontWheelOffsetY: 0.68,
      rearWheelOffsetY: 0.68,
      wheelDensity: 1.7,
      chassisDensity: 1.22,
      chassisRestitution: 0.08,
      headOffsetX: -0.22,
      headOffsetY: -1.36,
      headRadius: 0.34,
      hasAntenna: false,
      antennaAnchorX: 0,
      antennaAnchorY: 0,
      petOffsetX: 0.52,
      petOffsetY: -0.78,
      baseTorque: 138,
      maxMotorSpeed: 40,
      airPitchTorque: 50,
      baseSuspensionHz: 3.9,
      baseSuspensionDamping: 0.64,
      baseTireFriction: 1.65,
      fuelBurnRate: 1.04,
    },
  },
];

export const VEHICLES_BY_ID: Record<VehicleId, VehicleDef> = VEHICLE_LIST.reduce(
  (acc, v) => {
    acc[v.id] = v;
    return acc;
  },
  {} as Record<VehicleId, VehicleDef>
);

export function getUpgradeCost(vehicleId: VehicleId, slotIndex: 0 | 1 | 2 | 3, currentLevel: number): number | null {
  if (!Number.isFinite(currentLevel) || currentLevel < 1) return null;
  const def = VEHICLES_BY_ID[vehicleId];
  const upg = def?.upgrades[slotIndex];
  if (!upg) return null;
  const level = Math.floor(currentLevel);
  if (level >= upg.maxLevel) return null;
  return upg.costs[level - 1] ?? null;
}

export function isVehicleMaxed(vehicleId: VehicleId, levels: [number, number, number, number]): boolean {
  const def = VEHICLES_BY_ID[vehicleId];
  if (!def) return false;
  return def.upgrades.every((upg, i) => levels[i] >= upg.maxLevel);
}
