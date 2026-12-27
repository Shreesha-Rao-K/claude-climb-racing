import type { World } from 'planck';
import { clamp, lerp } from '../core/rng';
import { createDefaultSave, ensureMissionsFresh } from '../core/save';
import type {
  BoosterId,
  EndReason,
  FloatingText,
  GameMode,
  GameSnapshot,
  HudEvent,
  HudHitRects,
  InputState,
  Particle,
  PolaroidData,
  RenderState,
  SaveData,
  SettingsData,
  StageDef,
  StageId,
  VehicleDef,
  VehicleId,
} from '../core/types';
import { SECOND_CHANCE_GEM_COST } from '../data/boosters';
import { STAGES_BY_ID } from '../data/stages';
import { VEHICLES_BY_ID } from '../data/vehicles';
import {
  FIXED_DT,
  POSITION_ITERS,
  VELOCITY_ITERS,
  attachContactTracking,
  clampFinite,
  createEmptyContactEvents,
  createPhysicsWorld,
} from '../physics/world';
import type { ContactEvents } from '../physics/world';
import { TerrainPhysicsManager } from '../physics/terrainBodies';
import { VehicleRig } from '../physics/vehicleRig';
import { InputManager } from './input';
import { ItemManager } from './items';
import { updateStatsAfterRun } from './progression';
import { StuntDetector } from './stunts';
import { TerrainGenerator } from './terrain';

const PASSIVE_BOOSTERS: BoosterId[] = ['turbo', 'fuelBoost', 'spikedTires', 'parachute'];
const NITRO_DURATION = 2.2;
const CRASH_FREEZE_DURATION = 0.65;
const LOW_FUEL_RATIO = 0.25;
const OUT_OF_FUEL_GRACE = 2.0;

export type PolaroidCaptureFn = (state: RenderState, info: Omit<PolaroidData, 'dataUrl'>) => string;

export interface GameControllerOptions {
  save?: SaveData;
  runSeed?: number;
  onSaveChange?: (save: SaveData) => void;
  onHudEvent?: (event: HudEvent) => void;
  onModeChange?: (mode: GameMode) => void;
  onRunEnd?: (snapshot: GameSnapshot, polaroid: PolaroidData | null) => void;
}

/**
 * Core gameplay state machine & fixed-timestep Planck.js coordinator.
 * Runs seamlessly both in the browser and headlessly in Node/Vitest.
 */
export class GameController {
  private save: SaveData;
  private mode: GameMode = 'menu';
  private runSeed = 0;

  private stage: StageDef;
  private vehicleDef: VehicleDef;
  private terrain: TerrainGenerator;
  private items: ItemManager;
  private stunts = new StuntDetector();
  private input = new InputManager();

  private world!: World;
  private contacts: ContactEvents = createEmptyContactEvents();
  private terrainPhysics!: TerrainPhysicsManager;
  private rig!: VehicleRig;

  private activeBoosters = new Set<BoosterId>();
  private passiveBoostersPending = false;
  private accumulator = 0;
  private simTime = 0;
  private fuel = 40;
  private maxFuel = 40;
  private distance = 0;
  private startBestDistance = 0;
  private newBestTriggered = false;
  private runCoins = 0;
  private runGems = 0;
  private runFuelCans = 0;
  private runBridgesCrossed = 0;
  private crossedBridgeIds = new Set<number>();

  private coinCombo = 0;
  private coinComboTimer = 0;
  private lowFuelBeepTimer = 0;
  private creakCooldown = 0;
  private exhaustTimer = 0;
  private weatherTimer = 0;
  private outOfFuelTimer = 0;

  private nitroTimer = 0;
  private usedSecondChance = false;
  private crashed = false;
  private endReason: EndReason | null = null;
  private crashFreezeTimer = 0;
  private runFinalized = false;
  private lastPolaroid: PolaroidData | null = null;
  private polaroidCapturedForRun = false;

  private cameraX = 0;
  private cameraY = 0;
  private cameraZoom = 1;
  private shakeAmp = 0;
  private shakeX = 0;
  private shakeY = 0;
  private viewportW = 1280;
  private viewportH = 720;

  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private nextTextId = 1;

  private polaroidCapture: PolaroidCaptureFn | null = null;
  private onSaveChange?: (save: SaveData) => void;
  private onHudEvent?: (event: HudEvent) => void;
  private onModeChange?: (mode: GameMode) => void;
  private onRunEnd?: (snapshot: GameSnapshot, polaroid: PolaroidData | null) => void;

  constructor(opts: GameControllerOptions = {}) {
    this.save = opts.save ?? createDefaultSave();
    this.runSeed = opts.runSeed ?? 0;
    this.onSaveChange = opts.onSaveChange;
    this.onHudEvent = opts.onHudEvent;
    this.onModeChange = opts.onModeChange;
    this.onRunEnd = opts.onRunEnd;

    this.stage = STAGES_BY_ID[this.save.selectedStage] ?? STAGES_BY_ID.countryside;
    this.vehicleDef = VEHICLES_BY_ID[this.save.selectedVehicle] ?? VEHICLES_BY_ID.hill_climber;
    this.terrain = new TerrainGenerator(this.stage.id, this.runSeed);
    this.items = new ItemManager(this.terrain, this.runSeed);

    this.input.setShowPedals(this.save.settings.showPedals);
    this.input.setCallbacks({
      onPause: () => {
        if (this.mode === 'running' || this.mode === 'paused') {
          this.togglePause();
        }
      },
      onNitroTap: () => {
        if (this.mode === 'running') {
          this.triggerNitro();
        }
      },
      onRestart: () => {
        if (this.mode === 'gameover') {
          this.restart();
        }
      },
    });

    this.rebuildWorld(false);
  }

