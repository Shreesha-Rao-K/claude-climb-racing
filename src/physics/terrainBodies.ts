import { Body, Box, ChainShape, EdgeShape, RevoluteJoint, Vec2 } from 'planck';
import type { World } from 'planck';
import { clamp, lerp } from '../core/rng';
import type { BridgeState } from '../core/types';
import type { BridgePlan, TerrainGenerator } from '../game/terrain';
import {
  CAT_BRIDGE,
  CAT_TERRAIN,
  MASK_BRIDGE,
  MASK_TERRAIN,
  canvasToPhysicsY,
  physicsToCanvasAngle,
  physicsToCanvasY,
} from './world';
import type { FixtureTag } from './world';

const CHUNK_WIDTH = 20;
const LOAD_AHEAD = 95;
const UNLOAD_BEHIND = 45;
const BRIDGE_UNLOAD_BEHIND = 65;
const TERRAIN_SAMPLE_STEP = 1.0;

interface TerrainChunk {
  index: number;
  body: Body;
}

interface BridgePlank {
  body: Body;
  halfW: number;
  halfH: number;
  restX: number;
  restY: number;
}

interface LiveBridge {
  plan: BridgePlan;
  leftPost: Body;
  rightPost: Body;
  planks: BridgePlank[];
  joints: RevoluteJoint[];
  stress: number;
}

/**
 * Streams static terrain ChainShape chunks ahead/behind the vehicle and builds
 * real dynamic wooden rope suspension bridges using chained Box planks & RevoluteJoints.
 */
export class TerrainPhysicsManager {
  private readonly world: World;
  private readonly terrain: TerrainGenerator;
  private chunks = new Map<number, TerrainChunk>();
  private bridges = new Map<number, LiveBridge>();
  private backWall: Body | null = null;
  private readonly friction: number;

  constructor(world: World, terrain: TerrainGenerator) {
    this.world = world;
    this.terrain = terrain;
    this.friction = clamp(terrain.stage.friction, 0.35, 1.4);
    this.createBackWall();
  }

  private createBackWall(): void {
    const wallY = canvasToPhysicsY(this.terrain.getHeight(-16));
    const body = this.world.createBody({ type: 'static', position: new Vec2(-16.5, wallY) });
    body.createFixture({
      shape: new EdgeShape(new Vec2(0, -12), new Vec2(0, 26)),
      friction: 0.4,
      restitution: 0.05,
      filterCategoryBits: CAT_TERRAIN,
      filterMaskBits: MASK_TERRAIN,
      userData: { kind: 'terrain' } satisfies FixtureTag,
    });
    this.backWall = body;
  }

  reset(): void {
    for (const chunk of this.chunks.values()) {
      this.world.destroyBody(chunk.body);
    }
    this.chunks.clear();

    for (const b of this.bridges.values()) {
      this.destroyBridge(b);
    }
    this.bridges.clear();

    if (this.backWall) {
      this.world.destroyBody(this.backWall);
      this.backWall = null;
    }
    this.createBackWall();
  }

  private destroyBridge(bridge: LiveBridge): void {
    for (const joint of bridge.joints) {
      try {
        this.world.destroyJoint(joint);
      } catch {
        // Joint may already be removed with body destruction.
      }
    }
    for (const plank of bridge.planks) {
      this.world.destroyBody(plank.body);
    }
    this.world.destroyBody(bridge.leftPost);
    this.world.destroyBody(bridge.rightPost);
  }

