import type { SaveData, StageId, VehicleId } from '../core/types';
import { PAINTS_BY_ID } from '../data/customization';
import { countClaimableMissions } from '../game/progression';
import { formatSpacedNumber, ICONS, vehicleMiniSvg } from './icons';

export type MenuTab = 'shop' | 'stage' | 'vehicle' | 'tune';

export interface MenuShellCallbacks {
  onSelectTab: (tab: MenuTab) => void;
  onStartRun: () => void;
  onOpenCustomize: () => void;
  onOpenBoosters: () => void;
  onOpenMissions: () => void;
  onOpenAchievements: () => void;
  onOpenSettings: () => void;
}

export interface MenuShellHandles {
  root: HTMLElement;
  center: HTMLElement;
  updateHeader: (save: SaveData, activeTab: MenuTab) => void;
  show: () => void;
  hide: () => void;
}

export function createMenuShell(callbacks: MenuShellCallbacks): MenuShellHandles {
  const root = document.createElement('div');
  root.className = 'hcr-menu-root hidden';
  root.setAttribute('data-screen', 'menu');

  root.innerHTML = `
    <div class="hcr-garage-grid" aria-hidden="true"></div>
    <div class="hcr-spotlights" aria-hidden="true"></div>
    <div class="hcr-mountains" aria-hidden="true"></div>

    <header class="hcr-topbar">
      <div class="hcr-currencies" aria-label="Player currencies">
        <div class="hcr-currency-row outlined" data-testid="currency-coins">
          <span class="icon">${ICONS.coin}</span>
          <span class="js-coins">0</span>
        </div>
        <div class="hcr-currency-row outlined" data-testid="currency-gems">
          <span class="icon">${ICONS.gem}</span>
          <span class="js-gems">0</span>
        </div>
        <div class="hcr-currency-row outlined" data-testid="currency-paint">
          <span class="icon">${ICONS.paint}</span>
          <span class="js-paint">0</span>
        </div>
      </div>

      <div class="hcr-topbar-actions">
        <button type="button" class="hcr-top-icon-btn js-btn-customize" title="Customize" aria-label="Customize">
          ${ICONS.palette}
        </button>
        <button type="button" class="hcr-top-icon-btn hcr-top-nitro-btn js-btn-boosters" title="Buy Boosters" aria-label="Buy Boosters">
          ${ICONS.nitroBottle}
          <span class="hcr-plus-badge" aria-hidden="true">+</span>
          <span class="hcr-nitro-count js-nitro-count">0</span>
        </button>
        <button type="button" class="hcr-top-icon-btn js-btn-missions" title="Daily Missions" aria-label="Daily Missions">
          ${ICONS.clipboard}
          <span class="hcr-notif-badge js-mission-badge hidden">0</span>
        </button>
        <button type="button" class="hcr-top-icon-btn js-btn-achievements" title="Achievements" aria-label="Achievements">
          ${ICONS.trophy}
        </button>
        <button type="button" class="hcr-top-icon-btn js-btn-settings" title="Settings" aria-label="Settings">
          ${ICONS.gear}
        </button>
      </div>
    </header>

    <main class="hcr-menu-center js-menu-center"></main>

    <nav class="hcr-bottombar" aria-label="Main Menu Tabs">
      <div class="hcr-bottombar-tabs" role="tablist" aria-label="Garage sections">
        <button type="button" class="hcr-tab-btn outlined js-tab" role="tab" data-tab="shop" aria-selected="false">
          <span class="hcr-tab-float-ico">${ICONS.tabShop}</span>
          <span>SHOP</span>
        </button>
        <button type="button" class="hcr-tab-btn outlined js-tab" role="tab" data-tab="stage" aria-selected="false">
          <span class="hcr-tab-float-ico js-stage-tab-ico">${ICONS.tabStage}</span>
          <span>STAGE</span>
        </button>
        <button type="button" class="hcr-tab-btn outlined js-tab active" role="tab" data-tab="vehicle" aria-selected="true" aria-current="page">
          <span class="hcr-tab-float-ico wide js-vehicle-tab-ico">${vehicleMiniSvg('hill_climber')}</span>
          <span>VEHICLE</span>
        </button>
        <button type="button" class="hcr-tab-btn outlined js-tab" role="tab" data-tab="tune" aria-selected="false">
          <span class="hcr-tab-float-ico">${ICONS.wrench}</span>
          <span>TUNE</span>
        </button>
      </div>
      <button type="button" class="hcr-tab-btn start-btn outlined js-btn-start">
        <span class="hcr-tab-float-ico">${ICONS.playTri}</span>
        <span>START</span>
      </button>
    </nav>
  `;

  const center = root.querySelector('.js-menu-center') as HTMLElement;
  const coinsEl = root.querySelector('.js-coins') as HTMLElement;
  const gemsEl = root.querySelector('.js-gems') as HTMLElement;
  const paintEl = root.querySelector('.js-paint') as HTMLElement;
  const nitroCountEl = root.querySelector('.js-nitro-count') as HTMLElement;
  const missionBadge = root.querySelector('.js-mission-badge') as HTMLElement;
  const vehicleTabIco = root.querySelector('.js-vehicle-tab-ico') as HTMLElement;
  const tabButtons = Array.from(root.querySelectorAll('.js-tab')) as HTMLButtonElement[];

  let lastVehicleKey = '';

  root.querySelector('.js-btn-customize')!.addEventListener('click', callbacks.onOpenCustomize);
  root.querySelector('.js-btn-boosters')!.addEventListener('click', callbacks.onOpenBoosters);
  root.querySelector('.js-btn-missions')!.addEventListener('click', callbacks.onOpenMissions);
  root.querySelector('.js-btn-achievements')!.addEventListener('click', callbacks.onOpenAchievements);
  root.querySelector('.js-btn-settings')!.addEventListener('click', callbacks.onOpenSettings);
  root.querySelector('.js-btn-start')!.addEventListener('click', callbacks.onStartRun);

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as MenuTab;
      if (tab) callbacks.onSelectTab(tab);
    });
  }

  function updateHeader(save: SaveData, activeTab: MenuTab): void {
    coinsEl.textContent = formatSpacedNumber(save.coins);
    gemsEl.textContent = formatSpacedNumber(save.gems);
    paintEl.textContent = formatSpacedNumber(save.paintTokens);
    nitroCountEl.textContent = String(save.boosters.nitro ?? 0);

    const claimable = countClaimableMissions(save);
    if (claimable > 0) {
      missionBadge.textContent = String(claimable);
      missionBadge.classList.remove('hidden');
    } else {
      missionBadge.classList.add('hidden');
    }

    const vId: VehicleId = save.selectedVehicle;
    const paintId = save.custom.equipped.paint[vId];
    const paintCustom = Boolean(save.custom.equipped.paintCustomized?.[vId]);
    const paintHex = paintCustom ? PAINTS_BY_ID[paintId]?.primary : undefined;
    const key = `${vId}:${paintCustom ? paintId : 'factory'}:${paintHex ?? ''}`;
    if (key !== lastVehicleKey) {
      lastVehicleKey = key;
      vehicleTabIco.innerHTML = vehicleMiniSvg(vId, paintHex);
    }

    const stageId: StageId = save.selectedStage;
    const stageTab = tabButtons.find((b) => b.dataset.tab === 'stage');
    if (stageTab) stageTab.setAttribute('aria-label', `STAGE (${stageId})`);
    const vehicleTab = tabButtons.find((b) => b.dataset.tab === 'vehicle');
    if (vehicleTab) vehicleTab.setAttribute('aria-label', `VEHICLE (${vId})`);

    for (const btn of tabButtons) {
      const isActive = btn.dataset.tab === activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      if (isActive) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }
  }

  return {
    root,
    center,
    updateHeader,
    show: () => root.classList.remove('hidden'),
    hide: () => root.classList.add('hidden'),
  };
}
