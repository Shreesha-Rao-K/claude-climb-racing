/**
 * Shared TypeScript contracts for Hill Climb Racing Web Clone.
 *
 * Coordinate convention for exported RenderState / Terrain / Items / Bridges:
 * - Planck.js simulates internally in SI meters with +Y UP.
 * - On export into RenderState, coordinates remain in SI meters (1m ≈ 28px at zoom 1),
 *   but Y is mapped to Canvas orientation (+Y DOWN) and angle is clockwise-positive.
 *   Never mix Planck (+Y up) coordinates into RenderState.
 */

export type VehicleId =
  | 'hill_climber'
  | 'super_hill_climber'
  | 'motocross_bike'
  | 'automobile';

export type StageId = 'countryside' | 'seasons' | 'desert' | 'arctic' | 'moon';

export type BoosterId = 'nitro' | 'turbo' | 'fuelBoost' | 'spikedTires' | 'parachute';

export type UpgradeKey = 'engine' | 'suspension' | 'tires' | 'fourth';

export type CustomCategory = 'vehicle' | 'driver' | 'pets' | 'pedals';

export type PaintId =
  | 'classic_red'
  | 'racing_blue'
  | 'hazard_yellow'
  | 'forest_green'
  | 'sunset_orange'
  | 'carbon_black'
  | 'royal_purple';

export type DriverSkinId =
  | 'newton_bill'
  | 'stunt_helmet'
  | 'top_hat'
  | 'arctic_parka'
  | 'space_suit';

export type PetId = 'none' | 'dog' | 'squirrel' | 'black_cat' | 'rubber_duck' | 'tabby_cat';

export type PedalSkinId =
  | 'classic'
  | 'groove'
  | 'racing'
  | 'dino_paw'
  | 'tread'
  | 'golden_harp';

export type GameMode =
  | 'splash'
  | 'menu'
  | 'ready'
  | 'running'
  | 'paused'
  | 'second_chance'
  | 'gameover';

export type EndReason = 'driver_down' | 'out_of_fuel' | 'quit';

export type CoinValue = 5 | 25 | 100 | 500;

export type ItemType = 'coin' | 'gem' | 'fuel';

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

export type LanguageOption =
  | 'English'
  | 'Español'
  | 'Français'
  | 'Deutsch'
  | 'Português';

export type MissionType =
  | 'distance_total'
  | 'races_played'
  | 'distance_single_run'
  | 'flips_total'
  | 'backflips_total'
  | 'coins_total'
  | 'air_time_total'
  | 'fuel_cans_total';

export type AchievementId =
  | 'first_trip'
  | 'the_classic'
  | 'moon_grinder'
  | 'numismatist'
  | 'bottoms_up'
  | 'on_a_roll'
  | 'flip_lord'
  | 'casual_backflipper'
  | 'all_backwards'
  | 'obsessed_backflipper'
  | 'airborn'
  | 'maxed_out'
  | 'globetrotter'
  | 'neck_check'
  | 'bridge_hopper';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudHitRects {
  brake: Rect;
  gas: Rect;
  nitro: Rect;
  pause: Rect;
}

export interface InputState {
  gas: boolean;
  brake: boolean;
  nitro: boolean;
}

export interface RewardBundle {
  coins: number;
  gems: number;
  paintTokens: number;
}

export interface SettingsData {
  music: boolean;
  sounds: boolean;
  drawDirt: boolean;
  showPedals: boolean;
  language: LanguageOption;
}

export interface CustomSelection {
  paint: Record<VehicleId, PaintId>;
  driver: DriverSkinId;
  pet: PetId;
  pedal: PedalSkinId;
  /** True once player explicitly applies a paint in Customize (distinguishes factory default vs explicit classic_red). */
  paintCustomized?: Partial<Record<VehicleId, boolean>>;
  /** True once player explicitly applies a driver skin in Customize (distinguishes factory default vs explicit newton_bill). */
  driverCustomized?: boolean;
}

export interface CustomInventory {
  ownedPaints: PaintId[];
  ownedDrivers: DriverSkinId[];
  ownedPets: PetId[];
  ownedPedals: PedalSkinId[];
  equipped: CustomSelection;
}

