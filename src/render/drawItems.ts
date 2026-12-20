import type { CollectibleState, FloatingText, Particle } from '../core/types';
import {
  clamp,
  drawCoinIcon,
  drawGemIcon,
  drawJerrycan,
  drawStrokedText,
  FONT_DISPLAY,
  INK,
} from './canvasUtils';

/**
 * Draws collectibles (5/25/100/500 gold coins, faceted cyan gems, glowing red fuel cans)
 * in WORLD space (meters, +Y down).
 */
export function drawCollectibles(
  ctx: CanvasRenderingContext2D,
  items: CollectibleState[],
  minWorldX: number,
  maxWorldX: number,
  time: number
): void {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.collected) continue;
    if (item.x < minWorldX - 2 || item.x > maxWorldX + 2) continue;

    if (item.type === 'coin') {
      const bob = Math.sin(time * 3.4 + item.phase) * 0.06;
      const radius = item.value >= 500 ? 0.56 : item.value >= 100 ? 0.52 : item.value >= 25 ? 0.49 : 0.46;
      const squash = 0.88 + 0.12 * Math.sin(time * 2.8 + item.phase);
      drawCoinIcon(ctx, item.x, item.y + bob, radius, item.value, squash);
    } else if (item.type === 'gem') {
      const bob = Math.sin(time * 4.2 + item.phase) * 0.11;
      const shimmer = 0.65 + 0.35 * Math.sin(time * 6.0 + item.phase);
      drawGemIcon(ctx, item.x, item.y + bob, 1.02, shimmer);
    } else if (item.type === 'fuel') {
      const pulse = Math.sin(time * 5.0 + item.phase);
      const bob = pulse * 0.07;

      // Soft warm glow ring behind world jerrycans so players never miss upcoming fuel!
      ctx.save();
      ctx.fillStyle = `rgba(255, 70, 50, ${0.14 + Math.max(0, pulse) * 0.12})`;
      ctx.beginPath();
      ctx.arc(item.x, item.y + bob, 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawJerrycan(ctx, item.x, item.y + bob, 1.18, Math.max(0, pulse) * 0.5);
    }
  }
}

/**
 * Draws world-space particles (dirt clods gated by drawDirt, exhaust smoke, nitro flames,
 * sparks, confetti, petals, leaves, snow, dust).
 */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  drawDirt: boolean
): void {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (p.kind === 'dirt' && !drawDirt) continue;

    // gameController increments p.life from 0 -> p.maxLife and decays p.alpha directly
    const remaining = 1 - clamp(p.life / (p.maxLife || 1), 0, 1);
    const alpha = clamp(p.alpha, 0, 1);
    if (alpha <= 0.02 || remaining <= 0.01) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.kind === 'dirt') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(0.025, p.size * 0.22);
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1.45 - remaining * 0.45), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.4 + remaining * 0.8), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size * 1.4);
      ctx.lineTo(p.size * 0.45, 0);
      ctx.lineTo(0, p.size * 1.4);
      ctx.lineTo(-p.size * 0.45, 0);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'confetti') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size, -p.size * 0.48, p.size * 2, p.size * 0.96);
    } else if (p.kind === 'leaf' || p.kind === 'petal') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.35, p.size * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // dust / snow / splash
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

/** Draws floating world-space stunt/bonus text (e.g. +100 coin popups) at crisp screen font scale. */
export function drawWorldFloatingTexts(
  ctx: CanvasRenderingContext2D,
  texts: FloatingText[],
  scalePxPerMeter: number
): void {
  const inv = 1 / Math.max(18, scalePxPerMeter);
  for (const ft of texts) {
    if (ft.screenSpace) continue;
    // life counts UP from 0 -> maxLife
    const remaining = 1 - clamp(ft.life / (ft.maxLife || 1), 0, 1);
    const alpha = remaining < 0.28 ? remaining / 0.28 : 1;
    const pxSize = Math.round(28 * ft.scale);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(ft.x, ft.y);
    ctx.rotate(ft.angle);
    ctx.scale(inv, inv);
    drawStrokedText(ctx, ft.text, 0, 0, {
      font: `900 ${pxSize}px ${FONT_DISPLAY}`,
      size: pxSize,
      fill: ft.color,
      stroke: ft.strokeColor || INK,
      lineWidth: Math.max(3, pxSize * 0.16),
    });
    if (ft.subtext) {
      const subPx = Math.round(pxSize * 0.85);
      drawStrokedText(ctx, ft.subtext, 0, pxSize * 0.95, {
        font: `900 ${subPx}px ${FONT_DISPLAY}`,
        size: subPx,
        fill: '#ffffff',
        stroke: ft.strokeColor || INK,
        lineWidth: Math.max(2.6, subPx * 0.15),
      });
    }
    ctx.restore();
  }
}

/**
 * Draws screen-space rotated stroked stunt callouts matching 08_play_airtime.jpg:
 * e.g. "AIR TIME" + "+15", "FLIP" + "+1000", "BACKFLIP" + "+1000", "NECK FLIP" + "+500".
 */
export function drawScreenFloatingTexts(
  ctx: CanvasRenderingContext2D,
  texts: FloatingText[],
  w: number,
  h: number
): void {
  for (const ft of texts) {
    if (!ft.screenSpace) continue;
    // life counts UP from 0 -> maxLife
    const remaining = 1 - clamp(ft.life / (ft.maxLife || 1), 0, 1);
    const pop = remaining > 0.84 ? 1 + (remaining - 0.84) * 1.6 : 1;
    const alpha = remaining < 0.28 ? remaining / 0.28 : 1;
    // gameController supplies normalized 0..1 screen coords; support pixel coords too
    const rawX = ft.screenX ?? 0.64;
    const rawY = ft.screenY ?? 0.42;
    const x = rawX <= 1.5 ? rawX * w : rawX;
    const y = rawY <= 1.5 ? rawY * h : rawY;
    const baseSize = clamp(Math.min(w, h) * 0.088, 30, 62) * ft.scale * pop;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(ft.angle || -0.22);

    drawStrokedText(ctx, ft.text, 0, 0, {
      font: `900 ${baseSize}px ${FONT_DISPLAY}`,
      size: baseSize,
      fill: ft.color || '#ffffff',
      stroke: ft.strokeColor || '#263442',
      lineWidth: Math.max(4, baseSize * 0.13),
    });

    if (ft.subtext) {
      drawStrokedText(ctx, ft.subtext, 0, baseSize * 0.96, {
        font: `900 ${baseSize * 0.92}px ${FONT_DISPLAY}`,
        size: baseSize * 0.92,
        fill: '#ffffff',
        stroke: ft.strokeColor || '#263442',
        lineWidth: Math.max(3.5, baseSize * 0.12),
      });
    }
    ctx.restore();
  }
}
