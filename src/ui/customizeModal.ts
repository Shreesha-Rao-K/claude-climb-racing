import type {
  CustomCategory,
  DriverSkinId,
  PaintId,
  PedalSkinId,
  PetId,
  SaveData,
} from '../core/types';
import {
  DRIVER_SKIN_LIST,
  PAINT_LIST,
  PEDAL_SKIN_LIST,
  PEDALS_BY_ID,
  PET_LIST,
} from '../data/customization';
import type { PreviewDrawHooks } from './carousels';
import { escapeHtml, trapFocus, type ModalHandle } from './dom';
import {
  driverThumbSvg,
  formatSpacedNumber,
  ICONS,
  pedalThumbSvg,
  petThumbSvg,
  vehicleMiniSvg,
} from './icons';

export interface CustomizeModalCallbacks {
  onUnlockItem: (category: CustomCategory, itemId: string) => { ok: boolean; reason?: string };
  onCommitSelection: (selection: {
    paint: PaintId;
    driver: DriverSkinId;
    pet: PetId;
    pedal: PedalSkinId;
    paintTouched: boolean;
    driverTouched: boolean;
  }) => void;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<CustomCategory, string> = {
  vehicle: 'PAINT',
  driver: 'DRIVER',
  pets: 'PETS',
  pedals: 'PEDALS',
};

/** Full-screen Customize overlay with non-destructive preview, explicit Unlock, and Back/Apply */
export function openCustomizeModal(
  host: HTMLElement,
  getSave: () => SaveData,
  hooks: PreviewDrawHooks,
  callbacks: CustomizeModalCallbacks
): ModalHandle {
  const overlay = document.createElement('div');
  overlay.className = 'hcr-custom-overlay';
  overlay.setAttribute('data-modal', 'customize');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Customize vehicle');

  const initialSave = getSave();
  const vId = initialSave.selectedVehicle;

  let activeCategory: CustomCategory = 'vehicle';
  let previewPaint: PaintId = initialSave.custom.equipped.paint[vId];
  let previewDriver: DriverSkinId = initialSave.custom.equipped.driver;
  let previewPet: PetId = initialSave.custom.equipped.pet;
  let previewPedal: PedalSkinId = initialSave.custom.equipped.pedal;
  let touchedPaint = false;
  let touchedDriver = false;
  let rafId = 0;
  let closed = false;
  let releaseFocus = () => {};

  const isOwned = (save: SaveData, cat: CustomCategory, id: string): boolean => {
    if (cat === 'vehicle') return save.custom.ownedPaints.includes(id as PaintId);
    if (cat === 'driver') return save.custom.ownedDrivers.includes(id as DriverSkinId);
    if (cat === 'pets') return save.custom.ownedPets.includes(id as PetId);
    return save.custom.ownedPedals.includes(id as PedalSkinId);
  };

  const getLockedSelection = (
    save: SaveData
  ): { category: CustomCategory; id: string; name: string; cost: number } | null => {
    if (activeCategory === 'vehicle' && !save.custom.ownedPaints.includes(previewPaint)) {
      const def = PAINT_LIST.find((p) => p.id === previewPaint);
      return def ? { category: 'vehicle', id: def.id, name: def.name, cost: def.paintCost } : null;
    }
    if (activeCategory === 'driver' && !save.custom.ownedDrivers.includes(previewDriver)) {
      const def = DRIVER_SKIN_LIST.find((d) => d.id === previewDriver);
      return def ? { category: 'driver', id: def.id, name: def.name, cost: def.paintCost } : null;
    }
    if (activeCategory === 'pets' && !save.custom.ownedPets.includes(previewPet)) {
      const def = PET_LIST.find((p) => p.id === previewPet);
      return def ? { category: 'pets', id: def.id, name: def.name, cost: def.paintCost } : null;
    }
    if (activeCategory === 'pedals' && !save.custom.ownedPedals.includes(previewPedal)) {
      const def = PEDAL_SKIN_LIST.find((p) => p.id === previewPedal);
      return def ? { category: 'pedals', id: def.id, name: def.name, cost: def.paintCost } : null;
    }
    return null;
  };

  const paintPreview = (canvas: HTMLCanvasElement, time: number) => {
    if (closed || !canvas.isConnected) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(180, Math.round(rect.width || 360));
    const h = Math.max(120, Math.round(rect.height || 240));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const nextW = Math.round(w * dpr);
    const nextH = Math.round(h * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    hooks.drawVehiclePreview(canvas, getSave().selectedVehicle, {
      paint: previewPaint,
      driverSkin: previewDriver,
      pet: previewPet,
      time,
      showGround: false,
    });
  };

  const renderGridItems = (save: SaveData): string => {
    const vehicleId = save.selectedVehicle;
    if (activeCategory === 'vehicle') {
      return PAINT_LIST.map((item) => {
        const owned = save.custom.ownedPaints.includes(item.id);
        const equipped = save.custom.equipped.paint[vehicleId] === item.id;
        const selected = previewPaint === item.id;
        const statusLabel = selected && !owned ? 'PREVIEW' : equipped ? 'EQUIPPED' : owned ? 'OWNED' : '';
        return `
          <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''} ${selected ? 'previewing' : ''}"
            data-custom-item="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}" aria-pressed="${selected}">
            <div class="hcr-custom-item-art">
              <div class="hcr-custom-paint-chip" style="background:linear-gradient(135deg, ${escapeHtml(item.primary)} 0%, ${escapeHtml(item.secondary)} 100%);"></div>
            </div>
            ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
            <span class="hcr-custom-cost">${statusLabel ? escapeHtml(statusLabel) : `${escapeHtml(formatSpacedNumber(item.paintCost))}<span class="mini-ico">${ICONS.paint}</span>`}</span>
          </button>`;
      }).join('');
    }
    if (activeCategory === 'driver') {
      return DRIVER_SKIN_LIST.map((item) => {
        const owned = save.custom.ownedDrivers.includes(item.id);
        const equipped = save.custom.equipped.driver === item.id;
        const selected = previewDriver === item.id;
        const statusLabel = selected && !owned ? 'PREVIEW' : equipped ? 'EQUIPPED' : owned ? 'OWNED' : '';
        return `
          <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''} ${selected ? 'previewing' : ''}"
            data-custom-item="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}" aria-pressed="${selected}">
            <div class="hcr-custom-item-art">${driverThumbSvg(item.id)}</div>
            ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
            <span class="hcr-custom-cost">${statusLabel ? escapeHtml(statusLabel) : `${escapeHtml(formatSpacedNumber(item.paintCost))}<span class="mini-ico">${ICONS.paint}</span>`}</span>
          </button>`;
      }).join('');
    }
    if (activeCategory === 'pets') {
      return PET_LIST.map((item) => {
        const owned = save.custom.ownedPets.includes(item.id);
        const equipped = save.custom.equipped.pet === item.id;
        const selected = previewPet === item.id;
        const statusLabel = selected && !owned ? 'PREVIEW' : equipped ? 'EQUIPPED' : owned ? 'OWNED' : '';
        return `
          <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''} ${selected ? 'previewing' : ''}"
            data-custom-item="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}" aria-pressed="${selected}">
            <div class="hcr-custom-item-art">${petThumbSvg(item.id)}</div>
            ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
            <span class="hcr-custom-cost">${statusLabel ? escapeHtml(statusLabel) : `${escapeHtml(formatSpacedNumber(item.paintCost))}<span class="mini-ico">${ICONS.paint}</span>`}</span>
          </button>`;
      }).join('');
    }
    return PEDAL_SKIN_LIST.map((item) => {
      const owned = save.custom.ownedPedals.includes(item.id);
      const equipped = save.custom.equipped.pedal === item.id;
      const selected = previewPedal === item.id;
      const statusLabel = selected && !owned ? 'PREVIEW' : equipped ? 'EQUIPPED' : owned ? 'OWNED' : '';
      return `
        <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''} ${selected ? 'previewing' : ''}"
          data-custom-item="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}" aria-pressed="${selected}">
          <div class="hcr-custom-item-art">${pedalThumbSvg(item.id)}</div>
          ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
          <span class="hcr-custom-cost">${statusLabel ? escapeHtml(statusLabel) : `${escapeHtml(formatSpacedNumber(item.paintCost))}<span class="mini-ico">${ICONS.paint}</span>`}</span>
        </button>`;
    }).join('');
  };

  const render = () => {
    const save = getSave();
    const curVehicle = save.selectedVehicle;
    const locked = getLockedSelection(save);
    const canAffordLocked = locked ? save.paintTokens >= locked.cost : false;
    const previewPedalDef = PEDALS_BY_ID[previewPedal];

    overlay.innerHTML = `
      <div class="hcr-garage-grid" aria-hidden="true"></div>
      <div class="hcr-spotlights" aria-hidden="true"></div>
      <div class="hcr-mountains" aria-hidden="true"></div>

      <div class="hcr-custom-layout">
        <div class="hcr-custom-tabs" role="tablist" aria-label="Customize categories">
          <button type="button" role="tab" aria-selected="${activeCategory === 'vehicle'}" class="hcr-custom-tab ${activeCategory === 'vehicle' ? 'active' : ''}" data-cat="vehicle" aria-label="Vehicle Paint" title="Vehicle Paint">
            ${vehicleMiniSvg(curVehicle)}
          </button>
          <button type="button" role="tab" aria-selected="${activeCategory === 'driver'}" class="hcr-custom-tab ${activeCategory === 'driver' ? 'active' : ''}" data-cat="driver" aria-label="Driver" title="Driver">
            ${ICONS.driverHead}
          </button>
          <button type="button" role="tab" aria-selected="${activeCategory === 'pets'}" class="hcr-custom-tab ${activeCategory === 'pets' ? 'active' : ''}" data-cat="pets" aria-label="Pets" title="Pets">
            ${ICONS.paw}
          </button>
          <button type="button" role="tab" aria-selected="${activeCategory === 'pedals'}" class="hcr-custom-tab ${activeCategory === 'pedals' ? 'active' : ''}" data-cat="pedals" aria-label="Pedals" title="Pedals">
            ${ICONS.gearPedal}
          </button>
        </div>

        <section class="hcr-custom-panel" aria-label="${CATEGORY_LABELS[activeCategory]}">
          <h2 class="hcr-custom-title">${CATEGORY_LABELS[activeCategory]}</h2>
          <div class="hcr-custom-grid">${renderGridItems(save)}</div>
        </section>

        <section class="hcr-custom-preview-col">
          <div class="hcr-custom-wallet">
            <span class="mini-ico">${ICONS.paint}</span>
            <span>${escapeHtml(formatSpacedNumber(save.paintTokens))}</span>
          </div>
          <div class="hcr-custom-canvas-wrap">
            <canvas id="custom-preview-canvas" width="420" height="240"></canvas>
            ${
              activeCategory === 'pedals'
                ? `<div class="hcr-custom-pedal-preview" data-testid="custom-pedal-preview">
                     <span class="pedal-art">${pedalThumbSvg(previewPedal)}</span>
                     <span class="pedal-name">${escapeHtml(previewPedalDef?.name ?? previewPedal)}</span>
                   </div>`
                : ''
            }
          </div>
          <div class="hcr-custom-footer-stack">
            ${
              locked
                ? `<button type="button" class="hcr-btn ${canAffordLocked ? 'gold' : 'red'} js-unlock" data-testid="custom-unlock-btn">
                     <span>UNLOCK ${escapeHtml(locked.name)}</span>
                     <span class="mini-ico">${ICONS.paint}</span>
                     <span>${escapeHtml(formatSpacedNumber(locked.cost))}</span>
                   </button>`
                : ''
            }
            <div class="hcr-custom-actions">
              <button type="button" class="hcr-btn js-back" data-testid="custom-back-btn">BACK</button>
              <button type="button" class="hcr-btn primary js-apply" data-testid="custom-apply-btn">APPLY</button>
            </div>
          </div>
        </section>
      </div>
    `;

    overlay.querySelectorAll('.hcr-custom-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeCategory = (tab as HTMLElement).dataset.cat as CustomCategory;
        render();
      });
    });