export interface MissionProgress {
  id: string;
  templateId: string;
  title: string;
  type: MissionType;
  target: number;
  progress: number;
  claimed: boolean;
  rewardCoins: number;
  rewardGems: number;
  rewardPaint: number;
}

export interface MissionsState {
  dayKey: string;
  refreshAt: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  missions: MissionProgress[];
  toolboxClaimed: boolean;
  toolboxReward: RewardBundle;
}

export interface GameStats {
  totalDistance: number;
  totalRaces: number;
  totalFlips: number;
  totalBackflips: number;
  totalNeckFlips: number;
  totalAirTime: number;
  totalCoins: number;
  totalGems: number;
  totalFuelCans: number;
  totalBridgesCrossed: number;
  totalNitroUsed: number;
  maxSingleRun: number;
  bestRunCoins: number;
  vehiclesMaxed: number;
  stagesUnlocked: number;
}

export interface SaveData {
  version: number;
  playerId: string;
  coins: number;
  gems: number;
  paintTokens: number;
  unlockedVehicles: VehicleId[];
  selectedVehicle: VehicleId;
  /** 1-based upgrade levels: [engine, suspension, tires, fourth] */
  vehicleUpgrades: Record<VehicleId, [number, number, number, number]>;
  unlockedStages: StageId[];
  selectedStage: StageId;
  bestDistances: Record<StageId, number>;
  boosters: Record<BoosterId, number>;
  custom: CustomInventory;
  missions: MissionsState;
  unlockedAchievements: AchievementId[];
  stats: GameStats;
  lastDailyChestAt: number;
  settings: SettingsData;
}

export interface UpgradeDef {
  key: UpgradeKey;
  slotIndex: 0 | 1 | 2 | 3;
  label: string;
  description: string;
  maxLevel: number;
  /** costs[level - 1] is the coin price to upgrade from `level` to `level + 1`. */
  costs: number[];
}

export interface VehiclePhysicsSpec {
  chassisHalfW: number;
  chassisHalfH: number;
  wheelBase: number;
  wheelRadius: number;
  frontWheelOffsetY: number;
  rearWheelOffsetY: number;
  wheelDensity: number;
  chassisDensity: number;
  chassisRestitution: number;
  headOffsetX: number;
  headOffsetY: number;
  headRadius: number;
  hasAntenna: boolean;
  antennaAnchorX: number;
  antennaAnchorY: number;
  petOffsetX: number;
  petOffsetY: number;
  baseTorque: number;
  maxMotorSpeed: number;
  airPitchTorque: number;
  baseSuspensionHz: number;
  baseSuspensionDamping: number;
  baseTireFriction: number;
  fuelBurnRate: number;
}

export interface VehicleFactoryLook {
  paint?: {
    primary: string;
    secondary: string;
    accent: string;
    stripe: string;
  };
  driverHatStyle?: 'cap' | 'helmet' | 'top_hat' | 'parka' | 'space';
}

export interface VehicleDef {
  id: VehicleId;
  name: string;
  tagline: string;
  price: number;
  fuelCap: number;
  powerRating: number;
  maxLevels: [number, number, number, number];
  upgrades: [UpgradeDef, UpgradeDef, UpgradeDef, UpgradeDef];
  physics: VehiclePhysicsSpec;
  enginePitchBase: number;
  engineTone: 'jeep' | 'super' | 'bike' | 'vintage';
  bodyAccent: string;
  factoryLook?: VehicleFactoryLook;
}

export interface StagePalette {
  skyTop: string;
  skyBottom: string;
  horizonGlow: string;
  farHill: string;
  midHill: string;
  soilTop: string;
  soilBottom: string;
  soilCrater: string;
  grassTop: string;
  grassBottom: string;
  grassOutline: string;
  grassTuft: string;
  bridgePlank: string;
  bridgeRail: string;
  bridgeCable: string;
  postWood: string;
  signWood: string;
  dustColor: string;
}

export interface BridgeConfig {
  startDist: number;
  intervalMin: number;
  intervalMax: number;
}