  private buildChunk(index: number): void {
    const startX = index * CHUNK_WIDTH;
    const endX = startX + CHUNK_WIDTH;
    if (endX < -18) return;

    const clampedStart = Math.max(-18, startX);
    const rawXs: number[] = [];
    const pinnedRims = new Set<number>();

    // Sample finely around bridge edges so cliff walls sit crisply right under anchors.
    const nearBridges = this.terrain.getBridgesInRange(clampedStart - 2, endX + 2);
    const stepAt = (x: number): number => {
      for (const b of nearBridges) {
        if ((x >= b.startX - 2 && x <= b.startX + 2.5) || (x >= b.endX - 2.5 && x <= b.endX + 2)) {
          return 0.35;
        }
      }
      return TERRAIN_SAMPLE_STEP;
    };

    let x = clampedStart;
    while (x < endX - 1e-4) {
      rawXs.push(x);
      x += stepAt(x);
    }
    rawXs.push(endX);

    // Pin exact bridge cliff rim vertices so physics lips match planks & renderer 1:1.
    for (const b of nearBridges) {
      if (b.startX >= clampedStart && b.startX <= endX) {
        rawXs.push(b.startX);
        pinnedRims.add(b.startX);
      }
      if (b.endX >= clampedStart && b.endX <= endX) {
        rawXs.push(b.endX);
        pinnedRims.add(b.endX);
      }
    }
    rawXs.sort((a, b) => a - b);

    // Deduplicate consecutive points < 0.025m apart (prevents Box2D ChainShape b2_linearSlop asserts).
    const filteredXs: number[] = [];
    for (const rx of rawXs) {
      if (filteredXs.length === 0) {
        filteredXs.push(rx);
        continue;
      }
      const prev = filteredXs[filteredXs.length - 1];
      if (rx - prev < 0.025) {
        if (pinnedRims.has(rx) && !pinnedRims.has(prev)) {
          filteredXs[filteredXs.length - 1] = rx;
        }
        continue;
      }
      filteredXs.push(rx);
    }

    const vertices = filteredXs.map((vx) => {
      for (const b of nearBridges) {
        if (Math.abs(vx - b.startX) < 1e-6) return new Vec2(b.startX, canvasToPhysicsY(b.startY));
        if (Math.abs(vx - b.endX) < 1e-6) return new Vec2(b.endX, canvasToPhysicsY(b.endY));
      }
      return new Vec2(vx, canvasToPhysicsY(this.terrain.getHeight(vx)));
    });

    if (vertices.length < 2) return;

    const chain = new ChainShape(vertices, false);
    const v0 = vertices[0];
    const v1 = vertices[1];
    const vLast = vertices[vertices.length - 1];
    const vPrevLast = vertices[vertices.length - 2];

    // Clamp ghost vertices out of canyon gaps to prevent sharp downward ghost normals on chunk edges.
    const prevX = clampedStart - TERRAIN_SAMPLE_STEP;
    const prevVec = this.terrain.isGap(prevX)
      ? new Vec2(v0.x - (v1.x - v0.x), v0.y - (v1.y - v0.y))
      : new Vec2(prevX, canvasToPhysicsY(this.terrain.getHeight(prevX)));

    const nextX = endX + TERRAIN_SAMPLE_STEP;
    const nextVec = this.terrain.isGap(nextX)
      ? new Vec2(vLast.x + (vLast.x - vPrevLast.x), vLast.y + (vLast.y - vPrevLast.y))
      : new Vec2(nextX, canvasToPhysicsY(this.terrain.getHeight(nextX)));

    if (Vec2.distanceSquared(prevVec, v0) >= 0.0025) {
      chain.setPrevVertex(prevVec);
    }
    if (Vec2.distanceSquared(nextVec, vLast) >= 0.0025) {
      chain.setNextVertex(nextVec);
    }

    const body = this.world.createBody({ type: 'static' });
    body.createFixture({
      shape: chain,
      friction: clamp(this.friction * 1.15, 0.45, 1.5),
      restitution: 0.04,
      filterCategoryBits: CAT_TERRAIN,
      filterMaskBits: MASK_TERRAIN,
      userData: { kind: 'terrain' } satisfies FixtureTag,
    });

    this.chunks.set(index, { index, body });
  }