  private setMode(next: GameMode): void {
    if (this.mode === next) return;
    this.mode = next;
    this.onModeChange?.(next);
  }

  private emitSave(): void {
    this.onSaveChange?.(this.save);
  }

  private emitHud(event: HudEvent): void {
    this.onHudEvent?.(event);
  }

  setPolaroidCapture(fn: PolaroidCaptureFn | null): void {
    this.polaroidCapture = fn;
  }

  setViewportSize(width: number, height: number): void {
    this.viewportW = Math.max(320, width);
    this.viewportH = Math.max(240, height);
  }

  setSave(save: SaveData): void {
    this.save = save;
    this.input.setShowPedals(save.settings.showPedals);
    if (this.mode === 'menu' || this.mode === 'splash') {
      this.stage = STAGES_BY_ID[save.selectedStage] ?? STAGES_BY_ID.countryside;
      this.vehicleDef = VEHICLES_BY_ID[save.selectedVehicle] ?? VEHICLES_BY_ID.hill_climber;
      this.rebuildWorld(false);
    }
  }

  getSave(): SaveData {
    return this.save;
  }

  getMode(): GameMode {
    return this.mode;
  }

  getLastPolaroid(): PolaroidData | null {
    return this.lastPolaroid;
  }

  updateSettings(partial: Partial<SettingsData>): void {
    this.save.settings = { ...this.save.settings, ...partial };
    if (typeof partial.showPedals === 'boolean') {
      this.input.setShowPedals(partial.showPedals);
    }
    this.emitSave();
  }

  attachInput(el: HTMLElement | HTMLCanvasElement): void {
    this.input.attach(el);
  }

  detachInput(): void {
    this.input.detach();
  }

  setHudHitRects(rects: HudHitRects | null): void {
    this.input.setHudHitRects(rects);
  }

  setInput(partial: Partial<InputState>): void {
    this.input.setExternal(partial);
  }

  clearExternalInput(): void {
    this.input.clearExternal();
  }

  private preparePassiveBoosters(): void {
    this.activeBoosters.clear();
    this.passiveBoostersPending = false;
    for (const id of PASSIVE_BOOSTERS) {
      if ((this.save.boosters[id] ?? 0) > 0) {
        this.activeBoosters.add(id);
        this.passiveBoostersPending = true;
      }
    }
  }

  private commitPassiveBoosters(): void {
    if (!this.passiveBoostersPending) return;
    this.passiveBoostersPending = false;
    let changed = false;
    for (const id of PASSIVE_BOOSTERS) {
      if (this.activeBoosters.has(id) && (this.save.boosters[id] ?? 0) > 0) {
        this.save.boosters[id] -= 1;
        changed = true;
      }
    }
    if (changed) this.emitSave();
  }

  private rebuildWorld(equipBoosters: boolean): void {
    this.stage = STAGES_BY_ID[this.save.selectedStage] ?? STAGES_BY_ID.countryside;
    this.vehicleDef = VEHICLES_BY_ID[this.save.selectedVehicle] ?? VEHICLES_BY_ID.hill_climber;
    this.terrain = new TerrainGenerator(this.stage.id, this.runSeed);
    this.items = new ItemManager(this.terrain, this.runSeed);

    if (equipBoosters) {
      this.preparePassiveBoosters();
    } else {
      this.activeBoosters.clear();
      this.passiveBoostersPending = false;
    }

    this.contacts = createEmptyContactEvents();
    this.world = createPhysicsWorld(this.stage.gravity);
    attachContactTracking(this.world, this.contacts);

    this.terrainPhysics = new TerrainPhysicsManager(this.world, this.terrain);
    this.terrainPhysics.updateStream(0);

    const p = this.vehicleDef.physics;
    const spawnX = 0;
    const groundRear = this.terrain.getHeight(spawnX - p.wheelBase * 0.5);
    const groundFront = this.terrain.getHeight(spawnX + p.wheelBase * 0.5);
    const upgrades = this.save.vehicleUpgrades[this.vehicleDef.id] ?? [1, 1, 1, 1];
    const paint = this.save.custom.equipped.paint[this.vehicleDef.id] ?? 'classic_red';
    const paintCustomized = Boolean(this.save.custom.equipped.paintCustomized?.[this.vehicleDef.id]);
    const driverCustomized = Boolean(this.save.custom.equipped.driverCustomized);

    this.rig = new VehicleRig(
      this.world,
      this.vehicleDef,
      upgrades,
      this.stage.friction,
      this.activeBoosters,
      {
        paint,
        paintCustomized,
        driverSkin: this.save.custom.equipped.driver,
        driverCustomized,
        pet: this.save.custom.equipped.pet,
      },
      spawnX,
      groundRear,
      groundFront
    );

    // Pre-settle gently (no input) so tires rest solidly in equilibrium on frame 0.
    for (let i = 0; i < 12; i++) {
      this.terrainPhysics.applyBridgeCables(0);
      this.world.step(FIXED_DT, VELOCITY_ITERS, POSITION_ITERS);
    }
    this.contacts.maxWheelImpact = 0;
    this.contacts.maxHeadImpact = 0;
    this.contacts.headTouchedGround = false;

    const cPos = this.rig.getChassisCanvasPos();
    this.stunts.reset(this.rig.getChassisCanvasAngle());
    this.maxFuel = this.vehicleDef.fuelCap;
    this.fuel = this.maxFuel;
    this.distance = 0;
    this.startBestDistance = this.save.bestDistances[this.stage.id] ?? 0;
    this.newBestTriggered = false;
    this.runCoins = 0;
    this.runGems = 0;
    this.runFuelCans = 0;
    this.runBridgesCrossed = 0;
    this.crossedBridgeIds.clear();

    this.accumulator = 0;
    this.coinCombo = 0;
    this.coinComboTimer = 0;
    this.lowFuelBeepTimer = 0;
    this.creakCooldown = 0;
    this.exhaustTimer = 0;
    this.weatherTimer = 0;
    this.outOfFuelTimer = 0;
    this.nitroTimer = 0;
    this.usedSecondChance = false;
    this.crashed = false;
    this.endReason = null;
    this.crashFreezeTimer = 0;
    this.runFinalized = false;
    this.lastPolaroid = null;
    this.polaroidCapturedForRun = false;
    this.particles = [];
    this.floatingTexts = [];
    this.shakeAmp = 0;
    this.shakeX = 0;
    this.shakeY = 0;

    this.cameraX = cPos.x + 5.2;
    this.cameraY = cPos.y - 1.05;
    this.cameraZoom = 1.0;
  }

