import type {
  HudHitRects,
  HudState,
  PedalSkinId,
  Rect,
} from '../core/types';
import {
  clamp,
  drawCoinIcon,
  drawCrownIcon,
  drawGemIcon,
  drawJerrycan,
  drawNitroBottle,
  drawStarBadge,
  drawStrokedText,
  FONT_DISPLAY,
  formatSpacedNumber,
  INK,
  lerp,
  roundRectPath,
  shadeColor,
} from './canvasUtils';

const ZERO_RECT: Rect = { x: 0, y: 0, w: 0, h: 0 };

/**
 * Draws the full Hill Climb Racing HUD matched directly to 05_play_fuel_coins.jpg,
 * 07_play_bridge_flex.jpg, 08_play_airtime.jpg, and 22_custom_pedals.jpg.
 * Returns exact CSS-pixel hitboxes for interactive controls (brake, gas, nitro, pause).
 */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hud: HudState,
  opts: {
    showPedals: boolean;
    pedalSkin: PedalSkinId;
    time: number;
    hideInteractive?: boolean;
  }
): HudHitRects {
  const s = clamp(Math.min(w / 1280, h / 640), 0.62, 1.15);
  const padX = Math.max(14, 24 * s);
  const padY = Math.max(12, 20 * s);

  // ── Top-left: Fuel bar w/ live next-can distance, Coin counter, Gem counter ──
  drawTopLeftStatus(ctx, padX, padY, s, hud, opts.time);

  // ── Top-center: Star badge + segmented progress bar + current m + 1000m flag + best crown ──
  drawTopProgressBar(ctx, w, padY, s, hud);

  // ── Top-right: Crisp two-bar Pause button ──
  const pauseRect = drawPauseButton(ctx, w - padX, padY, s);

  // ── Bottom-center: Nitro bottle + RPM dial + BOOST dial ──
  const nitroRect = drawBottomGauges(ctx, w, h, s, hud, opts.time);

  // ── Bottom-left / Bottom-right: Custom metallic 6-hole pedals ──
  let brakeRect: Rect = ZERO_RECT;
  let gasRect: Rect = ZERO_RECT;
  if (opts.showPedals && !opts.hideInteractive) {
    brakeRect = drawPedal(
      ctx,
      Math.max(18, 92 * s),
      w,
      h,
      s,
      'BRAKE',
      hud.brakePressed,
      opts.pedalSkin,
      true
    );
    gasRect = drawPedal(
      ctx,
      w - Math.max(18, 92 * s),
      w,
      h,
      s,
      'GAS',
      hud.gasPressed,
      opts.pedalSkin,
      false
    );
  }

  return {
    brake: brakeRect,
    gas: gasRect,
    nitro: nitroRect,
    pause: pauseRect,
  };
}

