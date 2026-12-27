import type { DriverSkinId, PaintId, PetId, SaveData, StageId, VehicleId } from '../core/types';
import { STAGE_LIST } from '../data/stages';
import { VEHICLE_LIST } from '../data/vehicles';
import { escapeHtml } from './dom';
import { formatSpacedNumber, ICONS } from './icons';

export interface PreviewDrawHooks {
  drawVehiclePreview: (
    canvas: HTMLCanvasElement,
    vehicleId: VehicleId,
    opts?: { paint?: PaintId; driverSkin?: DriverSkinId; pet?: PetId; time?: number; showGround?: boolean }
  ) => void;
  drawStagePreview: (canvas: HTMLCanvasElement, stageId: StageId, time?: number) => void;
}

export interface VehicleCarouselCallbacks {
  onSelectVehicle: (vehicleId: VehicleId) => void;
  onUnlockVehicle: (vehicleId: VehicleId) => void;
  onBrowseIndex: (index: number) => void;
}

export interface StageCarouselCallbacks {
  onSelectStage: (stageId: StageId) => void;
  onUnlockStage: (stageId: StageId) => void;
  onBrowseIndex: (index: number) => void;
}

function sizePreviewCanvas(canvas: HTMLCanvasElement): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(180, Math.round(rect.width || 440));
  const h = Math.max(110, Math.round(rect.height || 240));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const nextW = Math.round(w * dpr);
  const nextH = Math.round(h * dpr);
  if (canvas.width !== nextW || canvas.height !== nextH) {
    canvas.width = nextW;
    canvas.height = nextH;
  }
}

/** Re-sizes and redraws any visible carousel preview canvases on viewport resize/rotate. */
export function redrawVisibleCarouselPreviews(
  container: HTMLElement,
  save: SaveData,
  hooks: PreviewDrawHooks
): void {
  const vCanvases = container.querySelectorAll<HTMLCanvasElement>('canvas[data-preview-vehicle]');
  vCanvases.forEach((canvas) => {
    if (!canvas.isConnected) return;
    const vehicleId = canvas.dataset.previewVehicle as VehicleId;
    sizePreviewCanvas(canvas);
    hooks.drawVehiclePreview(canvas, vehicleId, {
      paint: save.custom.equipped.paint[vehicleId],
      driverSkin: save.custom.equipped.driver,
      pet: save.custom.equipped.pet,
      time: 0.25,
      showGround: true,
    });
  });

  const sCanvases = container.querySelectorAll<HTMLCanvasElement>('canvas[data-preview-stage]');
  sCanvases.forEach((canvas) => {
    if (!canvas.isConnected) return;
    const stageId = canvas.dataset.previewStage as StageId;
    sizePreviewCanvas(canvas);
    hooks.drawStagePreview(canvas, stageId, 0);
  });
}