export interface StageDef {
  id: StageId;
  name: string;
  description: string;
  price: number;
  targetDistance: number;
  gravity: number;
  friction: number;
  hasBridges: boolean;
  /** Defined only when hasBridges is true. */
  bridgeConfig?: BridgeConfig;
  /** Compatibility fields (Infinity when hasBridges is false). */
  bridgeStartDist: number;
  bridgeIntervalMin: number;
  bridgeIntervalMax: number;
  roughness: number;
  hillAmp: number;
  weather: 'none' | 'seasons' | 'dust' | 'snow' | 'stars';
  palette: StagePalette;
}

export interface BoosterDef {
  id: BoosterId;
  name: string;
  shortName: string;
  description: string;
  gemCost: number;
  isActive: boolean;
  color: string;
}

export interface MissionTemplate {
  id: string;
  title: string;
  type: MissionType;
  target: number;
  rewardCoins: number;
  rewardGems: number;
  rewardPaint: number;
}

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  rewardGems: number;
  getProgress: (save: SaveData) => number;
}

export interface PaintItemDef {
  id: PaintId;
  name: string;
  description: string;
  paintCost: number;
  primary: string;
  secondary: string;
  accent: string;
  stripe: string;
}

export interface DriverSkinDef {
  id: DriverSkinId;
  name: string;
  description: string;
  paintCost: number;
  shirtColor: string;
  hatColor: string;
  hatStyle: 'cap' | 'helmet' | 'top_hat' | 'parka' | 'space';
  visorColor?: string;
}

export interface PetItemDef {
  id: PetId;
  name: string;
  description: string;
  paintCost: number;
  furColor: string;
  accentColor: string;
}

export interface PedalSkinDef {
  id: PedalSkinId;
  name: string;
  description: string;
  paintCost: number;
  baseColor: string;
  highlightColor: string;
  style: 'classic' | 'groove' | 'racing' | 'dino_paw' | 'tread' | 'golden_harp';
}

export interface ShopOfferDef {
  id: string;
  title: string;
  description: string;
  costCurrency: 'free' | 'coins' | 'gems';
  costAmount: number;
  reward: RewardBundle;
  cooldownMs?: number;
  badge?: string;
}

export interface BridgePlankState {
  x: number;
  y: number;
  angle: number;
  halfW: number;
  halfH: number;
}

export interface BridgeState {
  id: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  postHeight: number;
  planks: BridgePlankState[];
  /** 0..1 normalized sag/stress load for creak SFX and cable tension rendering. */
  stress: number;
}

export interface TerrainSample {
  x: number;
  y: number;
  isGap: boolean;
  slope: number;
}

export interface CollectibleState {
  id: number;
  type: ItemType;
  x: number;
  y: number;
  value: number;
  collected: boolean;
  phase: number;
}

export type ParticleKind =
  | 'dirt'
  | 'smoke'
  | 'spark'
  | 'flame'
  | 'confetti'
  | 'leaf'
  | 'petal'
  | 'snow'
  | 'dust'
  | 'splash';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vr: number;
  kind: ParticleKind;
}

export interface FloatingText {
  id: number;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  screenSpace?: boolean;
  screenX?: number;
  screenY?: number;
  angle: number;
  scale: number;
  color: string;
  strokeColor: string;
  life: number;
  maxLife: number;
}

export interface WheelRenderState {
  x: number;
  y: number;
  angle: number;
  radius: number;
  grounded: boolean;
  compression: number;
}

export interface DriverHeadState {
  x: number;
  y: number;
  angle: number;
  radius: number;
  snapped: boolean;
}

export interface VehicleRenderState {
  id: VehicleId;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  speed: number;
  frontWheel: WheelRenderState;
  rearWheel: WheelRenderState;
  head: DriverHeadState;
  antennaNodes: Vec2[];
  petBob: number;
  petAngle: number;
  paint: PaintId;
  driverSkin: DriverSkinId;
  pet: PetId;
  paintCustomized?: boolean;
  driverCustomized?: boolean;
  nitroActive: boolean;
  parachuteActive: boolean;
  rpmNorm: number;
  boostNorm: number;
}