function drawTopLeftStatus(
  ctx: CanvasRenderingContext2D,
  padX: number,
  padY: number,
  s: number,
  hud: HudState,
  time: number
): void {
  const canSize = 44 * s;
  const barX = padX + canSize * 1.15;
  const barY = padY + 4 * s;
  const barW = clamp(188 * s, 118, 220);
  const barH = 30 * s;

  const fuelRatio = clamp(hud.fuelRatio, 0, 1);
  const isCritical = fuelRatio < 0.25;
  const blinkOn = Math.sin(time * 13) > -0.15;

  // Red jerrycan icon pulsing when fuel is low
  const canPulse = isCritical && blinkOn ? 1.0 : 0;
  drawJerrycan(ctx, padX + canSize * 0.45, barY + barH * 0.52, canSize, canPulse);

  // Outer fuel bar casing
  ctx.save();
  roundRectPath(ctx, barX, barY, barW, barH, 5 * s);
  ctx.fillStyle = '#20262b';
  ctx.fill();

  // Inner trough shadow
  roundRectPath(ctx, barX + 3 * s, barY + 3 * s, barW - 6 * s, barH - 6 * s, 3 * s);
  ctx.fillStyle = '#4e5b63';
  ctx.fill();

  // Colored fuel fill (bright green -> yellow -> blinking red)
  const fillW = Math.max(0, (barW - 6 * s) * fuelRatio);
  if (fillW > 1) {
    ctx.save();
    roundRectPath(ctx, barX + 3 * s, barY + 3 * s, fillW, barH - 6 * s, 3 * s);
    const fillGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
    if (isCritical) {
      fillGrad.addColorStop(0, blinkOn ? '#ff6452' : '#d6281f');
      fillGrad.addColorStop(1, blinkOn ? '#d11f17' : '#8e1410');
    } else if (fuelRatio < 0.5) {
      fillGrad.addColorStop(0, '#ffe84d');
      fillGrad.addColorStop(1, '#d6a400');
    } else {
      fillGrad.addColorStop(0, '#4bff45');
      fillGrad.addColorStop(0.55, '#1fe815');
      fillGrad.addColorStop(1, '#10a60a');
    }
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Crisp glossy top strip
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(barX + 4 * s, barY + 4 * s, Math.max(0, fillW - 2 * s), (barH - 6 * s) * 0.34);
    ctx.restore();
  }

  // Dark outline border
  roundRectPath(ctx, barX, barY, barW, barH, 5 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, 2.8 * s);
  ctx.stroke();

  // Live distance to next fuel can inside the bar (e.g. "24m", "60m" — exact match to 05_play_fuel_coins.jpg!)
  if (hud.nextFuelDist !== null && Number.isFinite(hud.nextFuelDist)) {
    const meters = Math.max(0, Math.round(hud.nextFuelDist));
    drawStrokedText(ctx, `${meters}m`, barX + barW * 0.56, barY + barH * 0.53, {
      font: `900 ${Math.round(24 * s)}px ${FONT_DISPLAY}`,
      size: Math.round(24 * s),
      fill: isCritical && blinkOn ? '#ffe8a3' : '#ffffff',
      stroke: INK,
      lineWidth: Math.max(2.6, 3.6 * s),
    });
  }
  ctx.restore();

  // Coin counter row
  const coinY = barY + barH + 28 * s;
  const iconX = padX + 20 * s;
  drawCoinIcon(ctx, iconX, coinY, 20 * s);
  drawStrokedText(ctx, formatSpacedNumber(hud.coins), iconX + 34 * s, coinY + 1 * s, {
    font: `900 ${Math.round(33 * s)}px ${FONT_DISPLAY}`,
    size: Math.round(33 * s),
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(3, 4.2 * s),
    align: 'left',
  });

  // Gem counter row
  const gemY = coinY + 46 * s;
  drawGemIcon(ctx, iconX, gemY, 38 * s);
  drawStrokedText(ctx, formatSpacedNumber(hud.gems), iconX + 34 * s, gemY + 1 * s, {
    font: `900 ${Math.round(33 * s)}px ${FONT_DISPLAY}`,
    size: Math.round(33 * s),
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(3, 4.2 * s),
    align: 'left',
  });
}

