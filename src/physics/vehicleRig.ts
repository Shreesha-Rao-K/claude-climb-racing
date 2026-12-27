import { Body, Circle, Polygon, RevoluteJoint, Vec2, WheelJoint } from 'planck';
import type { World } from 'planck';
import { clamp, lerp } from '../core/rng';
import type {
  BoosterId,
  DriverSkinId,
  InputState,
  PaintId,
  PetId,
  Vec2 as Vec2Plain,
  VehicleDef,
  VehicleRenderState,
} from '../core/types';
import {
  CAT_CHASSIS,
  CAT_HEAD,
  CAT_WHEEL,
  MASK_CHASSIS,
  MASK_HEAD,
  MASK_WHEEL,
  canvasToPhysicsAngle,
  canvasToPhysicsY,
  clampFinite,
  physicsToCanvasAngle,
  physicsToCanvasY,
} from './world';
import type { FixtureTag } from './world';

export interface VehicleStats {
  engineTorque: number;
  maxMotorSpeed: number;
  airPitchTorque: number;
  suspensionHz: number;
  suspensionDamping: number;
  tireFriction: number;
  rearShare: number;
  frontShare: number;
  comOffsetY: number;
  fuelBurnMultiplier: number;
  isTurbo: boolean;
  isFuelBoost: boolean;
  isSpikedTires: boolean;
  isParachute: boolean;
}

interface AntennaNode {
  x: number;
  y: number;
  ox: number;
  oy: number;
}

