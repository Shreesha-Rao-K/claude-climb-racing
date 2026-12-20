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
  PET_LIST,
} from '../data/customization';
import type { PreviewDrawHooks } from './carousels';
import {
  driverThumbSvg,
  formatSpacedNumber,
  ICONS,
  pedalThumbSvg,
  petThumbSvg,
  vehicleMiniSvg,
} from './icons';

export interface CustomizeModalCallbacks {
  onBuyOrEquip: (
    category: CustomCategory,
    itemId: string
  ) => { ok: boolean; reason?: string };
  onClose: () => void;
}

const CATEGORY_LABELS: Record<CustomCategory, string> = {
  vehicle: 'PAINT',
  driver: 'DRIVER',
  pets: 'PETS',
  pedals: 'PEDALS',
};

/** Full-screen Customize overlay matching 22_custom_pedals.jpg & 23_custom_gauges.jpg */
export function openCustomizeModal(
  host: HTMLElement,
  getSave: () => SaveData,
  hooks: PreviewDrawHooks,
  callbacks: CustomizeModalCallbacks
): HTMLElement {
  const overlay = document.createElement('div');
  overlay.className = 'hcr-custom-overlay';
  overlay.setAttribute('data-modal', 'customize');

  let activeCategory: CustomCategory = 'vehicle';
  let previewPaint: PaintId = getSave().custom.equipped.paint[getSave().selectedVehicle];
  let previewDriver: DriverSkinId = getSave().custom.equipped.driver;
  let previewPet: PetId = getSave().custom.equipped.pet;
  let previewPedal: PedalSkinId = getSave().custom.equipped.pedal;
  let rafId = 0;

  const paintPreview = (canvas: HTMLCanvasElement, time: number) => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width || 360));
    const h = Math.max(140, Math.round(rect.height || 240));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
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
    const vId = save.selectedVehicle;
    if (activeCategory === 'vehicle') {
      return PAINT_LIST.map((item) => {
        const owned = save.custom.ownedPaints.includes(item.id);
        const equipped = save.custom.equipped.paint[vId] === item.id;
        return `
          <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''}"
            data-custom-item="${item.id}" title="${item.name}">
            <div class="hcr-custom-item-art">
              <div class="hcr-custom-paint-chip" style="background:linear-gradient(135deg, ${item.primary} 0%, ${item.secondary} 100%);"></div>
            </div>
            ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
            <span class="hcr-custom-cost">${owned ? (equipped ? 'EQUIPPED' : 'OWNED') : `${formatSpacedNumber(item.paintCost)}<span class="mini-ico">${ICONS.paint}</span>`}</span>
          </button>`;
      }).join('');
    }
    if (activeCategory === 'driver') {
      return DRIVER_SKIN_LIST.map((item) => {
        const owned = save.custom.ownedDrivers.includes(item.id);
        const equipped = save.custom.equipped.driver === item.id;
        return `
          <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''}"
            data-custom-item="${item.id}" title="${item.name}">
            <div class="hcr-custom-item-art">${driverThumbSvg(item.id)}</div>
            ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
            <span class="hcr-custom-cost">${owned ? (equipped ? 'EQUIPPED' : 'OWNED') : `${formatSpacedNumber(item.paintCost)}<span class="mini-ico">${ICONS.paint}</span>`}</span>
          </button>`;
      }).join('');
    }
    if (activeCategory === 'pets') {
      return PET_LIST.map((item) => {
        const owned = save.custom.ownedPets.includes(item.id);
        const equipped = save.custom.equipped.pet === item.id;
        return `
          <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''}"
            data-custom-item="${item.id}" title="${item.name}">
            <div class="hcr-custom-item-art">${petThumbSvg(item.id)}</div>
            ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
            <span class="hcr-custom-cost">${owned ? (equipped ? 'EQUIPPED' : 'OWNED') : `${formatSpacedNumber(item.paintCost)}<span class="mini-ico">${ICONS.paint}</span>`}</span>
          </button>`;
      }).join('');
    }
    return PEDAL_SKIN_LIST.map((item) => {
      const owned = save.custom.ownedPedals.includes(item.id);
      const equipped = save.custom.equipped.pedal === item.id;
      return `
        <button type="button" class="hcr-custom-item ${equipped ? 'equipped' : owned ? 'owned' : ''}"
          data-custom-item="${item.id}" title="${item.name}">
          <div class="hcr-custom-item-art">${pedalThumbSvg(item.id)}</div>
          ${!owned ? `<span class="hcr-custom-lock">${ICONS.lock}</span>` : ''}
          <span class="hcr-custom-cost">${owned ? (equipped ? 'EQUIPPED' : 'OWNED') : `${formatSpacedNumber(item.paintCost)}<span class="mini-ico">${ICONS.paint}</span>`}</span>
        </button>`;
    }).join('');
  };

  let pendingSelectionId: string | null = null;

  const render = () => {
    const save = getSave();
    const vId = save.selectedVehicle;

    overlay.innerHTML = `
      <div class="hcr-garage-grid" aria-hidden="true"></div>
      <div class="hcr-spotlights" aria-hidden="true"></div>
      <div class="hcr-mountains" aria-hidden="true"></div>

      <div class="hcr-custom-layout">
        <div class="hcr-custom-tabs" role="tablist" aria-label="Customize categories">
          <button type="button" class="hcr-custom-tab ${activeCategory === 'vehicle' ? 'active' : ''}" data-cat="vehicle" aria-label="Vehicle Paint" title="Vehicle Paint">
            ${vehicleMiniSvg(vId)}
          </button>
          <button type="button" class="hcr-custom-tab ${activeCategory === 'driver' ? 'active' : ''}" data-cat="driver" aria-label="Driver" title="Driver">
            ${ICONS.driverHead}
          </button>
          <button type="button" class="hcr-custom-tab ${activeCategory === 'pets' ? 'active' : ''}" data-cat="pets" aria-label="Pets" title="Pets">
            ${ICONS.paw}
          </button>
          <button type="button" class="hcr-custom-tab ${activeCategory === 'pedals' ? 'active' : ''}" data-cat="pedals" aria-label="Pedals" title="Pedals">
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
            <span>${formatSpacedNumber(save.paintTokens)}</span>
          </div>
          <div class="hcr-custom-canvas-wrap">
            <canvas id="custom-preview-canvas" width="420" height="240"></canvas>
          </div>
          <div class="hcr-custom-actions">
            <button type="button" class="hcr-btn js-back">BACK</button>
            <button type="button" class="hcr-btn primary js-apply">APPLY</button>
          </div>
        </section>
      </div>
    `;

    overlay.querySelectorAll('.hcr-custom-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeCategory = (tab as HTMLElement).dataset.cat as CustomCategory;
        pendingSelectionId = null;
        render();
      });
    });

    overlay.querySelectorAll('.hcr-custom-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.customItem!;
        pendingSelectionId = id;
        if (activeCategory === 'vehicle') previewPaint = id as PaintId;
        if (activeCategory === 'driver') previewDriver = id as DriverSkinId;
        if (activeCategory === 'pets') previewPet = id as PetId;
        if (activeCategory === 'pedals') previewPedal = id as PedalSkinId;
        const result = callbacks.onBuyOrEquip(activeCategory, id);
        if (result.ok) {
          render();
        } else {
          pendingSelectionId = null;
        }
      });
    });

    overlay.querySelector('.js-back')!.addEventListener('click', close);
    overlay.querySelector('.js-apply')!.addEventListener('click', () => {
      if (pendingSelectionId) {
        callbacks.onBuyOrEquip(activeCategory, pendingSelectionId);
      }
      close();
    });

    const canvas = overlay.querySelector('#custom-preview-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      paintPreview(canvas, performance.now() / 1000);
    }
  };

  const animate = (now: number) => {
    const canvas = overlay.querySelector('#custom-preview-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      paintPreview(canvas, now / 1000);
    }
    rafId = window.requestAnimationFrame(animate);
  };

  const close = () => {
    window.cancelAnimationFrame(rafId);
    overlay.remove();
    callbacks.onClose();
  };

  // Silence unused var lint while keeping pedal preview ready
  void previewPedal;

  render();
  host.appendChild(overlay);
  rafId = window.requestAnimationFrame(animate);
  return overlay;
}