function drawTopProgressBar(
  ctx: CanvasRenderingContext2D,
  w: number,
  padY: number,
  s: number,
  hud: HudState
): void {
  // Position neatly between left counters and top-right pause button
  const leftClear = Math.max(245 * s, w * 0.24);
  const rightClear = Math.max(195 * s, w * 0.22);
  const barW = clamp(w - leftClear - rightClear, 180, 560 * s);
  const barX = leftClear + (w - leftClear - rightClear - barW) * 0.5;
  const barY = padY + 14 * s;
  const barH = Math.max(5, 7 * s);

  const target = Math.max(1, hud.targetDistance || 1000);
  const ratio = clamp(hud.distance / target, 0, 1);

  // Star target badge on left end
  drawStarBadge(ctx, barX - 24 * s, barY + barH * 0.5 + 1 * s, 21 * s, hud.targetReached);

  // Segmented track (5 segments like reference bar)
  const segCount = 5;
  const gap = 3 * s;
  const segW = (barW - gap * (segCount - 1)) / segCount;
  ctx.save();
  for (let i = 0; i < segCount; i++) {
    const sx = barX + i * (segW + gap);
    roundRectPath(ctx, sx, barY, segW, barH, 2.5 * s);
    ctx.fillStyle = 'rgba(20, 32, 38, 0.35)';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.stroke();

    const segStart = i / segCount;
    const segEnd = (i + 1) / segCount;
    if (ratio > segStart) {
      const localFill = clamp((ratio - segStart) / (segEnd - segStart), 0, 1);
      roundRectPath(ctx, sx, barY, segW * localFill, barH, 2.5 * s);
      ctx.fillStyle = hud.targetReached ? '#4eff45' : '#40d5ff';
      ctx.fill();
    }
  }
  ctx.restore();

  // Moving triangle marker + live current distance underneath
  const markerX = barX + barW * ratio;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, 2 * s);
  ctx.beginPath();
  ctx.moveTo(markerX, barY + barH + 2 * s);
  ctx.lineTo(markerX - 6 * s, barY + barH + 13 * s);
  ctx.lineTo(markerX + 6 * s, barY + barH + 13 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  drawStrokedText(ctx, `${Math.max(0, Math.floor(hud.distance))}m`, markerX, barY + barH + 34 * s, {
    font: `900 ${Math.round(30 * s)}px ${FONT_DISPLAY}`,
    size: Math.round(30 * s),
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(2.8, 4 * s),
  });

  // Red target pennant flag + 1000m label on right end
  const flagX = barX + barW + 28 * s;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, 2.6 * s);
  ctx.beginPath();
  ctx.moveTo(flagX, barY + 28 * s);
  ctx.lineTo(flagX, barY - 2 * s);
  ctx.stroke();

  ctx.fillStyle = '#e53328';
  ctx.beginPath();
  ctx.moveTo(flagX, barY - 2 * s);
  ctx.lineTo(flagX + 24 * s, barY + 5 * s);
  ctx.lineTo(flagX, barY + 13 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  drawStrokedText(ctx, `${Math.round(target)}m`, flagX + 6 * s, barY + 18 * s, {
    font: `900 ${Math.round(28 * s)}px ${FONT_DISPLAY}`,
    size: Math.round(28 * s),
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(2.6, 3.8 * s),
    align: 'left',
  });

  // Gold crown best distance below target label
  if (hud.bestDistance > 0) {
    drawCrownIcon(ctx, flagX + 6 * s, barY + 46 * s, 26 * s, 20 * s);
    drawStrokedText(ctx, `${Math.round(hud.bestDistance)}m`, flagX + 18 * s, barY + 54 * s, {
      font: `900 ${Math.round(28 * s)}px ${FONT_DISPLAY}`,
      size: Math.round(28 * s),
      fill: '#ffffff',
      stroke: INK,
      lineWidth: Math.max(2.6, 3.8 * s),
      align: 'left',
    });
  }
}

function drawPauseButton(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  topY: number,
  s: number
): Rect {
  const hitSize = Math.max(44, 52 * s);
  const bx = rightX - hitSize;
  const by = topY - 4 * s;
  const cx = bx + hitSize * 0.5;
  const cy = by + hitSize * 0.5;

  // Crisp twin vertical white bars matching reference top-right pause button
  const barW = 10 * s;
  const barH = 30 * s;
  const gap = 8 * s;

  ctx.save();
  for (const offsetX of [-gap * 0.5 - barW * 0.5, gap * 0.5 + barW * 0.5]) {
    roundRectPath(ctx, cx + offsetX - barW * 0.5, cy - barH * 0.5, barW, barH, 2.5 * s);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, 2.8 * s);
    ctx.stroke();
  }
  ctx.restore();

  return { x: bx - 8, y: by - 4, w: hitSize + 14, h: hitSize + 12 };
}