const CHEVRON_LEFT_SVG = `<svg viewBox="0 0 24 36" class="hcr-svg" aria-hidden="true"><polyline points="18,4 6,18 18,32" fill="none" stroke="#0d1317" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><polyline points="18,4 6,18 18,32" fill="none" stroke="#f8fafc" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHEVRON_RIGHT_SVG = `<svg viewBox="0 0 24 36" class="hcr-svg" aria-hidden="true"><polyline points="6,4 18,18 6,32" fill="none" stroke="#0d1317" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><polyline points="6,4 18,18 6,32" fill="none" stroke="#f8fafc" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function renderVehicleCarousel(
  container: HTMLElement,
  save: SaveData,
  browseIndex: number,
  hooks: PreviewDrawHooks,
  callbacks: VehicleCarouselCallbacks
): void {
  const total = VEHICLE_LIST.length;
  const idx = ((browseIndex % total) + total) % total;
  const prevIdx = (idx - 1 + total) % total;
  const nextIdx = (idx + 1) % total;

  const wrap = document.createElement('div');
  wrap.className = 'hcr-carousel-wrap';
  wrap.setAttribute('data-panel', 'vehicle-carousel');

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'hcr-carousel-arrow prev';
  prevBtn.setAttribute('aria-label', 'Previous vehicle');
  prevBtn.innerHTML = CHEVRON_LEFT_SVG;
  prevBtn.addEventListener('click', () => callbacks.onBrowseIndex(prevIdx));

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'hcr-carousel-arrow next';
  nextBtn.setAttribute('aria-label', 'Next vehicle');
  nextBtn.innerHTML = CHEVRON_RIGHT_SVG;
  nextBtn.addEventListener('click', () => callbacks.onBrowseIndex(nextIdx));

  const track = document.createElement('div');
  track.className = 'hcr-carousel-track';

  const slots: Array<{ index: number; role: 'side' | 'active' }> = [
    { index: prevIdx, role: 'side' },
    { index: idx, role: 'active' },
    { index: nextIdx, role: 'side' },
  ];

  const canvasesToPaint: Array<{ canvas: HTMLCanvasElement; vehicleId: VehicleId }> = [];

  for (const slot of slots) {
    const def = VEHICLE_LIST[slot.index];
    const unlocked = save.unlockedVehicles.includes(def.id);
    const canAfford = save.coins >= def.price;

    const card = document.createElement('div');
    card.className = `hcr-card-slot ${slot.role}`;
    card.setAttribute('data-vehicle-card', def.id);

    const title = document.createElement('div');
    title.className = 'hcr-card-title';
    title.textContent = def.name;

    const frame = document.createElement('div');
    frame.className = 'hcr-preview-frame';

    const canvas = document.createElement('canvas');
    canvas.className = 'hcr-preview-canvas';
    canvas.dataset.previewVehicle = def.id;
    frame.appendChild(canvas);
    canvasesToPaint.push({ canvas, vehicleId: def.id });

    const stats = document.createElement('div');
    stats.className = 'hcr-card-stats';
    stats.innerHTML = `
      <div class="hcr-stat-chip outlined-sm">
        <span class="mini-ico">${ICONS.jerrycan}</span>
        <span>${escapeHtml(def.fuelCap)}</span>
      </div>
      <div class="hcr-stat-chip outlined-sm">
        <span class="mini-ico">${ICONS.gaugeMini}</span>
        <span>${escapeHtml(def.powerRating)}</span>
      </div>
    `;
    frame.appendChild(stats);

    if (!unlocked) {
      const dim = document.createElement('div');
      dim.className = 'hcr-card-locked-dim';
      frame.appendChild(dim);

      const lockBadge = document.createElement('div');
      lockBadge.className = 'hcr-card-lock-badge';
      lockBadge.innerHTML = ICONS.lock;
      frame.appendChild(lockBadge);

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = `hcr-unlock-pill outlined-sm ${canAfford ? '' : 'cant-afford'}`;
      buyBtn.setAttribute('data-unlock-vehicle', def.id);
      buyBtn.innerHTML = `<span class="mini-ico">${ICONS.coin}</span><span>${escapeHtml(formatSpacedNumber(def.price))}</span>`;
      buyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (slot.role !== 'active') {
          callbacks.onBrowseIndex(slot.index);
        } else {
          callbacks.onUnlockVehicle(def.id);
        }
      });
      frame.appendChild(buyBtn);
    }

    card.addEventListener('click', () => {
      if (slot.role === 'side') {
        callbacks.onBrowseIndex(slot.index);
        if (unlocked) callbacks.onSelectVehicle(def.id);
      } else if (unlocked) {
        callbacks.onSelectVehicle(def.id);
      } else {
        callbacks.onUnlockVehicle(def.id);
      }
    });

    card.appendChild(title);
    card.appendChild(frame);
    track.appendChild(card);
    if (slot.role === 'side' && slot.index === prevIdx) {
      track.appendChild(prevBtn);
    } else if (slot.role === 'active') {
      track.appendChild(nextBtn);
    }
  }

  wrap.appendChild(track);
  container.innerHTML = '';
  container.appendChild(wrap);

  requestAnimationFrame(() => {
    for (const item of canvasesToPaint) {
      if (!item.canvas.isConnected) continue;
      sizePreviewCanvas(item.canvas);
      hooks.drawVehiclePreview(item.canvas, item.vehicleId, {
        paint: save.custom.equipped.paint[item.vehicleId],
        driverSkin: save.custom.equipped.driver,
        pet: save.custom.equipped.pet,
        time: 0.25,
        showGround: true,
      });
    }
  });
}

