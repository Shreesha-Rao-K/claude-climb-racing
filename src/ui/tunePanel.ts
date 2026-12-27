import type { SaveData, VehicleId } from '../core/types';
import { getUpgradeCost, VEHICLES_BY_ID } from '../data/vehicles';
import { escapeHtml, trapFocus, type ModalHandle } from './dom';
import { formatSpacedNumber, ICONS, tunePartIcon } from './icons';

export interface TunePanelCallbacks {
  onOpenUpgradePopup: (vehicleId: VehicleId, slotIndex: 0 | 1 | 2 | 3) => void;
}

export function renderTunePanel(
  container: HTMLElement,
  save: SaveData,
  callbacks: TunePanelCallbacks
): void {
  const vehicleId = save.selectedVehicle;
  const def = VEHICLES_BY_ID[vehicleId];
  const levels = save.vehicleUpgrades[vehicleId] ?? [1, 1, 1, 1];

  const wrap = document.createElement('div');
  wrap.className = 'hcr-tune-wrap';
  wrap.setAttribute('data-panel', 'tune');

  const label = document.createElement('div');
  label.className = 'hcr-tune-vehicle-label';
  label.textContent = `${def.name} — TUNE PARTS`;
  wrap.appendChild(label);

  const grid = document.createElement('div');
  grid.className = 'hcr-tune-grid';

  def.upgrades.forEach((upg, i) => {
    const slotIndex = i as 0 | 1 | 2 | 3;
    const currentLevel = levels[slotIndex] ?? 1;
    const cost = getUpgradeCost(vehicleId, slotIndex, currentLevel);
    const maxed = cost === null;

    const slot = document.createElement('div');
    slot.className = 'hcr-tune-card-slot';

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'hcr-tune-card';
    card.setAttribute('data-tune-slot', upg.key);
    card.setAttribute('aria-label', `${upg.label} level ${currentLevel} of ${upg.maxLevel}`);

    const barsHtml = Array.from({ length: upg.maxLevel }, (_, segIdx) => {
      const filled = segIdx < currentLevel;
      return `<span class="hcr-tune-seg${filled ? ' filled' : ''}"></span>`;
    }).join('');

    card.innerHTML = `
      <div class="hcr-tune-cost outlined-sm ${maxed ? 'maxed' : ''}">
        ${maxed ? '<span>MAXED</span>' : `<span class="mini-ico">${ICONS.coin}</span><span>${escapeHtml(formatSpacedNumber(cost))}</span>`}
      </div>
      <div class="hcr-tune-body">
        <div class="hcr-tune-bars" aria-hidden="true">${barsHtml}</div>
        <div class="hcr-tune-icon">${tunePartIcon(upg.key)}</div>
        <span class="hcr-tune-part-name">${escapeHtml(upg.label)}</span>
        <span class="hcr-tune-level">${currentLevel}/${upg.maxLevel}</span>
      </div>
    `;

    card.addEventListener('click', () => callbacks.onOpenUpgradePopup(vehicleId, slotIndex));
    slot.appendChild(card);
    grid.appendChild(slot);
  });

  wrap.appendChild(grid);
  container.innerHTML = '';
  container.appendChild(wrap);
}

/** Opens exact Upgrade Detail Popup matching exact_tires_popup.jpg */
export function openUpgradePopup(
  host: HTMLElement,
  save: SaveData,
  vehicleId: VehicleId,
  slotIndex: 0 | 1 | 2 | 3,
  onBuy: () => boolean,
  onClose: () => void
): ModalHandle {
  const def = VEHICLES_BY_ID[vehicleId];
  const upg = def.upgrades[slotIndex];
  const currentLevel = save.vehicleUpgrades[vehicleId]?.[slotIndex] ?? 1;
  const cost = getUpgradeCost(vehicleId, slotIndex, currentLevel);
  const maxed = cost === null;
  const canAfford = cost !== null && save.coins >= cost;

  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'upgrade-popup');

  backdrop.innerHTML = `
    <div class="hcr-modal-panel" role="dialog" aria-modal="true" aria-label="Upgrade ${escapeHtml(upg.label)}">
      <div class="hcr-modal-header">
        <h2 class="hcr-modal-title">UPGRADE ?</h2>
        <button type="button" class="hcr-modal-close js-close" aria-label="Close">${ICONS.close}</button>
      </div>
      <div class="hcr-modal-body hcr-upgrade-popup-body">
        <div class="hcr-upgrade-part-head">
          <h3 class="hcr-upgrade-part-title">${escapeHtml(upg.label)}</h3>
          <p class="hcr-upgrade-part-desc">${escapeHtml(upg.description)}</p>
        </div>
        <div class="hcr-upgrade-big-ico">${tunePartIcon(upg.key)}</div>
        <div class="hcr-upgrade-stats-row outlined-sm">
          <span>LEVEL ${currentLevel} / ${upg.maxLevel}</span>
          ${maxed ? '' : `<span>→ ${currentLevel + 1} / ${upg.maxLevel}</span>`}
        </div>
        <div class="hcr-center-action">
          ${
            maxed
              ? `<button type="button" class="hcr-btn green" disabled>MAX LEVEL</button>`
              : `<button type="button" class="hcr-btn ${canAfford ? 'gold' : 'red'} js-buy" data-upgrade-buy>
                   <span class="mini-ico">${ICONS.coin}</span>
                   <span>${escapeHtml(formatSpacedNumber(cost))}</span>
                 </button>`
          }
        </div>
        ${
          !maxed && !canAfford
            ? `<div class="hcr-upgrade-part-desc" style="color:#fca5a5;">Not enough coins (need ${escapeHtml(formatSpacedNumber(cost - save.coins))} more)</div>`
            : ''
        }
      </div>
    </div>
  `;

  let closed = false;
  let releaseFocus = () => {};

  const close = () => {
    if (closed) return;
    closed = true;
    releaseFocus();
    backdrop.remove();
    onClose();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelector('.js-close')!.addEventListener('click', close);

  const buyBtn = backdrop.querySelector('.js-buy') as HTMLButtonElement | null;
  if (buyBtn) {
    buyBtn.addEventListener('click', () => {
      if (onBuy()) {
        close();
      }
    });
  }

  host.appendChild(backdrop);
  releaseFocus = trapFocus(backdrop);
  return { el: backdrop, close };
}