function drawBottomGauges(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: number,
  hud: HudState,
  time: number
): Rect {
  const gaugeR = clamp(66 * s, 44, 74);
  const gaugeY = h - gaugeR * 0.94 - 10 * s;
  const gaugeGap = gaugeR * 2.52;
  const rpmX = w * 0.5 - gaugeGap * 0.5;
  const boostX = w * 0.5 + gaugeGap * 0.5;

  // Open-arc RPM gauge
  drawDialGauge(ctx, rpmX, gaugeY, gaugeR, hud.rpmNorm, 'RPM', false);

  // Open-arc BOOST gauge (cyan highlight when nitro active!)
  drawDialGauge(ctx, boostX, gaugeY, gaugeR, hud.boostNorm, 'BOOST', hud.nitroActive);

  // Angled blue Nitro Booster bottle to the left of RPM gauge (matches 05_play_fuel_coins.jpg!)
  const nitroSize = clamp(76 * s, 50, 84);
  const nitroX = rpmX - gaugeR * 1.56;
  const nitroY = h - nitroSize * 0.98 - 22 * s;
  const hasStock = hud.nitroCount > 0;
  const pulse = hasStock && !hud.nitroActive ? 1 + Math.sin(time * 4.2) * 0.03 : 1;

  drawNitroBottle(ctx, nitroX, nitroY, nitroSize * pulse, hud.nitroActive, hasStock);

  // Count badge on upper-right edge of bottle
  drawStrokedText(
    ctx,
    String(Math.max(0, hud.nitroCount)),
    nitroX + nitroSize * 0.48,
    nitroY - nitroSize * 0.36,
    {
      font: `900 ${Math.round(30 * s)}px ${FONT_DISPLAY}`,
      size: Math.round(30 * s),
      fill: hasStock ? '#ffffff' : '#d5e2eb',
      stroke: INK,
      lineWidth: Math.max(2.8, 4 * s),
    }
  );

  const hitR = nitroSize * 0.68;
  return {
    x: nitroX - hitR,
    y: nitroY - hitR,
    w: hitR * 2,
    h: hitR * 2,
  };
}

function drawDialGauge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  valueNorm: number,
  label: string,
  activeBoost: boolean
): void {
  const val = clamp(valueNorm, 0, 1);
  // Classic 8-o'clock to 4-o'clock sweep so the resting needle stays cleanly above the label
  const startAngle = Math.PI * 0.82;
  const endAngle = Math.PI * 2.18;
  const sweep = endAngle - startAngle;
  const redlineStart = startAngle + sweep * 0.78;

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle dark translucent backing disk so needle & label read crisply over soil or bright sky
  const bg = ctx.createRadialGradient(0, 0, radius * 0.12, 0, 0, radius);
  bg.addColorStop(0, activeBoost ? 'rgba(0, 120, 190, 0.55)' : 'rgba(24, 24, 22, 0.58)');
  bg.addColorStop(1, 'rgba(18, 18, 16, 0.38)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.94, startAngle - 0.08, endAngle + 0.08);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  // Outer white arc with dark ink border
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(5.5, radius * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.9, startAngle, endAngle);
  ctx.stroke();

  ctx.strokeStyle = activeBoost ? '#8cf6ff' : '#f4f7fa';
  ctx.lineWidth = Math.max(2.6, radius * 0.056);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.9, startAngle, endAngle);
  ctx.stroke();

  // Redline warning arc segment (right side)
  ctx.strokeStyle = '#ff362e';
  ctx.lineWidth = Math.max(4.5, radius * 0.1);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, redlineStart, endAngle - 0.04);
  ctx.stroke();

  // Crisp tick marks around dial
  const ticks = 9;
  for (let i = 0; i <= ticks; i++) {
    const t = i / ticks;
    const a = startAngle + sweep * t;
    const inner = i % 2 === 0 ? radius * 0.68 : radius * 0.75;
    const outer = radius * 0.85;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.6, radius * 0.06);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, radius * 0.028);
    ctx.stroke();
  }

  // Tapered white needle with dark outline
  const needleA = lerp(startAngle + 0.02, endAngle - 0.02, val);
  ctx.save();
  ctx.rotate(needleA);
  ctx.beginPath();
  ctx.moveTo(-radius * 0.16, -radius * 0.05);
  ctx.lineTo(radius * 0.74, -radius * 0.018);
  ctx.lineTo(radius * 0.74, radius * 0.018);
  ctx.lineTo(-radius * 0.16, radius * 0.05);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, radius * 0.036);
  ctx.stroke();
  ctx.restore();

  // Center cap
  ctx.fillStyle = '#252a30';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.095, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Label cleanly centered inside the open bottom mouth, clear of the full needle sweep
  drawStrokedText(ctx, label, 0, radius * 0.6, {
    font: `900 ${Math.round(radius * 0.28)}px ${FONT_DISPLAY}`,
    size: Math.round(radius * 0.28),
    fill: activeBoost ? '#9ff9ff' : '#ffffff',
    stroke: INK,
    lineWidth: Math.max(2.4, radius * 0.058),
  });

  ctx.restore();
}