  startRun(opts?: { stageId?: StageId; vehicleId?: VehicleId; seed?: number }): void {
    // Persist progress from any abandoned active run so wallet coins & stats stay aligned.
    if (
      (this.mode === 'running' || this.mode === 'paused' || this.mode === 'second_chance') &&
      !this.runFinalized &&
      this.distance >= 1
    ) {
      this.endReason = this.endReason ?? 'quit';
      this.finalizeRunStats();
    }
    if (opts?.stageId && STAGES_BY_ID[opts.stageId]) {
      this.save.selectedStage = opts.stageId;
    }
    if (opts?.vehicleId && VEHICLES_BY_ID[opts.vehicleId]) {
      this.save.selectedVehicle = opts.vehicleId;
    }
    if (typeof opts?.seed === 'number') {
      this.runSeed = opts.seed;
    }
    this.input.clear();
    this.rebuildWorld(true);
    this.setMode('running');
  }

  restart(): void {
    this.startRun({ stageId: this.stage.id, vehicleId: this.vehicleDef.id });
  }

  pause(): void {
    if (this.mode === 'running') {
      this.input.clear();
      this.setMode('paused');
    }
  }

  resume(): void {
    if (this.mode === 'paused') {
      this.setMode('running');
    }
  }

  togglePause(): void {
    if (this.mode === 'running') this.pause();
    else if (this.mode === 'paused') this.resume();
  }

  returnToMenu(): void {
    if (this.mode === 'running' || this.mode === 'paused' || this.mode === 'second_chance') {
      if (!this.runFinalized && this.distance >= 1) {
        this.endReason = this.endReason ?? 'quit';
        this.finalizeRunStats();
      }
    }
    this.input.clear();
    this.rebuildWorld(false);
    this.setMode('menu');
  }

  setSplashDone(): void {
    if (this.mode === 'splash') {
      this.setMode('menu');
    }
  }

  triggerNitro(): boolean {
    if (this.mode !== 'running' || this.crashed) return false;
    if (this.nitroTimer > 0.15) return false;
    if ((this.save.boosters.nitro ?? 0) <= 0) return false;

    this.save.boosters.nitro -= 1;
    this.nitroTimer = NITRO_DURATION;
    this.activeBoosters.add('nitro');
    this.stunts.recordNitroUsed();
    this.shakeAmp = Math.max(this.shakeAmp, 0.22);
    this.emitSave();
    this.emitHud({ type: 'nitro_start' });
    this.spawnFloatingText('NITRO!', 'BOOST', undefined, undefined, '#6fd3ff', '#0f2c4a', 1.15);
    return true;
  }

  canUseSecondChance(): boolean {
    return (
      !this.usedSecondChance &&
      this.crashed &&
      this.endReason !== 'quit' &&
      this.save.gems >= SECOND_CHANCE_GEM_COST
    );
  }

  useSecondChance(): boolean {
    if (this.mode !== 'second_chance' || !this.canUseSecondChance()) return false;
    this.save.gems -= SECOND_CHANCE_GEM_COST;
    this.usedSecondChance = true;
    this.crashed = false;
    this.endReason = null;
    this.crashFreezeTimer = 0;
    this.outOfFuelTimer = 0;
    this.polaroidCapturedForRun = false;

    const cPos = this.rig.getChassisCanvasPos();
    let safeX = Math.max(0, cPos.x);
    const bridge = this.terrain.getBridgeAt(safeX, 1.5);
    if (bridge) {
      safeX = Math.abs(safeX - bridge.startX) < Math.abs(safeX - bridge.endX)
        ? bridge.startX - 2.0
        : bridge.endX + 2.0;
    }
    this.terrainPhysics.updateStream(safeX);
    const safeGroundY = this.terrain.getHeight(safeX);
    this.rig.reviveAt(safeX, safeGroundY);
    this.contacts.frontWheelContacts = 0;
    this.contacts.rearWheelContacts = 0;
    this.contacts.headTouchedGround = false;
    this.contacts.maxHeadImpact = 0;
    this.contacts.maxWheelImpact = 0;

    this.fuel = Math.max(this.fuel, this.maxFuel * 0.65);
    this.stunts.resetAirState(0);
    this.emitSave();
    this.spawnFloatingText('SECOND CHANCE!', 'KEEP CLIMBING', undefined, undefined, '#8aff5a', '#1d3610', 1.05);
    this.setMode('running');
    return true;
  }