function rotatePoint(x: number, y: number, angle: number): Vec2Plain {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

function shortestAngleDiff(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function computeVehicleStats(
  def: VehicleDef,
  levels: [number, number, number, number],
  stageFriction: number,
  boosters: Set<BoosterId>
): VehicleStats {
  const [engLvl, suspLvl, tireLvl, fourthLvl] = levels;
  const eng = Math.max(0, engLvl - 1);
  const susp = Math.max(0, suspLvl - 1);
  const tire = Math.max(0, tireLvl - 1);
  const fourth = Math.max(0, fourthLvl - 1);

  const isTurbo = boosters.has('turbo');
  const isFuelBoost = boosters.has('fuelBoost');
  const isSpikedTires = boosters.has('spikedTires');
  const isParachute = boosters.has('parachute');

  const p = def.physics;
  const turboMult = isTurbo ? 1.25 : 1.0;
  // Scale raw data torque to real SI wheel motor N*m matched to ~20 kg chassis mass.
  const engineTorque = p.baseTorque * 0.62 * (1 + eng * 0.095) * turboMult;
  const maxMotorSpeed = p.maxMotorSpeed * (1 + eng * 0.055) * (isTurbo ? 1.12 : 1.0);

  // Suspension gets stiffer, better damped, and subtly lowers CoM.
  const suspensionHz = p.baseSuspensionHz + susp * 0.24;
  const suspensionDamping = clamp(p.baseSuspensionDamping + susp * 0.018, 0.62, 0.98);
  const comOffsetY = -0.14 - Math.min(0.24, susp * 0.018);

  // Tires multiply cleanly with stage friction and Spiked Tires booster.
  const spikeMult = isSpikedTires ? 1.48 : 1.0;
  const tireFriction = clamp(
    (p.baseTireFriction + tire * 0.1) * clamp(stageFriction, 0.45, 1.25) * spikeMult,
    0.75,
    3.6
  );

  let rearShare = 0.72;
  let frontShare = 0.34;
  let airPitchTorque = p.airPitchTorque * 1.15;

  if (def.id === 'motocross_bike') {
    rearShare = 0.88;
    frontShare = 0.22 + fourth * 0.025;
    airPitchTorque = p.airPitchTorque * 1.28 * (1 + fourth * 0.09);
  } else {
    const ratio = clamp(fourth / Math.max(1, def.maxLevels[3] - 1), 0, 1);
    rearShare = lerp(0.7, 0.62, ratio);
    frontShare = lerp(0.32, 0.58, ratio);
    airPitchTorque = p.airPitchTorque * 1.08 * (1 + eng * 0.02);
  }

  return {
    engineTorque,
    maxMotorSpeed,
    airPitchTorque,
    suspensionHz,
    suspensionDamping,
    tireFriction,
    rearShare,
    frontShare,
    comOffsetY,
    fuelBurnMultiplier: isFuelBoost ? 0.65 : 1.0,
    isTurbo,
    isFuelBoost,
    isSpikedTires,
    isParachute,
  };
}

/**
 * Articulated Planck.js vehicle rig:
 * - Beveled chassis polygon (prevents snagging sharp edges on slopes/planks)
 * - Two damped WheelJoints with spring suspension & axle torque split
 * - Spring-damped driver head RevoluteJoint (visibly bobs + detects DRIVER DOWN)
 * - 4-node Verlet whip antenna (for Hill Climber / Super Hill Climber)
 */
export class VehicleRig {
  readonly def: VehicleDef;
  readonly stats: VehicleStats;
  readonly chassis: Body;
  readonly rearWheel: Body;
  readonly frontWheel: Body;
  readonly head: Body;
  readonly rearJoint: WheelJoint;
  readonly frontJoint: WheelJoint;
  readonly neckJoint: RevoluteJoint;

  readonly paint: PaintId;
  readonly paintCustomized: boolean;
  readonly driverSkin: DriverSkinId;
  readonly driverCustomized: boolean;
  readonly pet: PetId;

  private readonly rearLocalAnchor: Vec2;
  private readonly frontLocalAnchor: Vec2;
  private readonly antennaNodes: AntennaNode[] = [];
  private readonly antennaRestLen = 0.34;
  private petBob = 0;
  private petBobVel = 0;
  private petAngle = 0;
  private lastVyCanvas = 0;
  private headSnapped = false;
  private rpmNorm = 0;
  private boostNorm = 0;
  private nitroActive = false;
  private parachuteActive = false;

  constructor(
    world: World,
    def: VehicleDef,
    levels: [number, number, number, number],
    stageFriction: number,
    boosters: Set<BoosterId>,
    custom: {
      paint: PaintId;
      paintCustomized?: boolean;
      driverSkin: DriverSkinId;
      driverCustomized?: boolean;
      pet: PetId;
    },
    spawnX: number,
    groundYRear: number,
    groundYFront: number
  ) {
    this.def = def;
    this.paint = custom.paint;
    this.paintCustomized = Boolean(custom.paintCustomized);
    this.driverSkin = custom.driverSkin;
    this.driverCustomized = Boolean(custom.driverCustomized);
    this.pet = custom.pet;
    this.stats = computeVehicleStats(def, levels, stageFriction, boosters);

    const p = def.physics;
    const halfBase = p.wheelBase * 0.5;

    // Align chassis flush with the ground between rear and front wheels (no floating spawn!).
    const canvasAngle = clamp(Math.atan2(groundYFront - groundYRear, p.wheelBase), -0.45, 0.45);
    const midGroundYCanvas = (groundYRear + groundYFront) * 0.5;
    const normalUpX = Math.sin(canvasAngle);
    const normalUpY = -Math.cos(canvasAngle);

    // Rest center slightly compressed (~0.02m) so suspension settles cleanly with zero hop.
    const restHeight = p.frontWheelOffsetY + p.wheelRadius - 0.025;
    const chassisCanvasX = spawnX + normalUpX * restHeight;
    const chassisCanvasY = midGroundYCanvas + normalUpY * restHeight;

    const pChassisPos = new Vec2(chassisCanvasX, canvasToPhysicsY(chassisCanvasY));
    const pChassisAngle = canvasToPhysicsAngle(canvasAngle);

    // 1. Beveled chassis polygon in Planck (+Y UP) local coordinates (CCW winding).
    const hw = p.chassisHalfW;
    const hh = p.chassisHalfH;
    const bevel = Math.min(0.28, hh * 0.58);
    const chassisVerts = [
      new Vec2(-hw + bevel, -hh),
      new Vec2(hw - bevel, -hh),
      new Vec2(hw, -hh + bevel * 1.1),
      new Vec2(hw * 0.92, hh * 0.55),
      new Vec2(-hw * 0.86, hh * 0.68),
      new Vec2(-hw, -hh + bevel),
    ];

    this.chassis = world.createBody({
      type: 'dynamic',
      position: pChassisPos,
      angle: pChassisAngle,
      linearDamping: 0.08,
      angularDamping: 0.16,
      allowSleep: false,
    });

    this.chassis.createFixture({
      shape: new Polygon(chassisVerts),
      density: p.chassisDensity * 3.4,
      friction: 0.48,
      restitution: p.chassisRestitution,
      filterCategoryBits: CAT_CHASSIS,
      filterMaskBits: MASK_CHASSIS,
      userData: { kind: 'chassis' } satisfies FixtureTag,
    });

    // Lower chassis center-of-mass smoothly based on Suspension level for great HCR feel.
    const massData = { mass: 0, center: new Vec2(0, 0), I: 0 };
    this.chassis.getMassData(massData);
    this.chassis.setMassData({
      mass: Math.max(8.0, massData.mass),
      center: new Vec2(0.18, this.stats.comOffsetY),
      I: Math.max(8.0, massData.I * 1.45),
    });

    // 2. Rear & front wheels connected with damped WheelJoints.
    this.rearLocalAnchor = new Vec2(-halfBase, -p.rearWheelOffsetY);
    this.frontLocalAnchor = new Vec2(halfBase, -p.frontWheelOffsetY);

    const rearWorld = this.chassis.getWorldPoint(this.rearLocalAnchor);
    const frontWorld = this.chassis.getWorldPoint(this.frontLocalAnchor);

    this.rearWheel = world.createBody({
      type: 'dynamic',
      position: rearWorld,
      angle: 0,
      angularDamping: 0.25,
      allowSleep: false,
    });
    this.rearWheel.createFixture({
      shape: new Circle(p.wheelRadius),
      density: p.wheelDensity * 1.75,
      friction: this.stats.tireFriction,
      restitution: 0.06,
      filterCategoryBits: CAT_WHEEL,
      filterMaskBits: MASK_WHEEL,
      userData: { kind: 'wheel', side: 'rear' } satisfies FixtureTag,
    });

    this.frontWheel = world.createBody({
      type: 'dynamic',
      position: frontWorld,
      angle: 0,
      angularDamping: 0.25,
      allowSleep: false,
    });
    this.frontWheel.createFixture({
      shape: new Circle(p.wheelRadius),
      density: p.wheelDensity * 1.75,
      friction: this.stats.tireFriction,
      restitution: 0.06,
      filterCategoryBits: CAT_WHEEL,
      filterMaskBits: MASK_WHEEL,
      userData: { kind: 'wheel', side: 'front' } satisfies FixtureTag,
    });

    const suspensionAxis = new Vec2(0, 1);
    this.rearJoint = world.createJoint(
      new WheelJoint(
        {
          enableMotor: false,
          maxMotorTorque: this.stats.engineTorque * this.stats.rearShare,
          motorSpeed: 0,
          frequencyHz: this.stats.suspensionHz,
          dampingRatio: this.stats.suspensionDamping,
          collideConnected: false,
        },
        this.chassis,
        this.rearWheel,
        rearWorld,
        suspensionAxis
      )
    )!;

    this.frontJoint = world.createJoint(
      new WheelJoint(
        {
          enableMotor: false,
          maxMotorTorque: this.stats.engineTorque * this.stats.frontShare,
          motorSpeed: 0,
          frequencyHz: this.stats.suspensionHz,
          dampingRatio: this.stats.suspensionDamping,
          collideConnected: false,
        },
        this.chassis,
        this.frontWheel,
        frontWorld,
        suspensionAxis
      )
    )!;

    // 3. Spring-damped driver head with RevoluteJoint (headOffsetY is negative in Canvas = UP).
    const headLocal = new Vec2(p.headOffsetX, -p.headOffsetY);
    const neckLocal = new Vec2(p.headOffsetX, -p.headOffsetY - p.headRadius * 0.9);
    const headWorld = this.chassis.getWorldPoint(headLocal);
    const neckWorld = this.chassis.getWorldPoint(neckLocal);

    this.head = world.createBody({
      type: 'dynamic',
      position: headWorld,
      angle: pChassisAngle,
      angularDamping: 1.5,
      allowSleep: false,
    });
    this.head.createFixture({
      shape: new Circle(p.headRadius),
      density: 0.45,
      friction: 0.65,
      restitution: 0.14,
      filterCategoryBits: CAT_HEAD,
      filterMaskBits: MASK_HEAD,
      userData: { kind: 'head' } satisfies FixtureTag,
    });

    this.neckJoint = world.createJoint(
      new RevoluteJoint(
        {
          collideConnected: false,
          enableLimit: true,
          lowerAngle: -0.52,
          upperAngle: 0.52,
        },
        this.chassis,
        this.head,
        neckWorld
      )
    )!;

    // 4. Initialize 4-node Verlet whip antenna (in Canvas +Y DOWN meters).
    if (p.hasAntenna) {
      const anchor = this.getAntennaAnchorCanvas();
      for (let i = 0; i < 4; i++) {
        const nx = anchor.x - i * 0.08;
        const ny = anchor.y - i * this.antennaRestLen;
        this.antennaNodes.push({ x: nx, y: ny, ox: nx, oy: ny });
      }
    }
  }

  getTotalMass(): number {
    return (
      this.chassis.getMass() +
      this.rearWheel.getMass() +
      this.frontWheel.getMass() +
      this.head.getMass()
    );
  }

  getChassisCanvasPos(): Vec2Plain {
    const pos = this.chassis.getPosition();
    return { x: clampFinite(pos.x, 0), y: clampFinite(physicsToCanvasY(pos.y), 0) };
  }

  getChassisCanvasAngle(): number {
    return clampFinite(physicsToCanvasAngle(this.chassis.getAngle()), 0);
  }

  getHeadCanvasPos(): Vec2Plain {
    const pos = this.head.getPosition();
    return { x: clampFinite(pos.x, 0), y: clampFinite(physicsToCanvasY(pos.y), 0) };
  }

  getAntennaAnchorCanvas(): Vec2Plain {
    const cPos = this.getChassisCanvasPos();
    const cAng = this.getChassisCanvasAngle();
    const off = rotatePoint(this.def.physics.antennaAnchorX, this.def.physics.antennaAnchorY, cAng);
    return { x: cPos.x + off.x, y: cPos.y + off.y };
  }

  snapHead(): void {
    this.headSnapped = true;
    this.neckJoint.setLimits(-1.35, 1.35);
  }

  resetHeadSnap(): void {
    this.headSnapped = false;
    this.neckJoint.setLimits(-0.52, 0.52);
  }

  isHeadSnapped(): boolean {
    return this.headSnapped;
  }

  setNitroActive(active: boolean): void {
    this.nitroActive = active;
  }

  /**
   * Repositions and rights the vehicle cleanly for Second Chance revival.
   */
  reviveAt(canvasX: number, groundYCanvas: number): void {
    const p = this.def.physics;
    const safeYCanvas = groundYCanvas - p.frontWheelOffsetY - p.wheelRadius - 0.9;
    const pPos = new Vec2(canvasX, canvasToPhysicsY(safeYCanvas));

    this.chassis.setTransform(pPos, 0);
    this.chassis.setLinearVelocity(new Vec2(0, 0));
    this.chassis.setAngularVelocity(0);

    const rearWorld = this.chassis.getWorldPoint(this.rearLocalAnchor);
    this.rearWheel.setTransform(rearWorld, 0);
    this.rearWheel.setLinearVelocity(new Vec2(0, 0));
    this.rearWheel.setAngularVelocity(0);

    const frontWorld = this.chassis.getWorldPoint(this.frontLocalAnchor);
    this.frontWheel.setTransform(frontWorld, 0);
    this.frontWheel.setLinearVelocity(new Vec2(0, 0));
    this.frontWheel.setAngularVelocity(0);

    const headWorld = this.chassis.getWorldPoint(new Vec2(p.headOffsetX, -p.headOffsetY));
    this.head.setTransform(headWorld, 0);
    this.head.setLinearVelocity(new Vec2(0, 0));
    this.head.setAngularVelocity(0);

    this.resetHeadSnap();
    this.resetAntenna();
    this.rpmNorm = 0;
    this.boostNorm = 0;
    this.petBob = 0;
    this.petBobVel = 0;
    this.petAngle = 0;
    this.lastVyCanvas = 0;
    this.nitroActive = false;
    this.parachuteActive = false;
  }

  private resetAntenna(): void {
    if (!this.antennaNodes.length) return;
    const anchor = this.getAntennaAnchorCanvas();
    for (let i = 0; i < this.antennaNodes.length; i++) {
      this.antennaNodes[i].x = anchor.x - i * 0.06;
      this.antennaNodes[i].y = anchor.y - i * this.antennaRestLen;
      this.antennaNodes[i].ox = this.antennaNodes[i].x;
      this.antennaNodes[i].oy = this.antennaNodes[i].y;
    }
  }

  /**
   * Drives wheel motors, mid-air pitch torque, neck spring bob, Nitro thrust,
   * and Parachute stabilization for one fixed physics step.
   */
  applyControls(
    input: InputState,
    dt: number,
    gravityMag: number,
    isAirborne: boolean,
    outOfFuel: boolean,
    nitroActive: boolean
  ): void {
    this.nitroActive = nitroActive;
    const canDrive = !outOfFuel && !this.headSnapped;
    const gas = canDrive && input.gas;
    const brake = canDrive && input.brake;

    const pVel = this.chassis.getLinearVelocity();
    const pAngle = this.chassis.getAngle();
    const pAngVel = this.chassis.getAngularVelocity();
    const totalMass = this.getTotalMass();

    // 1. Ground wheel motor driving (Planck CCW positive => rolling RIGHT is NEGATIVE motorSpeed).
    const isLowGrav = gravityMag < 5;
    const gravTorqueScale = isLowGrav
      ? this.def.id === 'motocross_bike'
        ? 0.42
        : 0.56
      : 1.0;
    const torqueBase = this.stats.engineTorque * gravTorqueScale;
    const rearShare = isLowGrav && this.def.id === 'motocross_bike' ? 0.6 : this.stats.rearShare;
    const frontShare = isLowGrav && this.def.id === 'motocross_bike' ? 0.5 : this.stats.frontShare;
    if (gas && !brake) {
      this.rearJoint.enableMotor(true);
      this.frontJoint.enableMotor(true);
      this.rearJoint.setMaxMotorTorque(torqueBase * rearShare);
      this.frontJoint.setMaxMotorTorque(torqueBase * frontShare);
      this.rearJoint.setMotorSpeed(-this.stats.maxMotorSpeed);
      this.frontJoint.setMotorSpeed(-this.stats.maxMotorSpeed);

      // Gentle wheelie pitch only when flat/nose-down; counter-damping keeps grounded driving controllable
      // (especially on low-gravity Moon where reaction torque otherwise flips straight off spawn!).
      if (!isAirborne) {
        const pitchLimit = isLowGrav ? 0.2 : 0.34;
        const holdRef = isLowGrav ? 0.12 : 0.26;
        if (pAngle > pitchLimit) {
          this.chassis.applyTorque(-(pAngle - holdRef) * (isLowGrav ? 140 : 115) - pAngVel * (isLowGrav ? 22 : 16), true);
        } else if (!isLowGrav && pAngle < 0.14 && pVel.x < 10) {
          const wheelieScale = this.def.id === 'motocross_bike' ? 0.26 : 0.12;
          this.chassis.applyTorque(this.stats.airPitchTorque * wheelieScale, true);
        }
      }
    } else if (brake && !gas) {
      this.rearJoint.enableMotor(true);
      this.frontJoint.enableMotor(true);
      const isReversing = pVel.x <= 1.2;
      const brakeMult = isReversing ? 0.78 : 1.15;
      this.rearJoint.setMaxMotorTorque(torqueBase * Math.max(0.55, rearShare) * brakeMult);
      this.frontJoint.setMaxMotorTorque(torqueBase * Math.max(0.55, frontShare) * brakeMult);
      this.rearJoint.setMotorSpeed(isReversing ? this.stats.maxMotorSpeed * 0.55 : 0);
      this.frontJoint.setMotorSpeed(isReversing ? this.stats.maxMotorSpeed * 0.55 : 0);

      if (!isAirborne && pAngle < -0.34) {
        this.chassis.applyTorque(-(pAngle + 0.26) * 115 - pAngVel * 16, true);
      }
    } else {
      this.rearJoint.enableMotor(false);
      this.frontJoint.enableMotor(false);
    }

    // Soft WheelJoint upward travel bumper keeps tires from punching into the hood on hard bridge slams.
    const upX = -Math.sin(pAngle);
    const upY = Math.cos(pAngle);
    const maxTravel = 0.28;
    for (const joint of [this.rearJoint, this.frontJoint]) {
      const trans = joint.getJointTranslation();
      if (trans > maxTravel) {
        const push = (trans - maxTravel) * 420 * (totalMass / 18);
        this.chassis.applyForceToCenter(new Vec2(upX * push, upY * push), true);
      } else if (trans < -0.45) {
        const pull = (trans + 0.45) * 260 * (totalMass / 18);
        this.chassis.applyForceToCenter(new Vec2(upX * pull, upY * pull), true);
      }
    }

    // 2. Crisp mid-air pitch torque (separate from wheel traction feel).
    if (isAirborne && !this.headSnapped) {
      const pitchMult = gravityMag < 5 ? 0.75 : 1.0;
      const tau = this.stats.airPitchTorque * pitchMult * (totalMass / 18);
      if (gas && !brake) {
        // Nose UP (backflip = CCW positive in Planck).
        this.chassis.applyTorque(tau, true);
      } else if (brake && !gas) {
        // Nose DOWN (frontflip = CW negative in Planck).
        this.chassis.applyTorque(-tau, true);
      }
    }

    // Prevent runaway angular velocity after violent impacts.
    const maxSpin = this.def.id === 'motocross_bike' ? 7.4 : 5.6;
    if (Math.abs(pAngVel) > maxSpin) {
      this.chassis.setAngularVelocity(Math.sign(pAngVel) * maxSpin);
    }

    // 3. Active Nitro rocket thrust along chassis forward vector.
    if (nitroActive && !this.headSnapped) {
      const fx = Math.cos(pAngle);
      const fy = Math.sin(pAngle);
      const thrust = 195 * (totalMass / 18);
      if (pVel.x < 34) {
        this.chassis.applyForceToCenter(new Vec2(fx * thrust, fy * thrust * 0.65), true);
      }
      if (!isAirborne && pAngle > 0.28) {
        this.chassis.applyTorque(-38 * (totalMass / 18), true);
      }
    }

    // 4. Parachute booster (gentle terminal drag + auto-level when airborne and descending).
    const showChute = this.stats.isParachute && isAirborne && pVel.y < -2.4 && !this.headSnapped;
    this.parachuteActive = showChute;
    if (showChute) {
      const dragForce = clamp((-pVel.y - 2.0) * 14 * (totalMass / 18), 0, totalMass * gravityMag * 1.15);
      this.chassis.applyForceToCenter(new Vec2(-pVel.x * 1.6, dragForce), true);
      if (!gas && !brake) {
        const diff = shortestAngleDiff(0, pAngle);
        this.chassis.applyTorque((diff * 28 - pAngVel * 6.5) * (totalMass / 18), true);
      }
    }

    // 5. Mild aerodynamic speed cap prevents Box2D tunneling on huge downhill plunges.
    const maxSpeed = nitroActive ? 42 : 34;
    const speedSq = pVel.x * pVel.x + pVel.y * pVel.y;
    if (speedSq > maxSpeed * maxSpeed) {
      const s = maxSpeed / Math.sqrt(speedSq);
      this.chassis.setLinearVelocity(new Vec2(pVel.x * s, pVel.y * s));
    }

    // 6. Spring-damper torque on Newton Bill's head so it bobs visibly with G-forces.
    if (!this.headSnapped) {
      const angleDiff = shortestAngleDiff(pAngle, this.head.getAngle());
      const angVelDiff = pAngVel - this.head.getAngularVelocity();
      this.head.applyTorque(angleDiff * 16 + angVelDiff * 2.1, true);
    }

    // 7. RPM / Boost gauge needles (0..1 smoothed).
    const wheelSpeedNorm = clamp(
      Math.max(Math.abs(this.rearWheel.getAngularVelocity()), Math.abs(this.frontWheel.getAngularVelocity())) /
        Math.max(1, this.stats.maxMotorSpeed),
      0,
      1.1
    );
    const targetRpm = nitroActive
      ? 0.96
      : gas || brake
        ? clamp(0.28 + wheelSpeedNorm * 0.68, 0, 1)
        : clamp(0.06 + wheelSpeedNorm * 0.35, 0, 1);
    this.rpmNorm = lerp(this.rpmNorm, targetRpm, clamp(dt * 9, 0, 1));

    const targetBoost = nitroActive
      ? 0.98
      : this.stats.isTurbo && gas
        ? clamp(0.35 + wheelSpeedNorm * 0.45, 0, 0.92)
        : gas && wheelSpeedNorm > 0.45
          ? clamp((wheelSpeedNorm - 0.45) * 0.9, 0, 0.72)
          : 0;
    this.boostNorm = lerp(this.boostNorm, targetBoost, clamp(dt * 7, 0, 1));

    // 8. Pet bounce spring synced to vertical chassis acceleration.
    const vyCanvas = physicsToCanvasY(pVel.y);
    const accelY = (vyCanvas - this.lastVyCanvas) / Math.max(1e-3, dt);
    this.lastVyCanvas = vyCanvas;
    const springF = -this.petBob * 42 - this.petBobVel * 6.5 - clamp(accelY, -40, 40) * 0.04;
    this.petBobVel += springF * dt;
    this.petBob = clamp(this.petBob + this.petBobVel * dt, -0.22, 0.22);
    this.petAngle = clamp(-pAngVel * 0.08 + this.petBob * 0.5, -0.4, 0.4);
  }

  /**
   * Advances the 4-node Verlet whip antenna in Canvas +Y DOWN meters.
   */
  updateAntenna(dt: number, windVx = 0): void {
    if (!this.antennaNodes.length) return;
    const anchor = this.getAntennaAnchorCanvas();
    const cAngle = this.getChassisCanvasAngle();
    const nodes = this.antennaNodes;

    nodes[0].x = anchor.x;
    nodes[0].y = anchor.y;
    nodes[0].ox = anchor.x;
    nodes[0].oy = anchor.y;

    // Gentle rest direction pointing upward-backward from the chassis rear deck.
    const upDir = rotatePoint(-0.22, -1.0, cAngle);
    const dtSq = dt * dt;

    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = (n.x - n.ox) * 0.9;
      const vy = (n.y - n.oy) * 0.9;
      n.ox = n.x;
      n.oy = n.y;
      const stiffness = 14 - i * 2.2;
      n.x += vx + (upDir.x * stiffness + windVx * 0.35) * dtSq;
      n.y += vy + (upDir.y * stiffness + 3.5) * dtSq;
    }

    // Distance constraints (3 relaxation passes for crisp whip curve).
    for (let iter = 0; iter < 3; iter++) {
      nodes[0].x = anchor.x;
      nodes[0].y = anchor.y;
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1e-4;
        const diff = (dist - this.antennaRestLen) / dist;
        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.35;
          a.y += dy * diff * 0.35;
          b.x -= dx * diff * 0.65;
          b.y -= dy * diff * 0.65;
        }
      }
    }
  }

  getRenderState(frontGrounded: boolean, rearGrounded: boolean): VehicleRenderState {
    const p = this.def.physics;
    const cPos = this.getChassisCanvasPos();
    const cAngle = this.getChassisCanvasAngle();
    const pVel = this.chassis.getLinearVelocity();
    const vx = clampFinite(pVel.x, 0);
    const vy = clampFinite(physicsToCanvasY(pVel.y), 0);

    const rwPos = this.rearWheel.getPosition();
    const fwPos = this.frontWheel.getPosition();
    const hPos = this.head.getPosition();

    // Normalized suspension compression: 0 = rest, positive = compressed upward into body.
    const rearComp = clamp(this.rearJoint.getJointTranslation() * 2.2, -0.6, 1);
    const frontComp = clamp(this.frontJoint.getJointTranslation() * 2.2, -0.6, 1);

    return {
      id: this.def.id,
      x: cPos.x,
      y: cPos.y,
      angle: cAngle,
      vx,
      vy,
      speed: Math.hypot(vx, vy),
      rearWheel: {
        x: clampFinite(rwPos.x, cPos.x),
        y: clampFinite(physicsToCanvasY(rwPos.y), cPos.y),
        angle: clampFinite(physicsToCanvasAngle(this.rearWheel.getAngle()), 0),
        radius: p.wheelRadius,
        grounded: rearGrounded,
        compression: rearComp,
      },
      frontWheel: {
        x: clampFinite(fwPos.x, cPos.x),
        y: clampFinite(physicsToCanvasY(fwPos.y), cPos.y),
        angle: clampFinite(physicsToCanvasAngle(this.frontWheel.getAngle()), 0),
        radius: p.wheelRadius,
        grounded: frontGrounded,
        compression: frontComp,
      },
      head: {
        x: clampFinite(hPos.x, cPos.x),
        y: clampFinite(physicsToCanvasY(hPos.y), cPos.y),
        angle: clampFinite(physicsToCanvasAngle(this.head.getAngle()), 0),
        radius: p.headRadius,
        snapped: this.headSnapped,
      },
      antennaNodes: this.antennaNodes.map((n) => ({
        x: clampFinite(n.x, cPos.x),
        y: clampFinite(n.y, cPos.y),
      })),
      petBob: clampFinite(this.petBob, 0),
      petAngle: clampFinite(this.petAngle, 0),
      paint: this.paint,
      paintCustomized: this.paintCustomized,
      driverSkin: this.driverSkin,
      driverCustomized: this.driverCustomized,
      pet: this.pet,
      nitroActive: this.nitroActive,
      parachuteActive: this.parachuteActive,
      rpmNorm: clampFinite(this.rpmNorm, 0),
      boostNorm: clampFinite(this.boostNorm, 0),
    };
  }

  destroy(world: World): void {
    try {
      world.destroyJoint(this.rearJoint);
      world.destroyJoint(this.frontJoint);
      world.destroyJoint(this.neckJoint);
    } catch {
      // Ignore if already destroyed with bodies.
    }
    world.destroyBody(this.rearWheel);
    world.destroyBody(this.frontWheel);
    world.destroyBody(this.head);
    world.destroyBody(this.chassis);
  }
}
