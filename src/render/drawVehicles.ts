import type {
  DriverSkinDef,
  DriverSkinId,
  PaintId,
  PaintItemDef,
  PetId,
  StagePalette,
  VehicleId,
  VehicleRenderState,
  WheelRenderState,
} from '../core/types';
import { DRIVER_SKINS_BY_ID, PAINTS_BY_ID } from '../data/customization';
import { VEHICLES_BY_ID } from '../data/vehicles';
import {
  drawCoilSpring,
  INK,
  lerp,
  roundRectPath,
  shadeColor,
} from './canvasUtils';

/**
 * Draws the articulated vehicle rig (suspension springs, spinning tires,
 * Nitro flame, Parachute canopy, driver torso/head/skin, riding pet, chassis,
 * and Verlet whip antenna) in WORLD space (meters, +Y down, clockwise angle).
 */
export function drawVehicle(ctx: CanvasRenderingContext2D, v: VehicleRenderState, time = 0): void {
  const def = VEHICLES_BY_ID[v.id];
  const paint: PaintItemDef = PAINTS_BY_ID[v.paint] ?? PAINTS_BY_ID.classic_red;
  const driver: DriverSkinDef = DRIVER_SKINS_BY_ID[v.driverSkin] ?? DRIVER_SKINS_BY_ID.newton_bill;
  const halfBase = def.physics.wheelBase * 0.5;

  // Honor factory look ONLY when uncustomized on default selection; explicit Classic Red / Newton Bill always win!
  const factoryPaint =
    !v.paintCustomized && v.paint === 'classic_red' ? def.factoryLook?.paint : undefined;
  const effectivePaint: PaintItemDef = factoryPaint
    ? {
        ...paint,
        primary: factoryPaint.primary,
        secondary: factoryPaint.secondary,
        accent: factoryPaint.accent,
        stripe: factoryPaint.stripe,
      }
    : paint;
  const effectiveHatStyle: DriverSkinDef['hatStyle'] =
    !v.driverCustomized && v.driverSkin === 'newton_bill' && def.factoryLook?.driverHatStyle
      ? def.factoryLook.driverHatStyle
      : driver.hatStyle;

  // Chassis world-space anchor converter
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const toWorld = (lx: number, ly: number) => ({
    x: v.x + lx * cos - ly * sin,
    y: v.y + lx * sin + ly * cos,
  });

  // 1. Parachute canopy above vehicle (when booster slows descent)
  if (v.parachuteActive) {
    drawParachute(ctx, v.x, v.y, v.angle, time);
  }

  // 2. Whip antenna chain drawn behind chassis in world coordinates
  if (def.physics.hasAntenna && v.antennaNodes.length >= 2) {
    drawAntenna(ctx, v.antennaNodes);
  }

  // 3. Suspension struts connecting chassis mounts to real physics wheel hubs
  const rearMount = toWorld(-halfBase * 0.92, v.id === 'motocross_bike' ? -0.18 : 0.12);
  const frontMount = toWorld(halfBase * 0.92, v.id === 'motocross_bike' ? -0.45 : 0.12);
  if (v.id === 'motocross_bike') {
    drawBikeFork(ctx, rearMount.x, rearMount.y, v.rearWheel.x, v.rearWheel.y, '#46505c');
    drawBikeFork(ctx, frontMount.x, frontMount.y, v.frontWheel.x, v.frontWheel.y, '#b8c4d0');
  } else {
    const springCol = v.id === 'super_hill_climber' ? '#f03e32' : v.id === 'automobile' ? '#c9a33d' : '#d8dee6';
    drawCoilSpring(ctx, rearMount.x, rearMount.y, v.rearWheel.x, v.rearWheel.y, 4, 0.12, springCol, INK, 0.068);
    drawCoilSpring(ctx, frontMount.x, frontMount.y, v.frontWheel.x, v.frontWheel.y, 4, 0.12, springCol, INK, 0.068);
  }

  // 4. Nitro jet flame shooting from tailpipe
  if (v.nitroActive) {
    const exhaust = toWorld(-def.physics.chassisHalfW * 0.95, 0.24);
    drawNitroFlame(ctx, exhaust.x, exhaust.y, v.angle, time);
  }

  // 5. Rear/front wheels behind/on fenders
  drawWheel(ctx, v.rearWheel, v.id);
  drawWheel(ctx, v.frontWheel, v.id);

  // 6. Vehicle interior / driver torso (drawn BEFORE outer side panel so driver sits INSIDE cockpit!)
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.angle);

  if (v.id === 'hill_climber' || v.id === 'super_hill_climber') {
    drawJeepBackInterior(ctx, v.id, effectivePaint);
    if (v.pet !== 'none') {
      drawPet(ctx, v.pet, def.physics.petOffsetX, def.physics.petOffsetY + v.petBob, v.petAngle, 0.92, time);
    }
    drawDriverTorso(ctx, driver, -0.26, -0.44, 0.56, -0.34, v.id);
  } else if (v.id === 'automobile') {
    drawAutomobileCanopyAndSeat(ctx, effectivePaint);
    if (v.pet !== 'none') {
      // Place pet cleanly on the rear carriage deck behind the driver (avoids blocking steering arm/face)
      const petX = def.physics.petOffsetX > 0.2 ? -0.94 : def.physics.petOffsetX;
      const petY = def.physics.petOffsetX > 0.2 ? -0.6 : def.physics.petOffsetY;
      drawPet(ctx, v.pet, petX, petY + v.petBob, v.petAngle, 0.85, time);
    }
    drawDriverTorso(ctx, driver, -0.26, -0.66, 0.58, -0.48, v.id);
  } else {
    // Motocross bike draws chassis first, then rider & pet on top of seat!
    drawMotocrossChassis(ctx, effectivePaint);
    if (v.pet !== 'none') {
      drawPet(ctx, v.pet, def.physics.petOffsetX, def.physics.petOffsetY - 0.14 + v.petBob, v.petAngle, 0.82, time);
    }
    drawDriverTorso(ctx, driver, -0.14, -0.42, 0.54, -0.58, v.id);
  }
  ctx.restore();

  // 7. Bobbing driver head drawn in exact world coordinates from spring-damped RevoluteJoint
  drawDriverHead(
    ctx,
    v.head.x,
    v.head.y,
    v.head.angle,
    Math.max(0.32, v.head.radius),
    driver,
    effectiveHatStyle,
    v.head.snapped
  );

  // 8. Outer chassis body overlapping lower torso & cockpit rim cleanly
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.angle);
  if (v.id === 'hill_climber') {
    drawHillClimberOuterBody(ctx, effectivePaint);
  } else if (v.id === 'super_hill_climber') {
    drawSuperHillClimberOuterBody(ctx, effectivePaint);
  } else if (v.id === 'automobile') {
    drawAutomobileOuterBody(ctx, effectivePaint);
  }
  ctx.restore();
}