export function renderStageCarousel(
  container: HTMLElement,
  save: SaveData,
  browseIndex: number,
  hooks: PreviewDrawHooks,
  callbacks: StageCarouselCallbacks
): void {
  const totalSlots = STAGE_LIST.length + 1;
  const idx = ((browseIndex % totalSlots) + totalSlots) % totalSlots;
  const prevIdx = (idx - 1 + totalSlots) % totalSlots;
  const nextIdx = (idx + 1) % totalSlots;

  const wrap = document.createElement('div');
  wrap.className = 'hcr-carousel-wrap';
  wrap.setAttribute('data-panel', 'stage-carousel');

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'hcr-carousel-arrow prev';
  prevBtn.setAttribute('aria-label', 'Previous stage');
  prevBtn.innerHTML = CHEVRON_LEFT_SVG;
  prevBtn.addEventListener('click', () => callbacks.onBrowseIndex(prevIdx));

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'hcr-carousel-arrow next';
  nextBtn.setAttribute('aria-label', 'Next stage');
  nextBtn.innerHTML = CHEVRON_RIGHT_SVG;
  nextBtn.addEventListener('click', () => callbacks.onBrowseIndex(nextIdx));

  const track = document.createElement('div');
  track.className = 'hcr-carousel-track';

  const slots: Array<{ index: number; role: 'side' | 'active' }> = [
    { index: prevIdx, role: 'side' },
    { index: idx, role: 'active' },
    { index: nextIdx, role: 'side' },
  ];

  const canvasesToPaint: Array<{ canvas: HTMLCanvasElement; stageId: StageId }> = [];

  for (const slot of slots) {
    const card = document.createElement('div');
    card.className = `hcr-card-slot ${slot.role}`;

    if (slot.index === STAGE_LIST.length) {
      card.setAttribute('data-stage-card', 'unknown');
      const title = document.createElement('div');
      title.className = 'hcr-card-title';
      title.textContent = 'UNKNOWN...';

      const frame = document.createElement('div');
      frame.className = 'hcr-preview-frame hcr-blueprint-card';
      frame.innerHTML = `
        <div class="hcr-blueprint-sub">Complete more stages to unlock</div>
        <div class="hcr-blueprint-q">?</div>
      `;
      card.addEventListener('click', () => {
        if (slot.role === 'side') callbacks.onBrowseIndex(slot.index);
      });
      card.appendChild(title);
      card.appendChild(frame);
      track.appendChild(card);
      if (slot.role === 'side' && slot.index === prevIdx) {
        track.appendChild(prevBtn);
      } else if (slot.role === 'active') {
        track.appendChild(nextBtn);
      }
      continue;
    }

    const def = STAGE_LIST[slot.index];
    const unlocked = save.unlockedStages.includes(def.id);
    const canAfford = save.coins >= def.price;
    const best = Math.floor(save.bestDistances[def.id] ?? 0);
    const reached = best >= def.targetDistance;
    const pct = Math.min(100, (best / Math.max(1, def.targetDistance)) * 100);

    card.setAttribute('data-stage-card', def.id);

    const title = document.createElement('div');
    title.className = 'hcr-card-title';
    title.textContent = def.name;

    const frame = document.createElement('div');
    frame.className = 'hcr-preview-frame';

    const canvas = document.createElement('canvas');
    canvas.className = 'hcr-preview-canvas';
    canvas.dataset.previewStage = def.id;
    frame.appendChild(canvas);
    canvasesToPaint.push({ canvas, stageId: def.id });

    if (unlocked) {
      const badges = document.createElement('div');
      badges.className = 'hcr-stage-badges';
      badges.innerHTML = `
        <div class="hcr-stage-best outlined-sm">
          <span class="mini-ico">${ICONS.crown}</span>
          <span>${best}m</span>
        </div>
        <div class="hcr-stage-target outlined-sm">
          <span class="mini-ico">${ICONS.flag}</span>
          <span>${escapeHtml(def.targetDistance)}m</span>
        </div>
      `;
      frame.appendChild(badges);

      const starbar = document.createElement('div');
      starbar.className = 'hcr-stage-starbar';
      starbar.innerHTML = `
        <span class="hcr-stage-star">${ICONS.star}</span>
        <div class="hcr-stage-progress">
          <div class="hcr-stage-progress-fill" style="width:${pct.toFixed(1)}%"></div>
        </div>
        ${reached ? `<span class="hcr-stage-check">${ICONS.check}</span>` : ''}
      `;
      frame.appendChild(starbar);
    } else {
      const dim = document.createElement('div');
      dim.className = 'hcr-card-locked-dim';
      frame.appendChild(dim);

      const lockBadge = document.createElement('div');
      lockBadge.className = 'hcr-card-lock-badge';
      lockBadge.innerHTML = ICONS.lock;
      frame.appendChild(lockBadge);

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = `hcr-unlock-pill outlined-sm ${canAfford ? '' : 'cant-afford'}`;
      buyBtn.setAttribute('data-unlock-stage', def.id);
      buyBtn.innerHTML = `<span class="mini-ico">${ICONS.coin}</span><span>${escapeHtml(formatSpacedNumber(def.price))}</span>`;
      buyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (slot.role !== 'active') {
          callbacks.onBrowseIndex(slot.index);
        } else {
          callbacks.onUnlockStage(def.id);
        }
      });
      frame.appendChild(buyBtn);
    }

    card.addEventListener('click', () => {
      if (slot.role === 'side') {
        callbacks.onBrowseIndex(slot.index);
        if (unlocked) callbacks.onSelectStage(def.id);
      } else if (unlocked) {
        callbacks.onSelectStage(def.id);
      } else {
        callbacks.onUnlockStage(def.id);
      }
    });

    card.appendChild(title);
    card.appendChild(frame);
    track.appendChild(card);
    if (slot.role === 'side' && slot.index === prevIdx) {
      track.appendChild(prevBtn);
    } else if (slot.role === 'active') {
      track.appendChild(nextBtn);
    }
  }

  wrap.appendChild(track);
  container.innerHTML = '';
  container.appendChild(wrap);

  requestAnimationFrame(() => {
    for (const item of canvasesToPaint) {
      if (!item.canvas.isConnected) continue;
      sizePreviewCanvas(item.canvas);
      hooks.drawStagePreview(item.canvas, item.stageId, 0);
    }
  });
}