/**
 * Draws a bottom-left BRAKE or bottom-right GAS pedal supporting all 6 custom skins
 * (classic, groove, racing, dino_paw, tread, golden_harp) and pressed green-lit glow!
 */
function drawPedal(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  viewportW: number,
  viewportH: number,
  s: number,
  label: 'BRAKE' | 'GAS',
  pressed: boolean,
  skin: PedalSkinId,
  isBrake: boolean
): Rect {
  const plateW = clamp((isBrake ? 128 : 112) * s, 78, 146);
  const plateH = clamp(128 * s, 82, 148);
  const pressOffset = pressed ? 10 * s : 0;
  const pressScale = pressed ? 0.94 : 1.0;

  const baseBottomY = viewportH;
  const plateBottomY = viewportH - 34 * s + pressOffset;
  const cx = isBrake
    ? Math.max(centerX, plateW * 0.56 + 10)
    : Math.min(centerX, viewportW - plateW * 0.56 - 10);
  const topY = plateBottomY - plateH * pressScale;

  // Steel mounting stalk going straight to bottom edge
  const stalkW = 28 * s;
  const stalkGrad = ctx.createLinearGradient(cx - stalkW * 0.5, 0, cx + stalkW * 0.5, 0);
  stalkGrad.addColorStop(0, '#5a6066');
  stalkGrad.addColorStop(0.45, '#b8c0c8');
  stalkGrad.addColorStop(1, '#3d4247');
  ctx.save();
  ctx.fillStyle = stalkGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, 2.8 * s);
  ctx.fillRect(cx - stalkW * 0.5, plateBottomY - 12 * s, stalkW, baseBottomY - (plateBottomY - 12 * s) + 4);
  ctx.strokeRect(cx - stalkW * 0.5, plateBottomY - 12 * s, stalkW, baseBottomY - (plateBottomY - 12 * s) + 4);

  // Subtle green backlit glow behind pressed pedal
  if (pressed) {
    ctx.shadowColor = '#5aff36';
    ctx.shadowBlur = 18 * s;
  }

  ctx.translate(cx, plateBottomY - plateH * 0.5 * pressScale);
  ctx.scale(pressScale, pressScale);

  if (skin === 'groove') {
    drawGroovePedal(ctx, plateW, plateH, pressed);
  } else if (skin === 'racing') {
    drawRacingPedal(ctx, plateW, plateH, pressed, label, s);
  } else if (skin === 'dino_paw') {
    drawDinoPedal(ctx, plateW, plateH, pressed);
  } else if (skin === 'tread') {
    drawTreadPedal(ctx, plateW, plateH, pressed);
  } else if (skin === 'golden_harp') {
    drawGoldenHarpPedal(ctx, plateW, plateH, pressed);
  } else {
    drawClassicSixHolePedal(ctx, plateW, plateH, pressed, label, s);
  }

  ctx.restore();

  // Slightly generous touch hitbox extending to bottom edge for effortless thumb control!
  const hitPad = 24 * s;
  return {
    x: cx - plateW * 0.5 - hitPad,
    y: topY - hitPad,
    w: plateW + hitPad * 2,
    h: viewportH - (topY - hitPad),
  };
}