  private buildBridge(plan: BridgePlan): void {
    const pStartY = canvasToPhysicsY(plan.startY);
    const pEndY = canvasToPhysicsY(plan.endY);
    const segW = plan.width / plan.plankCount;
    const halfW = segW * 0.54;
    const halfH = 0.14;

    // Anchor posts right at cliff rim so plank TOP aligns flush with ground height.
    const leftAnchor = new Vec2(plan.startX, pStartY - halfH);
    const rightAnchor = new Vec2(plan.endX, pEndY - halfH);

    const leftPost = this.world.createBody({ type: 'static', position: leftAnchor });
    const rightPost = this.world.createBody({ type: 'static', position: rightAnchor });

    const planks: BridgePlank[] = [];
    const joints: RevoluteJoint[] = [];

    const jointWorldY = (t: number): number => {
      const lineY = lerp(pStartY, pEndY, t) - halfH;
      const sagOffset = 4 * t * (1 - t) * plan.sag;
      return lineY - sagOffset;
    };

    for (let i = 0; i < plan.plankCount; i++) {
      const t0 = i / plan.plankCount;
      const t1 = (i + 1) / plan.plankCount;
      const tc = (t0 + t1) * 0.5;
      const x0 = lerp(plan.startX, plan.endX, t0);
      const x1 = lerp(plan.startX, plan.endX, t1);
      const y0 = jointWorldY(t0);
      const y1 = jointWorldY(t1);
      const cx = (x0 + x1) * 0.5;
      const cy = (y0 + y1) * 0.5;
      const angle = Math.atan2(y1 - y0, x1 - x0);

      const body = this.world.createBody({
        type: 'dynamic',
        position: new Vec2(cx, cy),
        angle,
        linearDamping: 1.8,
        angularDamping: 4.5,
        bullet: false,
        allowSleep: true,
      });

      body.createFixture({
        shape: new Box(halfW, halfH),
        density: 2.6,
        friction: clamp(Math.max(1.2, this.friction * 1.35), 1.1, 1.8),
        restitution: 0.02,
        filterCategoryBits: CAT_BRIDGE,
        filterMaskBits: MASK_BRIDGE,
        userData: {
          kind: 'bridge',
          bridgeId: plan.id,
          plankIndex: i,
        } satisfies FixtureTag,
      });

      planks.push({ body, halfW, halfH, restX: cx, restY: jointWorldY(tc) });
    }

    // Link left cliff post -> plank 0
    joints.push(
      this.world.createJoint(
        new RevoluteJoint(
          { collideConnected: false },
          leftPost,
          planks[0].body,
          leftAnchor
        )
      )!
    );

    // Link adjacent planks end-to-end
    for (let i = 0; i < planks.length - 1; i++) {
      const t = (i + 1) / plan.plankCount;
      const anchor = new Vec2(lerp(plan.startX, plan.endX, t), jointWorldY(t));
      joints.push(
        this.world.createJoint(
          new RevoluteJoint(
            { collideConnected: false },
            planks[i].body,
            planks[i + 1].body,
            anchor
          )
        )!
      );
    }

    // Link last plank -> right cliff post
    joints.push(
      this.world.createJoint(
        new RevoluteJoint(
          { collideConnected: false },
          planks[planks.length - 1].body,
          rightPost,
          rightAnchor
        )
      )!
    );

    this.bridges.set(plan.id, { plan, leftPost, rightPost, planks, joints, stress: 0 });
  }

  /**
   * Streams chunks and bridges around `vehicleX`.
   */
  updateStream(vehicleX: number): void {
    const minChunk = Math.floor((vehicleX - UNLOAD_BEHIND) / CHUNK_WIDTH);
    const maxChunk = Math.ceil((vehicleX + LOAD_AHEAD) / CHUNK_WIDTH);

    for (let idx = minChunk; idx <= maxChunk; idx++) {
      if (!this.chunks.has(idx)) {
        this.buildChunk(idx);
      }
    }

    for (const [idx, chunk] of this.chunks.entries()) {
      if (idx < minChunk - 1 || idx > maxChunk + 1) {
        this.world.destroyBody(chunk.body);
        this.chunks.delete(idx);
      }
    }

    if (this.terrain.stage.hasBridges) {
      const bridgePlans = this.terrain.getBridgesInRange(
        vehicleX - BRIDGE_UNLOAD_BEHIND,
        vehicleX + LOAD_AHEAD + 10
      );
      const keepIds = new Set<number>();
      for (const plan of bridgePlans) {
        keepIds.add(plan.id);
        if (!this.bridges.has(plan.id)) {
          this.buildBridge(plan);
        }
      }
      for (const [id, live] of this.bridges.entries()) {
        if (!keepIds.has(id)) {
          this.destroyBridge(live);
          this.bridges.delete(id);
        }
      }
    }
  }