export interface StuntSummary {
  nitroUsed: number;
  airTimeCount: number;
  flips: number;
  backflips: number;
  neckFlips: number;
  maxAirTime: number;
  totalAirTime: number;
  bonusCoins: number;
}

export interface HudState {
  fuel: number;
  maxFuel: number;
  fuelRatio: number;
  lowFuel: boolean;
  nextFuelDist: number | null;
  coins: number;
  runCoins: number;
  gems: number;
  runGems: number;
  distance: number;
  bestDistance: number;
  targetDistance: number;
  targetReached: boolean;
  rpmNorm: number;
  boostNorm: number;
  speedKmh: number;
  nitroCount: number;
  nitroActive: boolean;
  activeBoosters: BoosterId[];
  airborne: boolean;
  airborneTime: number;
  gasPressed: boolean;
  brakePressed: boolean;
}

export interface PolaroidData {
  dataUrl: string;
  reason: EndReason;
  stageId: StageId;
  stageName: string;
  vehicleId: VehicleId;
  distance: number;
  bestDistance: number;
  isNewBest: boolean;
  coinsEarned: number;
  gemsEarned: number;
  stunts: StuntSummary;
  timestamp: number;
}

export interface RenderState {
  mode: GameMode;
  time: number;
  stage: StageDef;
  stageId: StageId;
  /** Loops 0..4 (Spring -> Summer -> Autumn -> Winter) for Seasons stage. */
  seasonBlend: number;
  camera: {
    x: number;
    y: number;
    zoom: number;
    shakeX: number;
    shakeY: number;
  };
  vehicle: VehicleRenderState;
  terrainPoints: TerrainSample[];
  getGroundY?: (worldX: number) => number;
  bridges: BridgeState[];
  items: CollectibleState[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  hud: HudState;
  settings: SettingsData;
  pedalSkin: PedalSkinId;
  signStep: number;
  crashFreeze: boolean;
}

export interface GameSnapshot {
  mode: GameMode;
  stageId: StageId;
  vehicleId: VehicleId;
  distance: number;
  bestDistance: number;
  fuel: number;
  maxFuel: number;
  nextFuelDist: number | null;
  x: number;
  y: number;
  angle: number;
  speed: number;
  runCoins: number;
  totalCoins: number;
  runGems: number;
  totalGems: number;
  crashed: boolean;
  endReason: EndReason | null;
  stunts: StuntSummary;
  activeBoosters: BoosterId[];
  canSecondChance: boolean;
  bridgeCount: number;
}

export type HudEvent =
  | { type: 'coin'; value: number; combo: number }
  | { type: 'gem'; value: number }
  | { type: 'fuel' }
  | { type: 'low_fuel' }
  | { type: 'stunt'; kind: 'air_time' | 'flip' | 'backflip' | 'neck_flip'; bonus: number }
  | { type: 'landing'; intensity: number }
  | { type: 'bridge_creak'; stress: number }
  | { type: 'nitro_start' }
  | { type: 'nitro_end' }
  | { type: 'crash'; reason: EndReason }
  | { type: 'new_best'; distance: number };

export interface AudioEngineAPI {
  unlock(): void;
  setSettings(settings: Pick<SettingsData, 'music' | 'sounds'>): void;
  setMusicTrack(track: 'menu' | 'main' | 'none'): void;
  setDucked(ducked: boolean): void;
  updateEngine(params: {
    active: boolean;
    vehicleId: VehicleId;
    rpmNorm: number;
    throttle: number;
    nitroActive: boolean;
    lowFuel: boolean;
  }): void;
  stopEngine(): void;
  playCoin(combo?: number): void;
  playGem(): void;
  playFuelRefill(): void;
  playLowFuelBeep(): void;
  playLanding(intensity: number): void;
  playBridgeCreak(stress: number): void;
  playStunt(kind: 'air_time' | 'flip' | 'backflip' | 'neck_flip'): void;
  playNitroStart(): void;
  playNeckSnap(): void;
  playShutter(): void;
  playUiClick(): void;
  playUpgrade(): void;
  playToolboxOpen(): void;
  dispose(): void;
}