function drawClassicSixHolePedal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pressed: boolean,
  label: string,
  s: number
): void {
  const grad = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
  if (pressed) {
    grad.addColorStop(0, '#eef7eb');
    grad.addColorStop(0.5, '#b8c4b6');
    grad.addColorStop(1, '#7a8778');
  } else {
    grad.addColorStop(0, '#eef2f5');
    grad.addColorStop(0.42, '#c5cbd1');
    grad.addColorStop(1, '#787e84');
  }

  // Subtle upward trapezoid perspective matching 05_play_fuel_coins.jpg!
  const topHalfW = w * 0.44;
  const botHalfW = w * 0.5;
  ctx.beginPath();
  ctx.moveTo(-topHalfW + 8, -h * 0.5);
  ctx.lineTo(topHalfW - 8, -h * 0.5);
  ctx.quadraticCurveTo(topHalfW, -h * 0.5, topHalfW, -h * 0.5 + 10);
  ctx.lineTo(botHalfW, h * 0.5 - 10);
  ctx.quadraticCurveTo(botHalfW, h * 0.5, botHalfW - 10, h * 0.5);
  ctx.lineTo(-botHalfW + 10, h * 0.5);
  ctx.quadraticCurveTo(-botHalfW, h * 0.5, -botHalfW, h * 0.5 - 10);
  ctx.lineTo(-topHalfW, -h * 0.5 + 10);
  ctx.quadraticCurveTo(-topHalfW, -h * 0.5, -topHalfW + 8, -h * 0.5);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2.2, 3 * s);
  ctx.stroke();

  // 6 signature punched circular holes (3 columns x 2 rows)
  const holeR = w * 0.088;
  const cols = [-w * 0.24, 0, w * 0.24];
  const rows = [-h * 0.26, -h * 0.02];
  for (const ry of rows) {
    for (const rx of cols) {
      ctx.beginPath();
      ctx.arc(rx, ry, holeR, 0, Math.PI * 2);
      ctx.fillStyle = pressed ? '#62f028' : '#584b3e';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.5, 2.2 * s);
      ctx.stroke();

      // Inner shadow lip or pressed shine
      ctx.beginPath();
      ctx.arc(rx, ry, holeR * 0.72, Math.PI * 1.1, Math.PI * 1.9);
      ctx.strokeStyle = pressed ? '#e0ffbf' : 'rgba(20, 14, 8, 0.5)';
      ctx.lineWidth = 2 * s;
      ctx.stroke();
    }
  }

  // Embossed BRAKE / GAS text
  ctx.font = `900 ${Math.round(23 * s)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pressed ? '#1b3614' : '#35393d';
  ctx.fillText(label, 0, h * 0.28);
}

function drawGroovePedal(ctx: CanvasRenderingContext2D, w: number, h: number, pressed: boolean): void {
  const grad = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
  grad.addColorStop(0, pressed ? '#7ef0ff' : '#3ac2e8');
  grad.addColorStop(1, '#1d6c99');
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.4, h * 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Three curved flip-flop slats
  for (let i = -1; i <= 1; i++) {
    ctx.strokeStyle = pressed ? '#9cff63' : '#1b2833';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, i * h * 0.2);
    ctx.quadraticCurveTo(0, i * h * 0.2 - 8, w * 0.2, i * h * 0.2);
    ctx.stroke();
  }
}

function drawRacingPedal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pressed: boolean,
  label: string,
  s: number
): void {
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.5);
  ctx.lineTo(w * 0.34, -h * 0.5);
  ctx.lineTo(w * 0.46, h * 0.5);
  ctx.lineTo(-w * 0.46, h * 0.5);
  ctx.closePath();
  ctx.fillStyle = pressed ? '#505b69' : '#353c47';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Red motorsport wing accents
  ctx.strokeStyle = '#f03e32';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.38, h * 0.42);
  ctx.lineTo(-w * 0.28, -h * 0.42);
  ctx.moveTo(w * 0.38, h * 0.42);
  ctx.lineTo(w * 0.28, -h * 0.42);
  ctx.stroke();

  for (const ry of [-h * 0.26, 0, h * 0.2]) {
    for (const rx of [-w * 0.14, w * 0.14]) {
      ctx.beginPath();
      ctx.arc(rx, ry, w * 0.068, 0, Math.PI * 2);
      ctx.fillStyle = pressed ? '#62f028' : '#181c22';
      ctx.fill();
    }
  }
  ctx.font = `900 ${Math.round(18 * s)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 0, h * 0.4);
}