  /**
   * Applies vertical rope-cable restoring forces so dynamic bridge planks sag
   * gracefully under vehicle weight, ripple realistically, and never collapse.
   * Distant settled bridges stay asleep with CCD disabled to save CPU.
   */
  applyBridgeCables(vehicleX = 0): void {
    for (const bridge of this.bridges.values()) {
      const near =
        vehicleX >= bridge.plan.startX - 28 && vehicleX <= bridge.plan.endX + 28;
      let maxDeflection = 0;
      const n = bridge.planks.length;
      let anyMoving = false;
      for (let i = 0; i < n; i++) {
        const plank = bridge.planks[i];
        const pos = plank.body.getPosition();
        const vel = plank.body.getLinearVelocity();
        const dy = plank.restY - pos.y;
        const dx = plank.restX - pos.x;
        const deflection = Math.abs(dy);
        if (deflection > maxDeflection) maxDeflection = deflection;
        if (deflection > 0.025 || Math.abs(dx) > 0.025 || vel.lengthSquared() > 0.008) {
          anyMoving = true;
        }
      }

      const active = near || anyMoving;
      for (let i = 0; i < n; i++) {
        const plank = bridge.planks[i];
        if (plank.body.isBullet() !== near) {
          plank.body.setBullet(near);
        }
        if (!active) continue;

        const pos = plank.body.getPosition();
        const vel = plank.body.getLinearVelocity();
        const mass = Math.max(0.25, plank.body.getMass());

        const dy = plank.restY - pos.y;
        // Progressive cable tension: soft flex under normal load (~0.4-0.8m sag), firm stop against slam.
        const kSoft = dy < 0 ? 80 : 175;
        const extra = dy > 0.62 ? (dy - 0.62) * 480 : 0;
        const forceY = (dy * kSoft + extra - vel.y * 16) * mass;

        // Tiny horizontal tether keeps planks evenly spaced without jitter.
        const dx = plank.restX - pos.x;
        const forceX = (dx * 22 - vel.x * 5) * mass;

        if (Number.isFinite(forceX) && Number.isFinite(forceY)) {
          plank.body.applyForceToCenter(new Vec2(forceX, forceY), near);
        }
      }
      bridge.stress = clamp(maxDeflection / 0.85, 0, 1);
    }
  }

  getBridgeStates(): BridgeState[] {
    const out: BridgeState[] = [];
    for (const live of this.bridges.values()) {
      out.push({
        id: live.plan.id,
        startX: live.plan.startX,
        startY: live.plan.startY,
        endX: live.plan.endX,
        endY: live.plan.endY,
        postHeight: live.plan.postHeight,
        stress: live.stress,
        planks: live.planks.map((p) => {
          const pos = p.body.getPosition();
          return {
            x: pos.x,
            y: physicsToCanvasY(pos.y),
            angle: physicsToCanvasAngle(p.body.getAngle()),
            halfW: p.halfW,
            halfH: p.halfH,
          };
        }),
      });
    }
    return out;
  }

  getMaxBridgeStress(activeIds: Set<number>): number {
    let max = 0;
    for (const id of activeIds) {
      const b = this.bridges.get(id);
      if (b && b.stress > max) max = b.stress;
    }
    return max;
  }

  getLoadedBridgeCount(): number {
    return this.bridges.size;
  }
}