function drawAntenna(ctx: CanvasRenderingContext2D, nodes: Array<{ x: number; y: number }>): void {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.075;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length; i++) {
    ctx.lineTo(nodes[i].x, nodes[i].y);
  }
  ctx.stroke();

  // Tiny tip cap
  const tip = nodes[nodes.length - 1];
  ctx.fillStyle = '#24292e';
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBikeFork(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.19;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawParachute(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  _carAngle: number,
  time: number
): void {
  const sway = Math.sin(time * 4.5) * 0.12;
  ctx.save();
  ctx.translate(cx, cy - 0.5);
  ctx.rotate(sway);

  // Suspension cords
  ctx.strokeStyle = '#333b44';
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.moveTo(-0.4, 0.1);
  ctx.lineTo(-1.85, -2.25);
  ctx.moveTo(-0.15, 0.1);
  ctx.lineTo(-0.6, -2.42);
  ctx.moveTo(0.15, 0.1);
  ctx.lineTo(0.6, -2.42);
  ctx.moveTo(0.4, 0.1);
  ctx.lineTo(1.85, -2.25);
  ctx.stroke();

  // Canopy dome
  ctx.beginPath();
  ctx.arc(0, -2.2, 1.95, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#f55536';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.08;
  ctx.stroke();

  // Center white stripe
  ctx.beginPath();
  ctx.moveTo(-0.68, -2.2);
  ctx.quadraticCurveTo(-0.5, -4.05, 0, -4.15);
  ctx.quadraticCurveTo(0.5, -4.05, 0.68, -2.2);
  ctx.closePath();
  ctx.fillStyle = '#f7f9fc';
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawNitroFlame(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  angle: number,
  time: number
): void {
  const flicker = 0.85 + 0.35 * Math.sin(time * 48);
  const len = 1.65 * flicker;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(angle);

  // Outer electric blue cone
  ctx.fillStyle = 'rgba(0, 175, 255, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, -0.22);
  ctx.lineTo(-len * 1.15, 0);
  ctx.lineTo(0, 0.22);
  ctx.closePath();
  ctx.fill();

  // Mid bright cyan jet
  ctx.fillStyle = '#5cf2ff';
  ctx.beginPath();
  ctx.moveTo(0, -0.14);
  ctx.lineTo(-len * 0.82, Math.sin(time * 60) * 0.05);
  ctx.lineTo(0, 0.14);
  ctx.closePath();
  ctx.fill();

  // White hot core
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -0.07);
  ctx.lineTo(-len * 0.42, 0);
  ctx.lineTo(0, 0.07);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Draws spinning vehicle-specific tires (spoked Jeep, knobby Super HC, dirt bike, tall vintage brass). */
function drawWheel(ctx: CanvasRenderingContext2D, wheel: WheelRenderState, vehicleId: VehicleId): void {
  const r = wheel.radius;
  ctx.save();
  ctx.translate(wheel.x, wheel.y);
  ctx.rotate(wheel.angle);

  if (vehicleId === 'super_hill_climber' || vehicleId === 'motocross_bike') {
    // Deep knobby rubber tread lugs around perimeter
    const lugCount = vehicleId === 'motocross_bike' ? 14 : 12;
    ctx.fillStyle = '#1b1d20';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.04;
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(-r * 0.12, -r * 1.07, r * 0.24, r * 0.18);
      ctx.restore();
    }
  }

  // Outer rubber tire
  ctx.fillStyle = '#2a2e33';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(0.055, r * 0.1);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (vehicleId === 'hill_climber') {
    // Iconic HCR classic grey tire sidewall + white/silver rim + dark crosshair spokes!
    ctx.strokeStyle = '#6f747a';
    ctx.lineWidth = r * 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#d7dde3';
    ctx.strokeStyle = INK;
    ctx.lineWidth = r * 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Signature dark cross spokes
    ctx.fillStyle = '#202428';
    ctx.fillRect(-r * 0.44, -r * 0.09, r * 0.88, r * 0.18);
    ctx.fillRect(-r * 0.09, -r * 0.44, r * 0.18, r * 0.88);

    ctx.fillStyle = '#edf1f5';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (vehicleId === 'super_hill_climber') {
    // Rugged gunmetal beadlock rim
    ctx.fillStyle = '#474f58';
    ctx.strokeStyle = INK;
    ctx.lineWidth = r * 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Six bolts/spokes
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.fillStyle = '#b9c4cf';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.03;
      ctx.stroke();
    }

    ctx.fillStyle = '#22262b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (vehicleId === 'motocross_bike') {
    // Hollow spoked dirt bike wheel with silver rim ring
    ctx.fillStyle = '#d4dce6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = r * 0.07;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#20262e';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
    ctx.fill();

    // Thin wire spokes (clear visual spin!)
    ctx.strokeStyle = '#c8d2de';
    ctx.lineWidth = r * 0.045;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
      ctx.stroke();
    }

    // Disc brake hub
    ctx.fillStyle = '#8b95a3';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = r * 0.05;
    ctx.stroke();
  } else {
    // Vintage Automobile tall thin brass-spoked carriage wheel
    ctx.fillStyle = '#181c20';
    ctx.strokeStyle = '#c9a33d';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#d9b54f';
    ctx.lineWidth = r * 0.06;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
      ctx.stroke();
    }

    ctx.fillStyle = '#e6c660';
    ctx.strokeStyle = INK;
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawJeepBackInterior(ctx: CanvasRenderingContext2D, id: VehicleId, paint: PaintItemDef): void {
  const isSuper = id === 'super_hill_climber';
  ctx.save();
  // Dark interior seat cavity
  ctx.fillStyle = '#252122';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.065;
  ctx.fillRect(-1.12, -0.35, 1.45, 0.55);

  // Rear luggage rack bar (Hill Climber) or heavy tubular roll cage (Super HC!)
  if (isSuper) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.21;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.38, -0.45);
    ctx.lineTo(-0.98, -1.55);
    ctx.lineTo(0.42, -1.48);
    ctx.lineTo(0.84, -0.45);
    ctx.stroke();

    ctx.strokeStyle = '#5c6470';
    ctx.lineWidth = 0.11;
    ctx.stroke();

    // Diagonal brace bar
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.16;
    ctx.beginPath();
    ctx.moveTo(-1.15, -0.5);
    ctx.lineTo(-0.36, -1.51);
    ctx.stroke();
    ctx.strokeStyle = '#6c7582';
    ctx.lineWidth = 0.08;
    ctx.stroke();

    // Mounted roof fog lights
    ctx.fillStyle = '#ffd94a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.arc(0.32, -1.58, 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Classic rear rack bar on Hill Climber
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.46, -0.48);
    ctx.lineTo(-0.82, -0.48);
    ctx.stroke();
    ctx.strokeStyle = shadeColor(paint.secondary, -0.2);
    ctx.lineWidth = 0.06;
    ctx.stroke();

    // Steering wheel column visible behind driver
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.moveTo(0.64, -0.15);
    ctx.lineTo(0.42, -0.62);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHillClimberOuterBody(ctx: CanvasRenderingContext2D, paint: PaintItemDef): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Classic boxy red Jeep side profile faithful to 05_play_fuel_coins.jpg
  const grad = ctx.createLinearGradient(0, -0.5, 0, 0.56);
  grad.addColorStop(0, shadeColor(paint.primary, 0.16));
  grad.addColorStop(0.48, paint.primary);
  grad.addColorStop(1, paint.secondary);

  ctx.beginPath();
  ctx.moveTo(-1.46, 0.36);
  ctx.lineTo(-1.54, -0.18);
  ctx.quadraticCurveTo(-1.52, -0.42, -1.28, -0.42);
  ctx.lineTo(-0.78, -0.42);
  ctx.lineTo(-0.72, -0.12); // Cockpit dip
  ctx.lineTo(0.56, -0.12);
  ctx.lineTo(0.66, -0.44);
  ctx.lineTo(1.18, -0.38);
  ctx.quadraticCurveTo(1.52, -0.32, 1.54, 0.02);
  ctx.lineTo(1.54, 0.38);
  ctx.lineTo(1.42, 0.44);
  ctx.lineTo(0.62, 0.44);
  ctx.lineTo(-0.62, 0.44);
  ctx.lineTo(-1.46, 0.36);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.085;
  ctx.stroke();

  // Subtle racing highlight stripe along top shoulder
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(-1.38, -0.34);
  ctx.lineTo(-0.84, -0.34);
  ctx.lineTo(-0.8, -0.22);
  ctx.lineTo(-1.4, -0.22);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0.7, -0.35);
  ctx.lineTo(1.24, -0.3);
  ctx.lineTo(1.28, -0.18);
  ctx.lineTo(0.66, -0.22);
  ctx.closePath();
  ctx.fill();

  // Sloped windshield frame
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.16;
  ctx.beginPath();
  ctx.moveTo(0.62, -0.36);
  ctx.lineTo(0.32, -0.84);
  ctx.stroke();
  ctx.strokeStyle = paint.primary;
  ctx.lineWidth = 0.08;
  ctx.stroke();

  // Dark door outline seam & handle
  ctx.strokeStyle = 'rgba(20, 12, 12, 0.52)';
  ctx.lineWidth = 0.045;
  roundRectPath(ctx, -0.62, -0.06, 1.12, 0.44, 0.08);
  ctx.stroke();
  ctx.fillStyle = '#25282c';
  ctx.fillRect(-0.5, 0.04, 0.22, 0.07);

  // Dark front bumper + grille + headlight
  ctx.fillStyle = '#202429';
  roundRectPath(ctx, 1.44, -0.24, 0.16, 0.58, 0.05);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.05;
  ctx.stroke();

  // Wheel arch shadows
  ctx.strokeStyle = '#1b1d1f';
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  ctx.arc(-1.12, 0.52, 0.62, Math.PI * 1.08, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1.12, 0.52, 0.62, Math.PI * 1.1, Math.PI * 1.92);
  ctx.stroke();

  ctx.restore();
}

