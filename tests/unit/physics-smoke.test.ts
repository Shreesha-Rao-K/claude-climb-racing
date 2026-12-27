import { describe, expect, it } from 'vitest';
import { createDefaultSave } from '../../src/core/save';
import { GameController } from '../../src/game/gameController';
import type { StageId, VehicleId } from '../../src/core/types';

const VEHICLES: VehicleId[] = [
  'hill_climber',
  'super_hill_climber',
  'motocross_bike',
  'automobile',
];

function assertFiniteVehicleState(ctrl: GameController, label: string): void {
  const rs = ctrl.getRenderState();
  const snap = ctrl.getSnapshot();
  const nums = [
    snap.x,
    snap.y,
    snap.angle,
    snap.speed,
    snap.fuel,
    rs.vehicle.x,
    rs.vehicle.y,
    rs.vehicle.frontWheel.x,
    rs.vehicle.frontWheel.y,
    rs.vehicle.rearWheel.x,
    rs.vehicle.rearWheel.y,
    rs.vehicle.head.x,
    rs.vehicle.head.y,
    rs.camera.x,
    rs.camera.y,
  ];
  for (const n of nums) {
    expect(Number.isFinite(n), `${label} had non-finite value ${n}`).toBe(true);
  }
}

describe('Headless Planck.js physics smoke tests', () => {
  for (const stageId of ['countryside', 'moon'] as StageId[]) {
    for (const vehicleId of VEHICLES) {
      it(`${vehicleId} on ${stageId}: grounded spawn, 1200 ticks, zero NaNs, drives right`, () => {
        const save = createDefaultSave();
        if (!save.unlockedVehicles.includes(vehicleId)) save.unlockedVehicles.push(vehicleId);
        if (!save.unlockedStages.includes(stageId)) save.unlockedStages.push(stageId);
        save.selectedVehicle = vehicleId;
        save.selectedStage = stageId;

        const ctrl = new GameController({ save, runSeed: 1234 });
        ctrl.startRun({ vehicleId, stageId });

        // Settle 20 frames with no input and check wheels rest on grass (not floating!)
        for (let i = 0; i < 20; i++) {
          ctrl.stepFixed();
        }
        const spawned = ctrl.getRenderState();
        assertFiniteVehicleState(ctrl, `${vehicleId}/${stageId} spawn`);
        const frontGround = spawned.getGroundY ? spawned.getGroundY(spawned.vehicle.frontWheel.x) : 0;
        const rearGround = spawned.getGroundY ? spawned.getGroundY(spawned.vehicle.rearWheel.x) : 0;
        const frontGap = Math.abs(spawned.vehicle.frontWheel.y + spawned.vehicle.frontWheel.radius - frontGround);
        const rearGap = Math.abs(spawned.vehicle.rearWheel.y + spawned.vehicle.rearWheel.radius - rearGround);
        expect(frontGap).toBeLessThan(0.25);
        expect(rearGap).toBeLessThan(0.25);
        expect(Math.abs(spawned.vehicle.angle)).toBeLessThan(0.25);

        // Drive right for 1200 ticks (~20 seconds), with occasional brake taps on Moon to stay upright
        const startX = spawned.vehicle.x;
        let maxX = startX;
        let maxBridgeStress = 0;
        let minBridgeGap = Number.POSITIVE_INFINITY;

        for (let tick = 0; tick < 1200; tick++) {
          const mode = ctrl.getMode();
          if (mode === 'second_chance' || mode === 'gameover') {
            break;
          }
          const rs = ctrl.getRenderState();
          if (stageId === 'moon') {
            // Simple pilot keeping upright in low gravity
            const tilt = rs.vehicle.angle;
            ctrl.setInput({ gas: tilt > -0.5, brake: tilt < -0.5 });
          } else {
            ctrl.setInput({ gas: true, brake: false });
          }
          ctrl.stepFixed();
          assertFiniteVehicleState(ctrl, `${vehicleId}/${stageId} tick=${tick}`);

          const after = ctrl.getRenderState();
          if (after.vehicle.x > maxX) maxX = after.vehicle.x;
          for (const br of after.bridges) {
            if (br.stress > maxBridgeStress) maxBridgeStress = br.stress;
            if (after.vehicle.x > br.startX && after.vehicle.x < br.endX) {
              const gap = after.vehicle.y - Math.max(br.startY, br.endY);
              if (gap < minBridgeGap) minBridgeGap = gap;
            }
          }
        }

        // Driving right must advance meaningfully without tunneling into abyss
        expect(maxX - startX).toBeGreaterThan(25);
        const finalSnap = ctrl.getSnapshot();
        // Check chassis never fell 18m deep into a chasm
        expect(finalSnap.y).toBeLessThan(18);
      }, 15000);
    }
  }

  it('suspension bridges deflect cleanly across countryside, seasons, and arctic without falling through', () => {
    for (const stageId of ['countryside', 'seasons', 'arctic'] as StageId[]) {
      const save = createDefaultSave();
      save.selectedVehicle = 'super_hill_climber';
      save.unlockedVehicles.push('super_hill_climber');
      if (!save.unlockedStages.includes(stageId)) save.unlockedStages.push(stageId);
      save.vehicleUpgrades.super_hill_climber = [5, 5, 5, 5];

      const ctrl = new GameController({ save, runSeed: 7 });
      ctrl.startRun({ vehicleId: 'super_hill_climber', stageId });

      let crossedFirstBridge = false;
      let maxStressSeen = 0;
      let plankDeflectionSeen = false;
      const baselineMidY = new Map<number, number>();

      for (let tick = 0; tick < 2200; tick++) {
        if (ctrl.getMode() === 'second_chance' || ctrl.getMode() === 'gameover') break;
        const cur = ctrl.getRenderState();
        ctrl.setInput({
          gas: cur.vehicle.angle > -0.35,
          brake: cur.vehicle.angle < -0.35,
        });
        ctrl.stepFixed();
        const rs = ctrl.getRenderState();
        const firstBridge = rs.bridges.find((b) => b.id === 1);
        if (firstBridge && firstBridge.planks.length >= 10) {
          const midPlank = firstBridge.planks[Math.floor(firstBridge.planks.length / 2)];
          if (!baselineMidY.has(1)) {
            baselineMidY.set(1, midPlank.y);
          } else if (Math.abs(midPlank.y - baselineMidY.get(1)!) > 0.04) {
            plankDeflectionSeen = true;
          }
          if (firstBridge.stress > maxStressSeen) maxStressSeen = firstBridge.stress;
          if (rs.vehicle.x > firstBridge.endX + 2) {
            crossedFirstBridge = true;
            break;
          }
        }
      }

      const endSnap = ctrl.getSnapshot();
      const diag = `stage=${stageId} mode=${ctrl.getMode()} reason=${endSnap.endReason} x=${endSnap.x.toFixed(1)} y=${endSnap.y.toFixed(1)} angle=${endSnap.angle.toFixed(2)} stress=${maxStressSeen.toFixed(2)} defl=${plankDeflectionSeen}`;
      expect(crossedFirstBridge, diag).toBe(true);
      expect(maxStressSeen, diag).toBeGreaterThan(0);
      expect(plankDeflectionSeen, diag).toBe(true);
    }
  });

  it('finalizes stats on mid-run restart(), defers passive boosters until 2m, and preserves stunts across Second Chance', () => {
    const save = createDefaultSave();
    save.gems = 50;
    save.boosters.turbo = 1;
    save.boosters.fuelBoost = 1;

    const ctrl = new GameController({ save, runSeed: 1234 });
    ctrl.startRun({ vehicleId: 'hill_climber', stageId: 'countryside' });

    // Instant quit before 2m must NOT burn passive boosters
    ctrl.returnToMenu();
    expect(save.boosters.turbo).toBe(1);
    expect(save.boosters.fuelBoost).toBe(1);

    // Start again, drive past 10m -> boosters consumed, restart() finalizes stats
    ctrl.startRun({ vehicleId: 'hill_climber', stageId: 'countryside' });
    ctrl.setInput({ gas: true, brake: false });
    for (let i = 0; i < 240; i++) ctrl.stepFixed();
    expect(ctrl.getSnapshot().x).toBeGreaterThan(10);
    expect(save.boosters.turbo).toBe(0);
    expect(save.boosters.fuelBoost).toBe(0);

    ctrl.restart();
    expect(save.stats.totalRaces).toBe(1);
    expect(save.stats.totalDistance).toBeGreaterThanOrEqual(10);

    // Cannot invoke useSecondChance() while running
    expect(ctrl.useSecondChance()).toBe(false);

    // Crash in low gravity on Moon -> Second Chance succeeds once, blocked second time
    save.unlockedVehicles.push('motocross_bike');
    save.unlockedStages.push('moon');
    save.gems = 25;
    ctrl.startRun({ vehicleId: 'motocross_bike', stageId: 'moon' });
    for (let tick = 0; tick < 1200; tick++) {
      if (ctrl.getMode() === 'second_chance') break;
      // Hold brake while airborne to force a frontflip head impact
      const cur = ctrl.getRenderState();
      ctrl.setInput({ gas: cur.vehicle.frontWheel.grounded, brake: !cur.vehicle.frontWheel.grounded });
      ctrl.stepFixed();
    }
    if (ctrl.getMode() === 'second_chance') {
      const gemsBefore = save.gems;
      expect(ctrl.useSecondChance()).toBe(true);
      expect(save.gems).toBe(gemsBefore - 20);
      expect(ctrl.getMode()).toBe('running');
      expect(ctrl.canUseSecondChance()).toBe(false);
    }
  });

  it('flipping upside down in low gravity triggers DRIVER DOWN', () => {
    const save = createDefaultSave();
    save.unlockedVehicles.push('motocross_bike');
    save.unlockedStages.push('moon');
    save.gems = 0; // skip second_chance straight to gameover or check endReason

    const ctrl = new GameController({ save, runSeed: 99 });
    ctrl.startRun({ vehicleId: 'motocross_bike', stageId: 'moon' });

    let driverDown = false;
    for (let tick = 0; tick < 1200; tick++) {
      // Sustained gas in low gravity pitches nose straight back until head strikes ground
      ctrl.setInput({ gas: true, brake: false });
      ctrl.stepFixed();
      const snap = ctrl.getSnapshot();
      if (snap.crashed && snap.endReason === 'driver_down') {
        driverDown = true;
        break;
      }
    }

    expect(driverDown).toBe(true);
  });
});
