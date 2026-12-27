import type { EndReason, PolaroidData, RenderState } from '../core/types';
import {
  drawStrokedText,
  FONT_DISPLAY,
  INK,
} from './canvasUtils';
import { renderWorldScene } from './renderer';

/**
 * Captures the exact live world frame around the crashed vehicle (without HUD!)
 * into an offscreen high-res image data URL for the authentic tilted Polaroid crash card
 * (matched directly to 10_gameover_polaroid.jpg).
 */
export function capturePolaroidSnapshot(
  state: RenderState,
  reason: EndReason,
  opts: {
    coinsEarned: number;
    gemsEarned: number;
    stunts: PolaroidData['stunts'];
    isNewBest: boolean;
    width?: number;
    height?: number;
  }
): PolaroidData {
  const width = opts.width ?? 520;
  const height = opts.height ?? 390;

  let dataUrl = '';
  if (typeof document !== 'undefined') {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    if (ctx) {
      // Dynamic framing so tall Automobile canopy and active Parachute never crop out of snapshot
      const hasParachute = state.vehicle.parachuteActive;
      const isTallCar = state.vehicle.id === 'automobile';
      const zoomOverride = hasParachute ? 0.72 : isTallCar ? 0.98 : 1.12;
      const focusX = state.vehicle.x;
      const focusY = state.vehicle.y - (hasParachute ? 1.85 : isTallCar ? 1.05 : 0.62);
      renderWorldScene(ctx, width, height, state, {
        camX: focusX,
        camY: focusY,
        zoomOverride,
      });

      try {
        dataUrl = offscreen.toDataURL('image/jpeg', 0.88);
      } catch {
        dataUrl = '';
      }
    }
    // Promptly release GPU backing buffer
    offscreen.width = 0;
    offscreen.height = 0;
  }

  return {
    dataUrl,
    reason,
    stageId: state.stageId,
    stageName: state.stage.name,
    vehicleId: state.vehicle.id,
    distance: Math.max(0, Math.floor(state.hud.distance)),
    bestDistance: Math.max(0, Math.round(Math.max(state.hud.bestDistance, state.hud.distance))),
    isNewBest: opts.isNewBest,
    coinsEarned: Math.max(0, Math.round(opts.coinsEarned)),
    gemsEarned: Math.max(0, Math.round(opts.gemsEarned)),
    stunts: { ...opts.stunts },
    timestamp: Date.now(),
  };
}

/**
 * Optional helper that composites a complete tilted Polaroid photo card onto a Canvas2D
 * matching 10_gameover_polaroid.jpg (useful if UI renders the snapshot purely on canvas).
 */
export function drawPolaroidCardToCanvas(
  ctx: CanvasRenderingContext2D,
  polaroid: PolaroidData,
  photoImg: HTMLImageElement | null,
  cardW = 420,
  cardH = 440
): void {
  const pad = Math.round(cardW * 0.045);
  const bottomBorder = Math.round(cardH * 0.16);
  const photoW = cardW - pad * 2;
  const photoH = cardH - pad - bottomBorder;

  ctx.save();
  ctx.fillStyle = '#faf8f2';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  ctx.fillRect(0, 0, cardW, cardH);
  ctx.shadowColor = 'transparent';

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, photoW, photoH);
  ctx.clip();

  if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
    ctx.drawImage(photoImg, pad, pad, photoW, photoH);
  } else {
    ctx.fillStyle = '#7de6ff';
    ctx.fillRect(pad, pad, photoW, photoH);
  }

  const ls = cardW / 420;
  // Stamp top-left: CLAUDE CLIMB RACING
  drawStrokedText(ctx, 'CLAUDE CLIMB', pad + 12 * ls, pad + 26 * ls, {
    font: `900 ${Math.round(cardW * 0.068)}px ${FONT_DISPLAY}`,
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(2, 6 * ls),
    align: 'left',
  });
  drawStrokedText(ctx, 'RACING', pad + 12 * ls, pad + 58 * ls, {
    font: `900 ${Math.round(cardW * 0.105)}px ${FONT_DISPLAY}`,
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(2.5, 8 * ls),
    align: 'left',
  });

  // Stamp top-right: distance / IN STAGE / (best: Xm)
  drawStrokedText(ctx, `${polaroid.distance}m`, pad + photoW - 12 * ls, pad + 34 * ls, {
    font: `900 ${Math.round(cardW * 0.095)}px ${FONT_DISPLAY}`,
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(2, 6 * ls),
    align: 'right',
  });
  drawStrokedText(ctx, `IN ${polaroid.stageName}`, pad + photoW - 12 * ls, pad + 64 * ls, {
    font: `900 ${Math.round(cardW * 0.044)}px ${FONT_DISPLAY}`,
    fill: '#ffffff',
    stroke: INK,
    lineWidth: Math.max(1.6, 4.5 * ls),
    align: 'right',
  });
  drawStrokedText(ctx, `(best: ${polaroid.bestDistance}m)`, pad + photoW - 12 * ls, pad + 88 * ls, {
    font: `900 ${Math.round(cardW * 0.042)}px ${FONT_DISPLAY}`,
    fill: polaroid.isNewBest ? '#ffe44d' : '#f2f7fa',
    stroke: INK,
    lineWidth: Math.max(1.5, 4.2 * ls),
    align: 'right',
  });

  // Left-side stunt stamps
  const tags: string[] = [`${polaroid.stunts.nitroUsed}x NITRO BOOSTER`];
  if (polaroid.stunts.airTimeCount > 0) tags.push(`${polaroid.stunts.airTimeCount}x AIR TIME`);
  if (polaroid.stunts.flips > 0) tags.push(`${polaroid.stunts.flips}x FLIP`);
  if (polaroid.stunts.backflips > 0) tags.push(`${polaroid.stunts.backflips}x BACKFLIP`);
  if (polaroid.stunts.neckFlips > 0) tags.push(`${polaroid.stunts.neckFlips}x NECK FLIP`);

  tags.forEach((tag, idx) => {
    drawStrokedText(ctx, tag, pad + 14 * ls, pad + photoH * 0.56 + idx * 24 * ls, {
      font: `900 ${Math.round(cardW * 0.042)}px ${FONT_DISPLAY}`,
      fill: '#ffffff',
      stroke: INK,
      lineWidth: Math.max(1.5, 4.2 * ls),
      align: 'left',
    });
  });
  ctx.restore();

  // Bottom border subtle label
  ctx.font = `900 ${Math.round(cardW * 0.06)}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#33363b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    polaroid.isNewBest ? 'NEW RECORD!' : polaroid.reason === 'out_of_fuel' ? 'OUT OF FUEL' : 'SNAPSHOT',
    cardW * 0.5,
    cardH - bottomBorder * 0.48
  );

  ctx.restore();
}