function drawSuperHillClimberOuterBody(ctx: CanvasRenderingContext2D, paint: PaintItemDef): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const grad = ctx.createLinearGradient(0, -0.58, 0, 0.52);
  grad.addColorStop(0, shadeColor(paint.primary, 0.14));
  grad.addColorStop(0.5, paint.primary);
  grad.addColorStop(1, paint.secondary);

  ctx.beginPath();
  ctx.moveTo(-1.66, 0.38);
  ctx.lineTo(-1.72, -0.28);
  ctx.quadraticCurveTo(-1.7, -0.5, -1.46, -0.5);
  ctx.lineTo(-0.88, -0.5);
  ctx.lineTo(-0.78, -0.14);
  ctx.lineTo(0.62, -0.14);
  ctx.lineTo(0.76, -0.5);
  ctx.lineTo(1.38, -0.44);
  ctx.quadraticCurveTo(1.68, -0.38, 1.72, 0.0);
  ctx.lineTo(1.72, 0.42);
  ctx.lineTo(-1.66, 0.38);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.09;
  ctx.stroke();

  // Accent stripe along rugged body side
  ctx.fillStyle = '#252930';
  ctx.fillRect(-1.64, 0.08, 3.28, 0.17);
  ctx.fillStyle = paint.stripe;
  ctx.fillRect(-1.62, 0.03, 3.24, 0.06);

  // Heavy flared fender arches with crisp outer INK stroke
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-1.26, 0.62, 0.72, Math.PI * 1.08, Math.PI * 1.88);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.25;
  ctx.stroke();
  ctx.strokeStyle = '#262b33';
  ctx.lineWidth = 0.14;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(1.26, 0.62, 0.72, Math.PI * 1.12, Math.PI * 1.92);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.25;
  ctx.stroke();
  ctx.strokeStyle = '#262b33';
  ctx.lineWidth = 0.14;
  ctx.stroke();

  // Front steel bull-bar bumper
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.18;
  ctx.beginPath();
  ctx.moveTo(1.68, 0.32);
  ctx.lineTo(1.88, 0.24);
  ctx.lineTo(1.82, -0.26);
  ctx.lineTo(1.56, -0.36);
  ctx.stroke();
  ctx.strokeStyle = '#4f5761';
  ctx.lineWidth = 0.08;
  ctx.stroke();

  // Windshield strut
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.16;
  ctx.beginPath();
  ctx.moveTo(0.76, -0.44);
  ctx.lineTo(0.42, -1.48);
  ctx.stroke();
  ctx.strokeStyle = '#5c6470';
  ctx.lineWidth = 0.08;
  ctx.stroke();

  ctx.restore();
}