function drawDinoPedal(ctx: CanvasRenderingContext2D, w: number, h: number, pressed: boolean): void {
  ctx.fillStyle = pressed ? '#e03e36' : '#a8221e';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  // Main pad
  ctx.beginPath();
  ctx.ellipse(0, h * 0.12, w * 0.38, h * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  // 3 big dinosaur toes
  for (const tx of [-w * 0.24, 0, w * 0.24]) {
    ctx.beginPath();
    ctx.ellipse(tx, -h * 0.3, w * 0.13, h * 0.18, tx * 0.004, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (pressed) {
      ctx.fillStyle = '#9cff63';
      ctx.beginPath();
      ctx.arc(tx, -h * 0.32, w * 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e03e36';
    }
  }
}

function drawTreadPedal(ctx: CanvasRenderingContext2D, w: number, h: number, pressed: boolean): void {
  roundRectPath(ctx, -w * 0.48, -h * 0.46, w * 0.96, h * 0.92, 16);
  ctx.fillStyle = pressed ? '#626c78' : '#40464f';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Tire tread diagonal bars
  ctx.strokeStyle = pressed ? '#7dff4a' : '#23272e';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (let y = -h * 0.3; y <= h * 0.31; y += h * 0.16) {
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, y - 5);
    ctx.lineTo(0, y + 7);
    ctx.lineTo(w * 0.34, y - 5);
    ctx.stroke();
  }
}

function drawGoldenHarpPedal(ctx: CanvasRenderingContext2D, w: number, h: number, pressed: boolean): void {
  const grad = ctx.createLinearGradient(-w * 0.4, -h * 0.5, w * 0.4, h * 0.5);
  grad.addColorStop(0, '#fff299');
  grad.addColorStop(0.5, pressed ? '#ffe152' : '#d99e1a');
  grad.addColorStop(1, '#8c5c06');

  ctx.fillStyle = grad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  roundRectPath(ctx, -w * 0.42, -h * 0.46, w * 0.84, h * 0.92, 18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();

  // Inner cutout + taut harp strings
  roundRectPath(ctx, -w * 0.28, -h * 0.3, w * 0.56, h * 0.6, 10);
  ctx.fillStyle = pressed ? '#3b5c1c' : '#2b200a';
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = shadeColor('#ffe670', pressed ? 0.3 : 0);
  ctx.lineWidth = 2.2;
  for (let i = -2; i <= 2; i++) {
    const sx = i * w * 0.095;
    ctx.beginPath();
    ctx.moveTo(sx, -h * 0.28);
    ctx.lineTo(sx, h * 0.28);
    ctx.stroke();
  }
}