  skipSecondChance(): void {
    if (this.mode === 'second_chance') {
      this.enterGameOver();
    }
  }

  private triggerCrash(reason: EndReason): void {
    if (this.crashed) return;
    this.crashed = true;
    this.endReason = reason;
    this.crashFreezeTimer = CRASH_FREEZE_DURATION;
    this.nitroTimer = 0;
    this.activeBoosters.delete('nitro');
    this.rig.setNitroActive(false);

    if (reason === 'driver_down') {
      this.rig.snapHead();
      const nf = this.stunts.allowImmediateNeckFlip(this.rig.getChassisCanvasAngle());
      if (nf) {
        this.save.coins += nf.bonus;
        this.emitSave();
        this.emitHud({ type: 'stunt', kind: nf.kind, bonus: nf.bonus });
        this.spawnStuntFloatingText(nf.title, nf.subtext, '#ffe366');
      }
      this.shakeAmp = Math.max(this.shakeAmp, 0.42);
    }

    this.emitHud({ type: 'crash', reason });
    this.spawnCrashText(reason === 'driver_down' ? 'DRIVER DOWN' : 'OUT OF FUEL');
  }

  private capturePolaroidNow(): void {
    if (this.polaroidCapturedForRun) return;
    this.polaroidCapturedForRun = true;
    const reason = this.endReason ?? 'driver_down';
    const distInt = Math.max(0, Math.floor(this.distance));
    const info: Omit<PolaroidData, 'dataUrl'> = {
      reason,
      stageId: this.stage.id,
      stageName: this.stage.name,
      vehicleId: this.vehicleDef.id,
      distance: distInt,
      bestDistance: Math.max(this.startBestDistance, distInt),
      isNewBest: distInt > this.startBestDistance && distInt > 0,
      coinsEarned: this.runCoins + this.stunts.summary.bonusCoins,
      gemsEarned: this.runGems,
      stunts: { ...this.stunts.summary },
      timestamp: Date.now(),
    };

    const dataUrl = this.polaroidCapture ? this.polaroidCapture(this.getRenderState(), info) : '';
    this.lastPolaroid = { ...info, dataUrl };
  }

  private finalizeRunStats(): void {
    if (this.runFinalized) return;
    this.runFinalized = true;
    ensureMissionsFresh(this.save);
    updateStatsAfterRun(this.save, {
      stageId: this.stage.id,
      vehicleId: this.vehicleDef.id,
      distance: Math.floor(this.distance),
      coinsCollected: this.runCoins,
      gemsCollected: this.runGems,
      fuelCansCollected: this.runFuelCans,
      bridgesCrossed: this.runBridgesCrossed,
      stunts: this.stunts.summary,
    });
    this.emitSave();
  }

  private enterGameOver(): void {
    this.capturePolaroidNow();
    this.finalizeRunStats();
    this.setMode('gameover');
    this.onRunEnd?.(this.getSnapshot(), this.lastPolaroid);
  }

  step(dtSeconds: number): void {
    const safeDt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 0, 0, 0.05);
    this.simTime += safeDt;

    if (this.mode === 'paused' || this.mode === 'gameover' || this.mode === 'second_chance') {
      this.updateParticles(safeDt * 0.35);
      this.updateFloatingTexts(safeDt * 0.45);
      return;
    }

    if (this.mode === 'menu' || this.mode === 'splash') {
      // Gentle alive idle antenna/particles in background preview.
      this.rig.updateAntenna(safeDt, 0.6);
      this.updateWeather(safeDt);
      this.updateParticles(safeDt);
      return;
    }

