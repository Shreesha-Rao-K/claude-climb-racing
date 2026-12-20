import type { StuntSummary } from '../core/types';

export interface StuntEvent {
  kind: 'air_time' | 'flip' | 'backflip' | 'neck_flip';
  bonus: number;
  title: string;
  subtext: string;
}

const AIR_ENTER_DEBOUNCE = 0.12;
const AIR_FIRST_TRIGGER = 0.8;
const AIR_STEP_INTERVAL = 0.5;
const AIR_BONUS_STEP = 15;
const FLIP_BONUS = 1000;
const NECK_FLIP_BONUS = 500;
const FULL_FLIP_RAD = Math.PI * 2 - 0.5;

function normalizeDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Tracks airborne time, flips (CW), backflips (CCW), and neck flips.
 * Angle convention: Canvas +Y DOWN clockwise-positive radians.
 *   - Frontflip (BRAKE in air) -> positive delta
 *   - Backflip (GAS in air) -> negative delta
 */
export class StuntDetector {
  private airborneDebounce = 0;
  private airborne = false;
  private currentAirTime = 0;
  private airTimeStep = 0;
  private lastAngle = 0;
  private hasLastAngle = false;
  private airRotation = 0;
  private frontFlipThreshold = FULL_FLIP_RAD;
  private backFlipThreshold = -FULL_FLIP_RAD;
  private maxAbsAirRot = 0;
  private neckFlipAwardedThisAir = false;

  summary: StuntSummary = this.createEmptySummary();

  private createEmptySummary(): StuntSummary {
    return {
      nitroUsed: 0,
      airTimeCount: 0,
      flips: 0,
      backflips: 0,
      neckFlips: 0,
      maxAirTime: 0,
      bonusCoins: 0,
    };
  }

  reset(initialAngle = 0): void {
    this.airborneDebounce = 0;
    this.airborne = false;
    this.currentAirTime = 0;
    this.airTimeStep = 0;
    this.lastAngle = initialAngle;
    this.hasLastAngle = true;
    this.airRotation = 0;
    this.frontFlipThreshold = FULL_FLIP_RAD;
    this.backFlipThreshold = -FULL_FLIP_RAD;
    this.maxAbsAirRot = 0;
    this.neckFlipAwardedThisAir = false;
    this.summary = this.createEmptySummary();
  }

  isAirborne(): boolean {
    return this.airborne;
  }

  getAirTime(): number {
    return this.currentAirTime;
  }

  recordNitroUsed(): void {
    this.summary.nitroUsed += 1;
  }

  /**
   * Call once per physics tick with current chassis angle (Canvas CW-positive).
   */
  update(
    dt: number,
    bothWheelsAirborne: boolean,
    chassisAngleCanvas: number,
    headHitGround: boolean
  ): StuntEvent[] {
    const events: StuntEvent[] = [];
    if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(chassisAngleCanvas)) {
      return events;
    }

    if (!this.hasLastAngle) {
      this.lastAngle = chassisAngleCanvas;
      this.hasLastAngle = true;
    }
    const deltaAngle = normalizeDelta(chassisAngleCanvas - this.lastAngle);
    this.lastAngle = chassisAngleCanvas;

    if (bothWheelsAirborne) {
      this.airborneDebounce += dt;
      if (!this.airborne && this.airborneDebounce >= AIR_ENTER_DEBOUNCE) {
        this.airborne = true;
        this.currentAirTime = this.airborneDebounce;
        this.airTimeStep = 0;
        this.airRotation = deltaAngle;
        this.frontFlipThreshold = FULL_FLIP_RAD;
        this.backFlipThreshold = -FULL_FLIP_RAD;
        this.maxAbsAirRot = Math.abs(deltaAngle);
        this.neckFlipAwardedThisAir = false;
      } else if (this.airborne) {
        this.currentAirTime += dt;
        this.airRotation += deltaAngle;
        if (Math.abs(this.airRotation) > this.maxAbsAirRot) {
          this.maxAbsAirRot = Math.abs(this.airRotation);
        }
      }

      if (this.airborne) {
        if (this.currentAirTime > this.summary.maxAirTime) {
          this.summary.maxAirTime = this.currentAirTime;
        }

        // AIR TIME steps: 0.8s (+15), 1.3s (+30), 1.8s (+45), ...
        const targetTime = AIR_FIRST_TRIGGER + this.airTimeStep * AIR_STEP_INTERVAL;
        if (this.currentAirTime >= targetTime) {
          this.airTimeStep += 1;
          const bonus = this.airTimeStep * AIR_BONUS_STEP;
          this.summary.airTimeCount += 1;
          this.summary.bonusCoins += bonus;
          events.push({
            kind: 'air_time',
            bonus,
            title: 'AIR TIME',
            subtext: `+${bonus}`,
          });
        }

        // Frontflip (positive CW rotation in Canvas orientation)
        while (this.airRotation >= this.frontFlipThreshold) {
          this.frontFlipThreshold += Math.PI * 2;
          this.summary.flips += 1;
          this.summary.bonusCoins += FLIP_BONUS;
          events.push({
            kind: 'flip',
            bonus: FLIP_BONUS,
            title: 'FLIP',
            subtext: `+${FLIP_BONUS}`,
          });
        }

        // Backflip (negative CCW rotation in Canvas orientation)
        while (this.airRotation <= this.backFlipThreshold) {
          this.backFlipThreshold -= Math.PI * 2;
          this.summary.backflips += 1;
          this.summary.bonusCoins += FLIP_BONUS;
          events.push({
            kind: 'backflip',
            bonus: FLIP_BONUS,
            title: 'BACKFLIP',
            subtext: `+${FLIP_BONUS}`,
          });
        }
      }
    }

    // Neck Flip check: head strikes ground after > 180 deg rotation.
    if (headHitGround && !this.neckFlipAwardedThisAir && this.maxAbsAirRot >= Math.PI * 0.92) {
      this.neckFlipAwardedThisAir = true;
      this.summary.neckFlips += 1;
      this.summary.bonusCoins += NECK_FLIP_BONUS;
      events.push({
        kind: 'neck_flip',
        bonus: NECK_FLIP_BONUS,
        title: 'NECK FLIP',
        subtext: `+${NECK_FLIP_BONUS}`,
      });
    }

    if (!bothWheelsAirborne) {
      if (this.airborne && this.currentAirTime > this.summary.maxAirTime) {
        this.summary.maxAirTime = this.currentAirTime;
      }
      this.airborneDebounce = 0;
      this.airborne = false;
      this.currentAirTime = 0;
      this.airTimeStep = 0;
      this.airRotation = 0;
      this.frontFlipThreshold = FULL_FLIP_RAD;
      this.backFlipThreshold = -FULL_FLIP_RAD;
      if (!headHitGround) {
        this.maxAbsAirRot = 0;
        this.neckFlipAwardedThisAir = false;
      }
    }

    return events;
  }

  /**
   * Utility for head-impact checks during crash after partial/full rotation even when
   * wheels were recently airborne.
   */
  allowImmediateNeckFlip(angleDeltaAbs: number): StuntEvent | null {
    if (this.neckFlipAwardedThisAir) return null;
    if (Math.max(this.maxAbsAirRot, angleDeltaAbs) >= Math.PI * 0.92) {
      this.neckFlipAwardedThisAir = true;
      this.summary.neckFlips += 1;
      this.summary.bonusCoins += NECK_FLIP_BONUS;
      return {
        kind: 'neck_flip',
        bonus: NECK_FLIP_BONUS,
        title: 'NECK FLIP',
        subtext: `+${NECK_FLIP_BONUS}`,
      };
    }
    return null;
  }
}