function drawMotocrossChassis(ctx: CanvasRenderingContext2D, paint: PaintItemDef): void {
  // effectivePaint already applies factory sky-blue when uncustomized, or exact selected paint
  const bodyCol = paint.primary;
  const darkCol = shadeColor(bodyCol, -0.28);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Angled chrome exhaust pipe
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.22;
  ctx.beginPath();
  ctx.moveTo(-0.3, 0.12);
  ctx.lineTo(-1.12, -0.3);
  ctx.stroke();
  ctx.strokeStyle = '#c2ccd6';
  ctx.lineWidth = 0.11;
  ctx.stroke();

  // Engine crank block
  ctx.fillStyle = '#3b424d';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.065;
  roundRectPath(ctx, -0.36, -0.05, 0.72, 0.48, 0.12);
  ctx.fill();
  ctx.stroke();

  // Sculpted tank + swept tail & front dirt-bike fenders
  ctx.fillStyle = bodyCol;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.075;
  ctx.beginPath();
  ctx.moveTo(-1.38, -0.44); // Rear fender tip
  ctx.lineTo(-0.7, -0.36);
  ctx.lineTo(-0.18, -0.26);
  ctx.lineTo(0.42, -0.58); // Tank crest
  ctx.lineTo(0.76, -0.44);
  ctx.lineTo(1.24, -0.26); // Front fender peak
  ctx.quadraticCurveTo(1.38, -0.18, 1.32, -0.1);
  ctx.lineTo(0.68, -0.18);
  ctx.lineTo(0.44, -0.05);
  ctx.lineTo(-0.22, -0.05);
  ctx.lineTo(-0.62, -0.18);
  ctx.lineTo(-1.38, -0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark seat saddle
  ctx.fillStyle = '#1e2228';
  ctx.beginPath();
  ctx.moveTo(-0.74, -0.38);
  ctx.lineTo(-0.08, -0.28);
  ctx.lineTo(0.28, -0.54);
  ctx.lineTo(0.14, -0.62);
  ctx.lineTo(-0.62, -0.48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Shaded tank trim
  ctx.fillStyle = darkCol;
  ctx.beginPath();
  ctx.moveTo(0.24, -0.42);
  ctx.lineTo(0.66, -0.34);
  ctx.lineTo(0.54, -0.18);
  ctx.lineTo(0.18, -0.26);
  ctx.closePath();
  ctx.fill();

  // Handlebar riser
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.moveTo(0.66, -0.46);
  ctx.lineTo(0.56, -0.78);
  ctx.stroke();
  ctx.strokeStyle = '#cbd4df';
  ctx.lineWidth = 0.06;
  ctx.stroke();

  ctx.restore();
}

function drawAutomobileCanopyAndSeat(ctx: CanvasRenderingContext2D, paint: PaintItemDef): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Curved vintage canopy strut & arched dark canvas roof matching 18_automobile_menu.jpg!
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.13;
  ctx.beginPath();
  ctx.moveTo(-0.72, -0.28);
  ctx.quadraticCurveTo(-0.96, -1.85, -0.36, -2.08);
  ctx.stroke();

  ctx.fillStyle = '#1d2024';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.075;
  ctx.beginPath();
  ctx.moveTo(-0.82, -2.08);
  ctx.quadraticCurveTo(0.0, -2.28, 0.78, -1.98);
  ctx.lineTo(0.7, -1.86);
  ctx.quadraticCurveTo(-0.02, -2.02, -0.74, -1.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Leather backrest
  ctx.fillStyle = '#4f2c1a';
  roundRectPath(ctx, -0.68, -0.82, 0.34, 0.62, 0.12);
  ctx.fill();
  ctx.stroke();

  // Brass steering column
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.11;
  ctx.beginPath();
  ctx.moveTo(0.76, -0.14);
  ctx.lineTo(0.52, -0.68);
  ctx.stroke();
  ctx.strokeStyle = paint.accent;
  ctx.lineWidth = 0.05;
  ctx.stroke();

  ctx.restore();
}

function drawAutomobileOuterBody(ctx: CanvasRenderingContext2D, paint: PaintItemDef): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const grad = ctx.createLinearGradient(0, -0.5, 0, 0.56);
  grad.addColorStop(0, shadeColor(paint.primary, 0.2));
  grad.addColorStop(0.55, paint.primary);
  grad.addColorStop(1, paint.secondary);

  // Tall vintage sculpted carriage tub + curved brass fenders
  ctx.beginPath();
  ctx.moveTo(-1.38, 0.26);
  ctx.lineTo(-1.14, -0.45);
  ctx.lineTo(-0.56, -0.45);
  ctx.lineTo(-0.46, -0.04);
  ctx.lineTo(0.6, -0.04);
  ctx.lineTo(0.82, -0.44);
  ctx.lineTo(1.36, -0.32);
  ctx.lineTo(1.48, 0.28);
  ctx.lineTo(0.78, 0.42);
  ctx.lineTo(-0.78, 0.42);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.085;
  ctx.stroke();

  // Gold filigree trim line
  ctx.strokeStyle = paint.stripe;
  ctx.lineWidth = 0.06;
  ctx.strokeRect(-0.98, -0.32, 0.34, 0.56);
  ctx.strokeRect(0.86, -0.22, 0.42, 0.44);

  // Iconic brass headlamp on front nose
  ctx.fillStyle = '#e5bc44';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.arc(1.44, -0.32, 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff9c4';
  ctx.beginPath();
  ctx.arc(1.52, -0.32, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Vintage sweeping fenders
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.15;
  ctx.beginPath();
  ctx.arc(-1.28, 0.64, 0.72, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1.28, 0.64, 0.72, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.strokeStyle = '#1d2226';
  ctx.lineWidth = 0.075;
  ctx.beginPath();
  ctx.arc(-1.28, 0.64, 0.72, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1.28, 0.64, 0.72, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  ctx.restore();
}

function drawDriverTorso(
  ctx: CanvasRenderingContext2D,
  driver: DriverSkinDef,
  tx: number,
  ty: number,
  handX: number,
  handY: number,
  vehicleId: VehicleId
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Riding legs on Motocross Bike
  if (vehicleId === 'motocross_bike') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(tx - 0.1, ty + 0.18);
    ctx.lineTo(tx + 0.32, ty + 0.36);
    ctx.lineTo(tx + 0.18, ty + 0.76);
    ctx.stroke();
    ctx.strokeStyle = '#3f6c8a';
    ctx.lineWidth = 0.19;
    ctx.stroke();

    // Boot
    ctx.fillStyle = '#25292e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.05;
    roundRectPath(ctx, tx + 0.08, ty + 0.7, 0.28, 0.15, 0.06);
    ctx.fill();
    ctx.stroke();
  }

  // Torso jacket/shirt
  ctx.fillStyle = driver.shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.068;
  roundRectPath(ctx, tx - 0.22, ty - 0.42, 0.44, 0.66, 0.16);
  ctx.fill();
  ctx.stroke();

  // Reaching arm gripping steering wheel / handlebars
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.22;
  ctx.beginPath();
  ctx.moveTo(tx + 0.04, ty - 0.18);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.strokeStyle = driver.shirtColor;
  ctx.lineWidth = 0.13;
  ctx.stroke();

  // Hand
  ctx.fillStyle = '#f2be98';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.arc(handX, handY, 0.095, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawDriverHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  radius: number,
  driver: DriverSkinDef,
  hatStyle: DriverSkinDef['hatStyle'],
  snapped: boolean
): void {
  const r = radius;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + (snapped ? 0.48 : 0));

  // Skin head + signature big cartoon nose profile facing RIGHT
  ctx.fillStyle = '#f0bc96';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(0.05, r * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute protruding nose facing right
  ctx.beginPath();
  ctx.arc(r * 0.82, r * 0.06, r * 0.23, -Math.PI * 0.55, Math.PI * 0.65);
  ctx.fillStyle = '#f0bc96';
  ctx.fill();
  ctx.stroke();

  // Fluffy light brown hair behind cap/ear (matches Newton Bill in 05_play_fuel_coins.jpg)
  if (hatStyle === 'cap' || hatStyle === 'top_hat') {
    ctx.fillStyle = '#9c7862';
    ctx.beginPath();
    ctx.arc(-r * 0.48, r * 0.05, r * 0.42, Math.PI * 0.5, Math.PI * 1.65);
    ctx.fill();
    ctx.stroke();
  }

  // Ear
  ctx.fillStyle = '#e5aa84';
  ctx.beginPath();
  ctx.arc(-r * 0.28, r * 0.12, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eye (or X when snapped!)
  if (snapped) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = r * 0.12;
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.26);
    ctx.lineTo(r * 0.56, 0.0);
    ctx.moveTo(r * 0.56, -r * 0.26);
    ctx.lineTo(r * 0.28, 0.0);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.42, -r * 0.14, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(r * 0.48, -r * 0.14, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth / Mustache for Top Hat gentleman
  if (hatStyle === 'top_hat') {
    ctx.fillStyle = '#5c3c24';
    ctx.beginPath();
    ctx.ellipse(r * 0.56, r * 0.34, r * 0.34, r * 0.14, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#6b3e26';
    ctx.lineWidth = r * 0.09;
    ctx.beginPath();
    ctx.moveTo(r * 0.32, r * 0.38);
    ctx.quadraticCurveTo(r * 0.54, snapped ? r * 0.25 : r * 0.48, r * 0.68, r * 0.36);
    ctx.stroke();
  }

  // Headgear per skin!
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(0.048, r * 0.13);
  if (hatStyle === 'cap') {
    // Classic backward/angled red cap matching 05_play_fuel_coins.jpg
    ctx.fillStyle = driver.hatColor;
    ctx.beginPath();
    ctx.arc(-r * 0.05, -r * 0.24, r * 0.86, Math.PI * 0.96, Math.PI * 1.98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Forward/bill rim highlight
    ctx.fillStyle = shadeColor(driver.hatColor, -0.18);
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, -r * 0.24);
    ctx.quadraticCurveTo(-r * 1.18, -r * 0.16, -r * 1.05, r * 0.04);
    ctx.lineTo(-r * 0.4, -r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hatStyle === 'helmet') {
    ctx.fillStyle = driver.hatColor;
    ctx.beginPath();
    ctx.arc(-r * 0.05, -r * 0.08, r * 1.02, Math.PI * 0.65, Math.PI * 1.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tinted visor
    ctx.fillStyle = driver.visorColor ?? '#253140';
    roundRectPath(ctx, r * 0.12, -r * 0.52, r * 0.84, r * 0.42, r * 0.18);
    ctx.fill();
    ctx.stroke();
  } else if (hatStyle === 'top_hat') {
    ctx.fillStyle = '#1d2026';
    // Brim
    roundRectPath(ctx, -r * 0.96, -r * 0.56, r * 1.88, r * 0.22, r * 0.08);
    ctx.fill();
    ctx.stroke();
    // Tall crown
    roundRectPath(ctx, -r * 0.62, -r * 1.66, r * 1.24, r * 1.18, r * 0.08);
    ctx.fill();
    ctx.stroke();
    // Band
    ctx.fillStyle = '#b52e2e';
    ctx.fillRect(-r * 0.6, -r * 0.78, r * 1.2, r * 0.22);
  } else if (hatStyle === 'parka') {
    ctx.fillStyle = driver.hatColor;
    ctx.beginPath();
    ctx.arc(-r * 0.06, -r * 0.06, r * 1.06, Math.PI * 0.55, Math.PI * 1.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Fluffy white fur hood trim
    ctx.strokeStyle = '#f2f7fc';
    ctx.lineWidth = r * 0.28;
    ctx.beginPath();
    ctx.arc(r * 0.02, -r * 0.02, r * 0.86, -Math.PI * 0.55, Math.PI * 0.52);
    ctx.stroke();
  } else if (hatStyle === 'space') {
    // Spherical lunar flight helmet + gold visor
    ctx.fillStyle = '#f2f7fc';
    ctx.beginPath();
    ctx.arc(0, -r * 0.05, r * 1.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = driver.visorColor ?? '#f5a623';
    ctx.beginPath();
    ctx.ellipse(r * 0.34, -r * 0.08, r * 0.62, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.beginPath();
    ctx.ellipse(r * 0.2, -r * 0.32, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Draws all 5 riding Pets faithful to 23_custom_gauges.jpg! */
export function drawPet(
  ctx: CanvasRenderingContext2D,
  pet: PetId,
  x: number,
  y: number,
  angle: number,
  scale = 1,
  time = 0
): void {
  if (pet === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.055;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (pet === 'dog') {
    // Wagging tail
    const wag = Math.sin(time * 12) * 0.3;
    ctx.beginPath();
    ctx.moveTo(-0.22, 0.02);
    ctx.lineTo(-0.42, -0.22 + wag * 0.2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.12;
    ctx.stroke();
    ctx.strokeStyle = '#9b6030';
    ctx.lineWidth = 0.06;
    ctx.stroke();

    ctx.lineWidth = 0.055;
    ctx.strokeStyle = INK;
    // White chest + brown body
    ctx.fillStyle = '#c98847';
    ctx.beginPath();
    ctx.ellipse(-0.04, 0.08, 0.24, 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = '#c98847';
    ctx.beginPath();
    ctx.arc(0.12, -0.18, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // White snout
    ctx.fillStyle = '#f7ead6';
    ctx.beginPath();
    ctx.ellipse(0.28, -0.13, 0.12, 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Floppy beagle ear
    ctx.fillStyle = '#6f421d';
    ctx.beginPath();
    ctx.ellipse(0.0, -0.13, 0.09, 0.18, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Nose & eye
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0.37, -0.16, 0.045, 0, Math.PI * 2);
    ctx.arc(0.18, -0.22, 0.036, 0, Math.PI * 2);
    ctx.fill();
  } else if (pet === 'squirrel') {
    // Big fluffy curled tail
    ctx.fillStyle = '#b55f2d';
    ctx.beginPath();
    ctx.moveTo(-0.14, 0.14);
    ctx.bezierCurveTo(-0.56, 0.12, -0.58, -0.52, -0.18, -0.44);
    ctx.quadraticCurveTo(-0.34, -0.16, -0.14, 0.14);
    ctx.fill();
    ctx.stroke();
    // Body
    ctx.fillStyle = '#c86f38';
    ctx.beginPath();
    ctx.ellipse(0.02, 0.06, 0.18, 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#edd0ac';
    ctx.beginPath();
    ctx.ellipse(0.12, 0.08, 0.09, 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head & pointed ears
    ctx.fillStyle = '#c86f38';
    ctx.beginPath();
    ctx.arc(0.08, -0.18, 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.02, -0.3);
    ctx.lineTo(-0.06, -0.46);
    ctx.lineTo(0.06, -0.33);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0.16, -0.2, 0.035, 0, Math.PI * 2);
    ctx.fill();
  } else if (pet === 'black_cat' || pet === 'tabby_cat') {
    const isTabby = pet === 'tabby_cat';
    const base = isTabby ? '#df8a38' : '#23262e';
    const eyeCol = isTabby ? '#2b241c' : '#b2f238';
    // Curled tail
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.11;
    ctx.beginPath();
    ctx.moveTo(-0.18, 0.1);
    ctx.quadraticCurveTo(-0.42, -0.05, -0.34, -0.32);
    ctx.stroke();
    ctx.strokeStyle = base;
    ctx.lineWidth = 0.055;
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.055;
    // Body
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.ellipse(-0.02, 0.08, 0.21, 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(0.1, -0.17, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Cat ears
    ctx.beginPath();
    ctx.moveTo(-0.04, -0.28);
    ctx.lineTo(-0.02, -0.48);
    ctx.lineTo(0.08, -0.34);
    ctx.moveTo(0.12, -0.33);
    ctx.lineTo(0.24, -0.46);
    ctx.lineTo(0.26, -0.26);
    ctx.fill();
    ctx.stroke();
    if (isTabby) {
      ctx.strokeStyle = '#8b4616';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.moveTo(-0.14, 0.02);
      ctx.lineTo(-0.04, 0.08);
      ctx.moveTo(-0.14, 0.14);
      ctx.lineTo(-0.02, 0.18);
      ctx.stroke();
    }
    ctx.fillStyle = eyeCol;
    ctx.beginPath();
    ctx.arc(0.18, -0.2, 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else if (pet === 'rubber_duck') {
    // Classic bright yellow rubber duck matching 23_custom_gauges.jpg!
    ctx.fillStyle = '#ffd524';
    ctx.beginPath();
    ctx.ellipse(-0.02, 0.1, 0.24, 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tail flick
    ctx.beginPath();
    ctx.moveTo(-0.2, 0.04);
    ctx.lineTo(-0.34, -0.12);
    ctx.lineTo(-0.12, -0.02);
    ctx.fill();
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(0.12, -0.14, 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Wing curve
    ctx.strokeStyle = '#c98e06';
    ctx.beginPath();
    ctx.arc(-0.02, 0.12, 0.12, 0.2, Math.PI * 0.9);
    ctx.stroke();
    // Orange bill
    ctx.fillStyle = '#f27816';
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.ellipse(0.32, -0.12, 0.11, 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Eye
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0.18, -0.19, 0.036, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export interface VehiclePreviewOptions {
  vehicleId: VehicleId;
  paint?: PaintId;
  paintCustomized?: boolean;
  driverSkin?: DriverSkinId;
  driverCustomized?: boolean;
  pet?: PetId;
  time?: number;
  background?: 'countryside' | 'garage' | 'transparent';
  bounce?: boolean;
  scale?: number;
  palette?: StagePalette;
}

/**
 * Renders a crisp live preview of any vehicle (with custom paint, driver skin, pet,
 * idle engine bob & gentle antenna sway) onto a mini or Customize canvas!
 */
export function drawVehiclePreview(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: VehiclePreviewOptions
): void {
  const time = opts.time ?? 0;
  const def = VEHICLES_BY_ID[opts.vehicleId];
  const bg = opts.background ?? 'transparent';
  const pal = opts.palette;
  const bounceY = opts.bounce ? Math.sin(time * 3.8) * 0.045 : 0;
  const tilt = opts.bounce ? Math.sin(time * 2.1) * 0.018 : 0;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (bg === 'countryside') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, pal?.skyTop ?? '#72e3ff');
    sky.addColorStop(0.8, pal?.skyBottom ?? '#c8f8ff');
    sky.addColorStop(1, pal?.skyBottom ?? '#c8f8ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Ground strip matching selected stage palette when provided
    const groundY = h * 0.84;
    const soilGrad = ctx.createLinearGradient(0, groundY, 0, h);
    soilGrad.addColorStop(0, pal?.soilTop ?? '#7a5e42');
    soilGrad.addColorStop(1, pal?.soilBottom ?? '#4a3726');
    ctx.fillStyle = soilGrad;
    ctx.fillRect(0, groundY, w, h - groundY);

    const grassGrad = ctx.createLinearGradient(0, groundY - 5, 0, groundY + 7);
    grassGrad.addColorStop(0, pal?.grassTop ?? '#92e32d');
    grassGrad.addColorStop(1, pal?.grassBottom ?? '#58b121');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, groundY - 5, w, 12);
    ctx.strokeStyle = pal?.grassOutline ?? INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY - 5);
    ctx.lineTo(w, groundY - 5);
    ctx.stroke();

    // Small iconic grass tuft sprigs
    ctx.fillStyle = pal?.grassTuft ?? '#7dd424';
    for (const tx of [w * 0.12, w * 0.34, w * 0.76, w * 0.9]) {
      ctx.beginPath();
      ctx.moveTo(tx - 8, groundY - 4);
      ctx.lineTo(tx - 5, groundY - 11);
      ctx.lineTo(tx, groundY - 6);
      ctx.lineTo(tx + 4, groundY - 13);
      ctx.lineTo(tx + 9, groundY - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (bg === 'garage') {
    // Spotlight glow halo
    const g = ctx.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, Math.max(w, h) * 0.55);
    g.addColorStop(0, 'rgba(90, 210, 255, 0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // Fit vehicle nicely inside target rect with generous sky headroom for antennas, roll-cages & top hats
  const fitScale = Math.min(w / 5.4, h / 4.25) * (opts.scale ?? 1.0);
  const halfBase = def.physics.wheelBase * 0.5;
  const groundAnchorY = bg === 'countryside' ? h * 0.84 - 4 : h * 0.78;
  const wheelYWorld = def.physics.wheelRadius;
  // Keep wheel origin anchored strictly on ground so bounceY compresses the suspension springs instead of floating tires!
  const chassisY = groundAnchorY - (wheelYWorld + def.physics.frontWheelOffsetY) * fitScale;
  const centerX = w * 0.49;

  // Soft grounded shadow ellipse
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(centerX, groundAnchorY + 1, def.physics.chassisHalfW * fitScale * 1.05, Math.max(4, fitScale * 0.14), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(centerX, chassisY);
  ctx.scale(fitScale, fitScale);

  const antennaNodes = def.physics.hasAntenna
    ? [
        { x: def.physics.antennaAnchorX, y: def.physics.antennaAnchorY + bounceY },
        { x: def.physics.antennaAnchorX - 0.14, y: def.physics.antennaAnchorY - 0.48 + bounceY },
        { x: def.physics.antennaAnchorX - 0.34 + Math.sin(time * 5.2) * 0.06, y: def.physics.antennaAnchorY - 1.02 + bounceY * 0.7 },
        { x: def.physics.antennaAnchorX - 0.56 + Math.sin(time * 5.2 - 0.8) * 0.12, y: def.physics.antennaAnchorY - 1.56 + bounceY * 0.4 },
      ]
    : [];

  const mock: VehicleRenderState = {
    id: opts.vehicleId,
    x: 0,
    y: bounceY,
    angle: tilt,
    vx: 0,
    vy: 0,
    speed: 0,
    rearWheel: {
      x: -halfBase,
      y: def.physics.rearWheelOffsetY,
      angle: opts.bounce ? Math.sin(time * 1.8) * 0.12 : 0,
      radius: def.physics.wheelRadius,
      grounded: true,
      compression: 0,
    },
    frontWheel: {
      x: halfBase,
      y: def.physics.frontWheelOffsetY,
      angle: opts.bounce ? Math.sin(time * 1.8) * 0.12 : 0,
      radius: def.physics.wheelRadius,
      grounded: true,
      compression: 0,
    },
    head: {
      x: def.physics.headOffsetX + (opts.bounce ? Math.sin(time * 3.8) * 0.02 : 0),
      y: def.physics.headOffsetY + bounceY * 1.15 + lerp(0, 0.24, opts.vehicleId === 'motocross_bike' ? 0.35 : 0.65),
      angle: tilt * 1.5,
      radius: def.physics.headRadius,
      snapped: false,
    },
    antennaNodes,
    petBob: Math.sin(time * 5.5) * 0.03,
    petAngle: Math.sin(time * 3.1) * 0.05,
    paint: opts.paint ?? 'classic_red',
    paintCustomized: opts.paintCustomized,
    driverSkin: opts.driverSkin ?? 'newton_bill',
    driverCustomized: opts.driverCustomized,
    pet: opts.pet ?? 'none',
    nitroActive: false,
    parachuteActive: false,
    rpmNorm: 0,
    boostNorm: 0,
  };

  drawVehicle(ctx, mock, time);
  ctx.restore();
  ctx.restore();
}