    overlay.querySelectorAll('.hcr-custom-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.customItem!;
        if (activeCategory === 'vehicle') {
          previewPaint = id as PaintId;
          touchedPaint = true;
        }
        if (activeCategory === 'driver') {
          previewDriver = id as DriverSkinId;
          touchedDriver = true;
        }
        if (activeCategory === 'pets') previewPet = id as PetId;
        if (activeCategory === 'pedals') previewPedal = id as PedalSkinId;
        render();
      });
    });

    const unlockBtn = overlay.querySelector('.js-unlock') as HTMLButtonElement | null;
    if (unlockBtn && locked) {
      unlockBtn.addEventListener('click', () => {
        const res = callbacks.onUnlockItem(locked.category, locked.id);
        if (res.ok) {
          render();
        }
      });
    }

    // BACK discards all uncommitted preview selections cleanly
    overlay.querySelector('.js-back')!.addEventListener('click', close);

    // APPLY commits only owned preview selections (keeping saved defaults for unowned previews)
    overlay.querySelector('.js-apply')!.addEventListener('click', () => {
      const latest = getSave();
      const targetV = latest.selectedVehicle;
      const paintOwned = isOwned(latest, 'vehicle', previewPaint);
      const driverOwned = isOwned(latest, 'driver', previewDriver);
      callbacks.onCommitSelection({
        paint: paintOwned ? previewPaint : latest.custom.equipped.paint[targetV],
        driver: driverOwned ? previewDriver : latest.custom.equipped.driver,
        pet: isOwned(latest, 'pets', previewPet)
          ? previewPet
          : latest.custom.equipped.pet,
        pedal: isOwned(latest, 'pedals', previewPedal)
          ? previewPedal
          : latest.custom.equipped.pedal,
        paintTouched: touchedPaint && paintOwned,
        driverTouched: touchedDriver && driverOwned,
      });
      close();
    });

    const canvas = overlay.querySelector('#custom-preview-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      paintPreview(canvas, performance.now() / 1000);
    }
  };

  const animate = (now: number) => {
    if (closed) return;
    const canvas = overlay.querySelector('#custom-preview-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      paintPreview(canvas, now / 1000);
    }
    rafId = window.requestAnimationFrame(animate);
  };

  const close = () => {
    if (closed) return;
    closed = true;
    window.cancelAnimationFrame(rafId);
    releaseFocus();
    overlay.remove();
    callbacks.onClose();
  };

  render();
  host.appendChild(overlay);
  releaseFocus = trapFocus(overlay);
  rafId = window.requestAnimationFrame(animate);
  return { el: overlay, close };
}