    this.accumulator += safeDt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      this.stepFixed(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps += 1;
    }
  }

  stepFixed(dt: number = FIXED_DT): void {
    const inp = this.input.getState();

    // Update active nitro timer
    let nitroActive = false;
    if (this.nitroTimer > 0 && !this.crashed) {
      this.nitroTimer = Math.max(0, this.nitroTimer - dt);
      nitroActive = this.nitroTimer > 0;
      if (!nitroActive) {
        this.activeBoosters.delete('nitro');
        this.emitHud({ type: 'nitro_end' });
      }
    }

    const cPosBefore = this.rig.getChassisCanvasPos();
    this.terrainPhysics.updateStream(cPosBefore.x);
    this.items.ensureGeneratedTo(cPosBefore.x + 150);
    this.items.pruneBehind(cPosBefore.x - 50);

    // Clear per-step impulse peaks before stepping world.
    this.contacts.maxWheelImpact = 0;
    this.contacts.maxHeadImpact = 0;
    const prevAirborne = this.stunts.isAirborne();

    this.terrainPhysics.applyBridgeCables(cPosBefore.x);
    this.rig.applyControls(
      inp,
      dt,
      this.stage.gravity,
      prevAirborne,
      this.fuel <= 0,
      nitroActive
    );

    const speed = Math.hypot(
      this.rig.chassis.getLinearVelocity().x,
      this.rig.chassis.getLinearVelocity().y
    );
    if (speed > 26) {
      const subDt = dt * 0.5;
      this.world.step(subDt, VELOCITY_ITERS, POSITION_ITERS);
      this.terrainPhysics.applyBridgeCables(cPosBefore.x);
      this.world.step(subDt, VELOCITY_ITERS, POSITION_ITERS);
    } else {
      this.world.step(dt, VELOCITY_ITERS, POSITION_ITERS);
    }

    const cPos = this.rig.getChassisCanvasPos();
    const cAngle = this.rig.getChassisCanvasAngle();
    const pVel = this.rig.chassis.getLinearVelocity();

    // Antenna Verlet update in Canvas +Y DOWN coords.
    this.rig.updateAntenna(dt, -pVel.x * 1.1);

    // Ground contact evaluation.
    const frontGrounded = this.contacts.frontWheelContacts > 0;
    const rearGrounded = this.contacts.rearWheelContacts > 0;
    const bothAirborne = !frontGrounded && !rearGrounded;

    // Track distance & new best flag.
    if (cPos.x > this.distance && !this.crashed) {
      this.distance = cPos.x;
      if (this.passiveBoostersPending && this.distance >= 2) {
        this.commitPassiveBoosters();
      }
      if (
        this.startBestDistance > 0 &&
        !this.newBestTriggered &&
        this.distance > this.startBestDistance
      ) {
        this.newBestTriggered = true;
        this.emitHud({ type: 'new_best', distance: Math.floor(this.distance) });
        this.spawnFloatingText('NEW BEST!', undefined, undefined, undefined, '#ffe347', '#302200', 1.15);
      }
    }

    // Track bridges crossed.
    const visibleBridges = this.terrain.getBridgesInRange(cPos.x - 25, cPos.x + 25);
    for (const b of visibleBridges) {
      if (!this.crossedBridgeIds.has(b.id) && cPos.x > b.endX + 1.2) {
        this.crossedBridgeIds.add(b.id);
        this.runBridgesCrossed += 1;
      }
    }

    // Landing impact SFX + shake + dirt burst.
    if (this.contacts.maxWheelImpact > 7.5) {
      const intensity = clamp((this.contacts.maxWheelImpact - 7.5) / 30, 0.15, 1.0);
      this.shakeAmp = Math.max(this.shakeAmp, intensity * 0.25);
      this.emitHud({ type: 'landing', intensity });
      if (this.save.settings.drawDirt) {
        this.spawnWheelDirt(Math.round(4 + intensity * 6), intensity);
      }
    }

    // Bridge creak SFX when loaded.
    this.creakCooldown = Math.max(0, this.creakCooldown - dt);
    if (this.contacts.bridgeContacts.size > 0 && this.creakCooldown <= 0) {
      const stress = this.terrainPhysics.getMaxBridgeStress(this.contacts.bridgeContacts);
      if (stress > 0.18 && Math.abs(pVel.x) > 1.5) {
        this.emitHud({ type: 'bridge_creak', stress });
        this.creakCooldown = 0.45;
      }
    }
    this.contacts.bridgeContacts.clear();

    // Evaluate crash-level head contact once so Neck Flip never fires on upright grazes.
    const headPosNow = this.rig.getHeadCanvasPos();
    const surfYAtHead = this.terrain.getSurfaceY(headPosNow.x);
    const headCrashImpact =
      !this.crashed &&
      this.contacts.headTouchedGround &&
      (Math.abs(cAngle) > 1.25 ||
        this.contacts.maxHeadImpact > 1.6 ||
        headPosNow.y >= surfYAtHead - 0.55);

    // Update stunt detection.
    if (!this.crashed) {
      const stuntEvents = this.stunts.update(
        dt,
        bothAirborne,
        cAngle,
        headCrashImpact
      );
      for (const se of stuntEvents) {
        this.save.coins += se.bonus;
        this.emitSave();
        this.emitHud({ type: 'stunt', kind: se.kind, bonus: se.bonus });
        const col =
          se.kind === 'air_time'
            ? '#ffffff'
            : se.kind === 'neck_flip'
              ? '#ffd966'
              : '#9cff63';
        this.spawnStuntFloatingText(se.title, se.subtext, col);
      }
    }

    // Fuel consumption & low fuel warning (subtle burn ramp past 400m keeps late stretches tense).
    if (!this.crashed) {
      const throttleLoad = inp.gas || inp.brake ? 0.92 : 0.36;
      const distRamp = 1 + clamp((this.distance - 400) / 1400, 0, 0.45);
      const burn =
        throttleLoad *
        this.vehicleDef.physics.fuelBurnRate *
        this.rig.stats.fuelBurnMultiplier *
        distRamp *
        dt;
      this.fuel = Math.max(0, this.fuel - burn);

      const fuelRatio = this.fuel / this.maxFuel;
      if (fuelRatio > 0 && fuelRatio <= LOW_FUEL_RATIO) {
        this.lowFuelBeepTimer -= dt;
        if (this.lowFuelBeepTimer <= 0) {
          this.lowFuelBeepTimer = 1.15;
          this.emitHud({ type: 'low_fuel' });
        }
      } else {
        this.lowFuelBeepTimer = 0.25;
      }

      if (this.fuel <= 0) {
        if (Math.abs(pVel.x) < 1.15) {
          this.outOfFuelTimer += dt;
        } else {
          this.outOfFuelTimer += dt * 0.35;
        }
        if (this.outOfFuelTimer >= OUT_OF_FUEL_GRACE) {
          this.triggerCrash('out_of_fuel');
        }
      } else {
        this.outOfFuelTimer = 0;
      }
    }

    // Collectible pickup check across chassis + wheels + head.
    this.coinComboTimer = Math.max(0, this.coinComboTimer - dt);
    if (this.coinComboTimer <= 0) this.coinCombo = 0;

    if (!this.crashed) {
      const vState = this.rig.getRenderState(frontGrounded, rearGrounded);
      const collected = this.items.collect([
        { pos: { x: vState.x, y: vState.y }, radius: 1.45 },
        { pos: { x: vState.frontWheel.x, y: vState.frontWheel.y }, radius: vState.frontWheel.radius + 0.32 },
        { pos: { x: vState.rearWheel.x, y: vState.rearWheel.y }, radius: vState.rearWheel.radius + 0.32 },
        { pos: { x: vState.head.x, y: vState.head.y }, radius: vState.head.radius + 0.28 },
      ]);
      for (const item of collected) {
        if (item.type === 'coin') {
          this.runCoins += item.value;
          this.save.coins += item.value;
          this.coinCombo = Math.min(12, this.coinCombo + 1);
          this.coinComboTimer = 0.85;
          this.emitHud({ type: 'coin', value: item.value, combo: this.coinCombo });
          this.spawnSparkBurst(item.x, item.y, '#ffe14d', 6);
          if (item.value >= 25) {
            this.spawnFloatingText(
              `+${item.value}`,
              undefined,
              item.x,
              item.y - 0.8,
              '#ffe859',
              '#2b1e00',
              0.72
            );
          }
        } else if (item.type === 'gem') {
          this.runGems += 1;
          this.save.gems += 1;
          this.emitHud({ type: 'gem', value: 1 });
          this.spawnSparkBurst(item.x, item.y, '#4ce2ff', 10);
          this.spawnFloatingText('+1 GEM', undefined, item.x, item.y - 0.9, '#73ecff', '#0b2d40', 0.78);
        } else if (item.type === 'fuel') {
          this.runFuelCans += 1;
          this.fuel = this.maxFuel;
          this.outOfFuelTimer = 0;
          this.emitHud({ type: 'fuel' });
          this.spawnSparkBurst(item.x, item.y, '#ff5342', 10);
          this.spawnFloatingText('FUEL!', undefined, item.x, item.y - 1.0, '#ff8e80', '#380906', 0.9);
        }
      }
      if (collected.length > 0) this.emitSave();
    }

    // Check DRIVER DOWN head collision (uses exact same crash gate as Neck Flip).
    if (headCrashImpact) {
      this.triggerCrash('driver_down');
    }
    this.contacts.headTouchedGround = false;

    // Abyss safety catch (in case player dives straight off a huge canyon).
    if (!this.crashed && cPos.y > this.terrain.getSurfaceY(cPos.x) + 28) {
      this.triggerCrash('driver_down');
    }

    // Particle FX (dirt spray, exhaust smoke, Nitro blue flame, weather).
    this.exhaustTimer -= dt;
    if (this.exhaustTimer <= 0 && !this.crashed) {
      const rate = inp.gas ? 0.055 : 0.14;
      this.exhaustTimer = rate;
      if (nitroActive) {
        this.spawnNitroFlame();
      } else if (inp.gas) {
        this.spawnExhaustPuff();
      }
      if (this.save.settings.drawDirt && inp.gas && (rearGrounded || frontGrounded) && Math.abs(pVel.x) > 1.4) {
        this.spawnWheelDirt(2, 0.45);
      }
    }
    this.updateWeather(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Smooth camera follow + speed zoom-out + screen shake.
    const speedZoom = clamp(1.02 - (speed / 36) * 0.2, 0.78, 1.02);
    const groundAtCar = this.terrain.getSurfaceY(cPos.x);
    const alt = Math.max(0, groundAtCar - cPos.y);
    const altZoom = clamp(1.0 - Math.max(0, alt - 4.0) * 0.025, 0.72, 1.0);
    const targetZoom = Math.min(speedZoom, altZoom);
    this.cameraZoom = lerp(this.cameraZoom, targetZoom, clamp(dt * 2.5, 0, 1));

    const lookAheadX = clamp(4.8 + pVel.x * 0.28, 3.0, 10.5);
    const targetCamX = cPos.x + lookAheadX;
    const targetCamY = cPos.y - 1.15 - Math.min(1.6, alt * 0.18);
    this.cameraX = lerp(this.cameraX, targetCamX, clamp(dt * 7.2, 0, 1));
    this.cameraY = lerp(this.cameraY, targetCamY, clamp(dt * 5.6, 0, 1));

    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.4);
    this.shakeX = this.shakeAmp > 0.005 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    this.shakeY = this.shakeAmp > 0.005 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;

    // Crash freeze -> Polaroid capture -> Second Chance / Game Over.
    if (this.crashed && this.mode === 'running') {
      this.crashFreezeTimer -= dt;
      if (this.crashFreezeTimer <= CRASH_FREEZE_DURATION * 0.55 && !this.polaroidCapturedForRun) {
        this.capturePolaroidNow();
      }
      if (this.crashFreezeTimer <= 0) {
        this.capturePolaroidNow();
        if (this.canUseSecondChance()) {
          this.setMode('second_chance');
        } else {
          this.enterGameOver();
        }
      }
    }
  }

  private spawnWheelDirt(count: number, intensity: number): void {
    const rw = this.rig.rearWheel.getPosition();
    const angle = this.rig.getChassisCanvasAngle();
    const baseY = -rw.y + this.vehicleDef.physics.wheelRadius * 0.85;
    for (let i = 0; i < count; i++) {
      const vx = -2.2 - Math.random() * 5.2 * (0.6 + intensity);
      const vy = -1.6 - Math.random() * 3.8 * (0.6 + intensity);
      this.particles.push({
        x: rw.x - 0.3 + Math.cos(angle) * (Math.random() - 0.5) * 0.3,
        y: baseY,
        vx,
        vy,
        size: 0.09 + Math.random() * 0.14,
        color: this.stage.palette.dustColor,
        alpha: 0.92,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 10,
        kind: 'dirt',
      });
    }
    this.trimParticles();
  }

  private spawnExhaustPuff(): void {
    const pos = this.rig.getChassisCanvasPos();
    const ang = this.rig.getChassisCanvasAngle();
    const ox = pos.x - Math.cos(ang) * (this.vehicleDef.physics.chassisHalfW + 0.12);
    const oy = pos.y - Math.sin(ang) * (this.vehicleDef.physics.chassisHalfW + 0.12) + 0.15;
    this.particles.push({
      x: ox,
      y: oy,
      vx: -2.0 + (Math.random() - 0.5) * 1.2,
      vy: -0.9 - Math.random() * 0.8,
      size: 0.18 + Math.random() * 0.16,
      color: 'rgba(235, 240, 245, 0.8)',
      alpha: 0.55,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.25,
      rotation: 0,
      vr: 0,
      kind: 'smoke',
    });
    this.trimParticles();
  }

  private spawnNitroFlame(): void {
    const pos = this.rig.getChassisCanvasPos();
    const ang = this.rig.getChassisCanvasAngle();
    const tailX = pos.x - Math.cos(ang) * (this.vehicleDef.physics.chassisHalfW + 0.25);
    const tailY = pos.y - Math.sin(ang) * (this.vehicleDef.physics.chassisHalfW + 0.25) + 0.06;
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: tailX,
        y: tailY + (Math.random() - 0.5) * 0.18,
        vx: -Math.cos(ang) * (8 + Math.random() * 6),
        vy: -Math.sin(ang) * (8 + Math.random() * 6) + (Math.random() - 0.5) * 1.6,
        size: 0.22 + Math.random() * 0.22,
        color: i === 0 ? '#a8f4ff' : '#2ea0ff',
        alpha: 0.95,
        life: 0,
        maxLife: 0.18 + Math.random() * 0.1,
        rotation: 0,
        vr: 0,
        kind: 'flame',
      });
    }
    this.trimParticles();
  }

  private spawnSparkBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.0 + Math.random() * 3.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.8,
        size: 0.12 + Math.random() * 0.1,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.2,
        rotation: a,
        vr: (Math.random() - 0.5) * 8,
        kind: 'spark',
      });
    }
    this.trimParticles();
  }

  private updateWeather(dt: number): void {
    const w = this.stage.weather;
    if (w === 'none' || w === 'stars') return;
    this.weatherTimer -= dt;
    if (this.weatherTimer > 0) return;
    this.weatherTimer = w === 'snow' ? 0.08 : 0.16;

    let kind: Particle['kind'] = 'dust';
    let color = 'rgba(245, 224, 170, 0.55)';
    if (w === 'snow') {
      kind = 'snow';
      color = 'rgba(255, 255, 255, 0.85)';
    } else if (w === 'seasons') {
      const sb = this.terrain.getSeasonBlend(this.cameraX);
      if (sb < 1) {
        kind = 'petal';
        color = '#ffadc8';
      } else if (sb < 2) {
        return;
      } else if (sb < 3) {
        kind = 'leaf';
        color = Math.random() > 0.5 ? '#eb8b2a' : '#d65120';
      } else {
        kind = 'snow';
        color = 'rgba(255, 255, 255, 0.88)';
      }
    }

    this.particles.push({
      x: this.cameraX + (Math.random() - 0.3) * 34,
      y: this.cameraY - 12 - Math.random() * 3,
      vx: kind === 'dust' ? -3.5 - Math.random() * 2 : -1.2 + Math.random() * 0.8,
      vy: kind === 'dust' ? 0.5 + Math.random() : 2.2 + Math.random() * 1.4,
      size: kind === 'leaf' ? 0.18 : 0.11 + Math.random() * 0.07,
      color,
      alpha: 0.78,
      life: 0,
      maxLife: 4.0,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 3,
      kind,
    });
    this.trimParticles();
  }

  private trimParticles(): void {
    if (this.particles.length > 220) {
      this.particles.splice(0, this.particles.length - 220);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'dirt') {
        p.vy += this.stage.gravity * dt;
      } else if (p.kind === 'smoke') {
        p.size += dt * 0.35;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vr * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  private spawnStuntFloatingText(title: string, subtext: string, color: string): void {
    // Positioned in right-mid sky tilted slightly just like 07_play_bridge_flex.jpg & exact_flip_air.jpg
    this.floatingTexts.push({
      id: this.nextTextId++,
      text: title,
      subtext,
      x: 0,
      y: 0,
      vx: 0,
      vy: -26,
      screenSpace: true,
      screenX: 0.62,
      screenY: 0.42,
      angle: -0.22,
      scale: 1.0,
      color,
      strokeColor: '#1a2026',
      life: 0,
      maxLife: 1.15,
    });
  }

  private spawnCrashText(title: string): void {
    this.floatingTexts.push({
      id: this.nextTextId++,
      text: title,
      x: 0,
      y: 0,
      vx: 0,
      vy: -14,
      screenSpace: true,
      screenX: 0.5,
      screenY: 0.36,
      angle: -0.04,
      scale: 1.35,
      color: '#ff4b3a',
      strokeColor: '#230906',
      life: 0,
      maxLife: 1.4,
    });
  }

  private spawnFloatingText(
    text: string,
    subtext: string | undefined,
    worldX: number | undefined,
    worldY: number | undefined,
    color: string,
    strokeColor: string,
    scale = 1
  ): void {
    const screenSpace = worldX === undefined || worldY === undefined;
    this.floatingTexts.push({
      id: this.nextTextId++,
      text,
      subtext,
      x: worldX ?? 0,
      y: worldY ?? 0,
      vx: 0,
      vy: screenSpace ? -22 : -1.8,
      screenSpace,
      screenX: 0.5,
      screenY: 0.34,
      angle: screenSpace ? -0.06 : 0,
      scale,
      color,
      strokeColor,
      life: 0,
      maxLife: 1.0,
    });
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i];
      t.life += dt;
      if (t.life >= t.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      if (t.screenSpace) {
        t.screenY = (t.screenY ?? 0.4) + (t.vy * dt) / Math.max(300, this.viewportH);
      } else {
        t.x += t.vx * dt;
        t.y += t.vy * dt;
      }
    }
  }

  getRenderState(): RenderState {
    const frontGrounded = this.contacts.frontWheelContacts > 0;
    const rearGrounded = this.contacts.rearWheelContacts > 0;
    const vehicle = this.rig.getRenderState(frontGrounded, rearGrounded);
    const inp = this.input.getState();

    const halfSpan = Math.max(32, (this.viewportW / 28) * 0.72 / Math.max(0.65, this.cameraZoom));
    const minX = this.cameraX - halfSpan - 10;
    const maxX = this.cameraX + halfSpan + 14;
    const terrainPoints = this.terrain.sampleRange(minX, maxX, 0.85);
    const bridges = this.terrainPhysics.getBridgeStates();
    const visibleItems = this.items.getVisibleItems(minX, maxX);
    const nextFuelDist = this.items.getDistanceToNextFuel(vehicle.x);
    const fuelRatio = clamp(this.fuel / Math.max(1, this.maxFuel), 0, 1);

    return {
      mode: this.mode,
      time: this.simTime,
      stage: this.stage,
      stageId: this.stage.id,
      seasonBlend: this.terrain.getSeasonBlend(vehicle.x),
      camera: {
        x: clampFinite(this.cameraX, vehicle.x),
        y: clampFinite(this.cameraY, vehicle.y),
        zoom: clampFinite(this.cameraZoom, 1),
        shakeX: clampFinite(this.shakeX, 0),
        shakeY: clampFinite(this.shakeY, 0),
      },
      vehicle,
      terrainPoints,
      getGroundY: (wx: number) => this.terrain.getHeight(wx),
      bridges,
      items: visibleItems,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      hud: {
        fuel: clampFinite(this.fuel, 0),
        maxFuel: this.maxFuel,
        fuelRatio,
        lowFuel: fuelRatio <= LOW_FUEL_RATIO,
        nextFuelDist,
        coins: this.save.coins,
        runCoins: this.runCoins + this.stunts.summary.bonusCoins,
        gems: this.save.gems,
        runGems: this.runGems,
        distance: Math.floor(this.distance),
        // Keep pre-run best fixed during play so the world BEST flag doesn't chase the car.
        bestDistance: Math.floor(this.startBestDistance),
        targetDistance: this.stage.targetDistance,
        targetReached: this.distance >= this.stage.targetDistance,
        rpmNorm: vehicle.rpmNorm,
        boostNorm: vehicle.boostNorm,
        speedKmh: Math.round(vehicle.speed * 3.6),
        nitroCount: this.save.boosters.nitro ?? 0,
        nitroActive: this.nitroTimer > 0,
        activeBoosters: [...this.activeBoosters],
        airborne: this.stunts.isAirborne(),
        airborneTime: this.stunts.getAirTime(),
        gasPressed: inp.gas,
        brakePressed: inp.brake,
      },
      settings: this.save.settings,
      pedalSkin: this.save.custom.equipped.pedal,
      signStep: 100,
      crashFreeze: this.crashed && this.crashFreezeTimer > 0,
    };
  }

  getSnapshot(): GameSnapshot {
    const v = this.rig.getChassisCanvasPos();
    const angle = this.rig.getChassisCanvasAngle();
    const pVel = this.rig.chassis.getLinearVelocity();
    return {
      mode: this.mode,
      stageId: this.stage.id,
      vehicleId: this.vehicleDef.id,
      distance: Math.floor(this.distance),
      bestDistance: Math.max(Math.floor(this.startBestDistance), Math.floor(this.distance)),
      fuel: clampFinite(this.fuel, 0),
      maxFuel: this.maxFuel,
      nextFuelDist: this.items.getDistanceToNextFuel(v.x),
      x: v.x,
      y: v.y,
      angle,
      speed: clampFinite(Math.hypot(pVel.x, pVel.y), 0),
      runCoins: this.runCoins + this.stunts.summary.bonusCoins,
      totalCoins: this.save.coins,
      runGems: this.runGems,
      totalGems: this.save.gems,
      crashed: this.crashed,
      endReason: this.endReason,
      stunts: { ...this.stunts.summary },
      activeBoosters: [...this.activeBoosters],
      canSecondChance: this.canUseSecondChance(),
      bridgeCount: this.terrainPhysics.getLoadedBridgeCount(),
    };
  }
}
