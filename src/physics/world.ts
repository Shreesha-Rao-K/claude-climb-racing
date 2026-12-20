import { Vec2, World } from 'planck';

export const FIXED_DT = 1 / 60;
export const VELOCITY_ITERS = 10;
export const POSITION_ITERS = 4;

/** Collision category bitmasks (Box2D filter). */
export const CAT_TERRAIN = 0x0001;
export const CAT_BRIDGE = 0x0002;
export const CAT_CHASSIS = 0x0004;
export const CAT_WHEEL = 0x0008;
export const CAT_HEAD = 0x0010;

export const MASK_TERRAIN = CAT_CHASSIS | CAT_WHEEL | CAT_HEAD;
export const MASK_BRIDGE = CAT_CHASSIS | CAT_WHEEL | CAT_HEAD;
export const MASK_CHASSIS = CAT_TERRAIN | CAT_BRIDGE;
export const MASK_WHEEL = CAT_TERRAIN | CAT_BRIDGE;
export const MASK_HEAD = CAT_TERRAIN | CAT_BRIDGE;

export type FixtureTag =
  | { kind: 'terrain' }
  | { kind: 'bridge'; bridgeId: number; plankIndex: number }
  | { kind: 'chassis' }
  | { kind: 'wheel'; side: 'front' | 'rear' }
  | { kind: 'head' };

export interface ContactEvents {
  frontWheelContacts: number;
  rearWheelContacts: number;
  bridgeContacts: Set<number>;
  maxWheelImpact: number;
  maxHeadImpact: number;
  headTouchedGround: boolean;
  headContactNormalY: number;
}

export function createEmptyContactEvents(): ContactEvents {
  return {
    frontWheelContacts: 0,
    rearWheelContacts: 0,
    bridgeContacts: new Set<number>(),
    maxWheelImpact: 0,
    maxHeadImpact: 0,
    headTouchedGround: false,
    headContactNormalY: 0,
  };
}

export function clampFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

export function canvasToPhysicsY(canvasY: number): number {
  return -canvasY;
}

export function physicsToCanvasY(physicsY: number): number {
  return -physicsY;
}

export function canvasToPhysicsAngle(canvasAngle: number): number {
  return -canvasAngle;
}

export function physicsToCanvasAngle(physicsAngle: number): number {
  return -physicsAngle;
}

/**
 * Creates a Planck.js world configured for Hill Climb Racing (+Y UP internally).
 * Gravity downward is passed as a positive magnitude (e.g. 10.5 Earth, 2.6 Moon).
 */
export function createPhysicsWorld(gravityMagnitude: number): World {
  const g = Math.max(0.5, clampFinite(gravityMagnitude, 10.5));
  return new World({
    gravity: new Vec2(0, -g),
    allowSleep: true,
    continuousPhysics: true,
  });
}

/**
 * Wires contact listeners on the Planck world to track grounded wheels,
 * bridge load events, landing thud impulses, and driver head collisions.
 */
export function attachContactTracking(
  world: World,
  events: ContactEvents
): void {
  const getTag = (data: unknown): FixtureTag | null => {
    if (!data || typeof data !== 'object' || !('kind' in data)) return null;
    return data as FixtureTag;
  };

  world.on('begin-contact', (contact) => {
    const a = getTag(contact.getFixtureA().getUserData());
    const b = getTag(contact.getFixtureB().getUserData());
    if (!a || !b) return;

    const pairs: Array<[FixtureTag, FixtureTag]> = [
      [a, b],
      [b, a],
    ];
    for (const [first, second] of pairs) {
      if (first.kind === 'wheel' && (second.kind === 'terrain' || second.kind === 'bridge')) {
        if (first.side === 'front') events.frontWheelContacts += 1;
        else events.rearWheelContacts += 1;
        if (second.kind === 'bridge') {
          events.bridgeContacts.add(second.bridgeId);
        }
      }
      if (first.kind === 'head' && (second.kind === 'terrain' || second.kind === 'bridge')) {
        events.headTouchedGround = true;
      }
    }
  });

  world.on('end-contact', (contact) => {
    const a = getTag(contact.getFixtureA().getUserData());
    const b = getTag(contact.getFixtureB().getUserData());
    if (!a || !b) return;

    const pairs: Array<[FixtureTag, FixtureTag]> = [
      [a, b],
      [b, a],
    ];
    for (const [first, second] of pairs) {
      if (first.kind === 'wheel' && (second.kind === 'terrain' || second.kind === 'bridge')) {
        if (first.side === 'front') {
          events.frontWheelContacts = Math.max(0, events.frontWheelContacts - 1);
        } else {
          events.rearWheelContacts = Math.max(0, events.rearWheelContacts - 1);
        }
      }
    }
  });

  world.on('post-solve', (contact, impulse) => {
    const a = getTag(contact.getFixtureA().getUserData());
    const b = getTag(contact.getFixtureB().getUserData());
    if (!a || !b || !impulse) return;

    const normalImp = impulse.normalImpulses[0] ?? 0;
    if (!Number.isFinite(normalImp) || normalImp <= 0) return;

    const isGroundA = a.kind === 'terrain' || a.kind === 'bridge';
    const isGroundB = b.kind === 'terrain' || b.kind === 'bridge';

    if ((a.kind === 'wheel' && isGroundB) || (b.kind === 'wheel' && isGroundA)) {
      if (normalImp > events.maxWheelImpact) {
        events.maxWheelImpact = normalImp;
      }
      if (a.kind === 'bridge') events.bridgeContacts.add(a.bridgeId);
      if (b.kind === 'bridge') events.bridgeContacts.add(b.bridgeId);
    }

    if ((a.kind === 'head' && isGroundB) || (b.kind === 'head' && isGroundA)) {
      events.headTouchedGround = true;
      if (normalImp > events.maxHeadImpact) {
        events.maxHeadImpact = normalImp;
      }
    }
  });
}
