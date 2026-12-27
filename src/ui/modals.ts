import type {
  BoosterId,
  PolaroidData,
  SaveData,
  SettingsData,
  ShopOfferDef,
} from '../core/types';
import { BOOSTER_LIST, SECOND_CHANCE_GEM_COST } from '../data/boosters';
import { SHOP_OFFERS } from '../data/missions';
import { getShopOfferCooldownRemaining } from '../game/progression';
import { escapeHtml, safeImageDataUrl, trapFocus, type ModalHandle } from './dom';
import { boosterIcon, formatSpacedNumber, ICONS } from './icons';

function formatShopCooldown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Ad-free Shop panel rendered inside the main menu center slot. Returns cleanup function. */
export function renderShopPanel(
  container: HTMLElement,
  save: SaveData,
  onRedeemOffer: (offer: ShopOfferDef) => void
): () => void {
  const wrap = document.createElement('div');
  wrap.className = 'hcr-shop-wrap';
  wrap.setAttribute('data-panel', 'shop');

  const banner = document.createElement('div');
  banner.className = 'hcr-shop-banner';
  banner.textContent = 'GARAGE SUPPLY SHOP — 100% AD-FREE IN-GAME EXCHANGE';
  wrap.appendChild(banner);

  const grid = document.createElement('div');
  grid.className = 'hcr-shop-grid';

  const now = Date.now();
  let hasActiveCooldown = false;

  for (const offer of SHOP_OFFERS) {
    const isFree = offer.costCurrency === 'free';
    const remMs = isFree ? getShopOfferCooldownRemaining(save, offer.id, now) : 0;
    const freeReady = isFree && remMs <= 0;
    if (isFree && !freeReady) hasActiveCooldown = true;

    const canAfford = isFree
      ? freeReady
      : offer.costCurrency === 'coins'
        ? save.coins >= offer.costAmount
        : save.gems >= offer.costAmount;

    const card = document.createElement('div');
    card.className = `hcr-shop-card ${isFree ? 'bonus' : ''}`;
    card.setAttribute('data-shop-offer', offer.id);

    const iconHtml = isFree
      ? ICONS.shopCrate
      : offer.reward.coins > 0
        ? ICONS.coinStack
        : offer.reward.gems > 0
          ? ICONS.gemCluster
          : ICONS.paint;

    const rewardSummary = [
      offer.reward.coins > 0 ? `+${formatSpacedNumber(offer.reward.coins)} COINS` : '',
      offer.reward.gems > 0 ? `+${formatSpacedNumber(offer.reward.gems)} GEMS` : '',
      offer.reward.paintTokens > 0 ? `+${formatSpacedNumber(offer.reward.paintTokens)} PAINT` : '',
    ]
      .filter(Boolean)
      .join(' • ');

    let btnInner = '';
    if (isFree) {
      btnInner = freeReady
        ? 'CLAIM FREE'
        : `<span class="js-shop-cd" data-offer-id="${escapeHtml(offer.id)}">${formatShopCooldown(remMs)}</span>`;
    } else {
      const ico = offer.costCurrency === 'coins' ? ICONS.coin : ICONS.gem;
      btnInner = `<span class="mini-ico">${ico}</span><span>${escapeHtml(formatSpacedNumber(offer.costAmount))}</span>`;
    }

    card.innerHTML = `
      <div class="hcr-shop-card-icon">${iconHtml}</div>
      <div class="hcr-shop-card-title">${escapeHtml(offer.title)}</div>
      <div class="hcr-shop-card-desc">${escapeHtml(rewardSummary)}</div>
      <button type="button" class="hcr-btn ${isFree && freeReady ? 'gold' : canAfford ? 'primary' : ''} js-redeem" ${canAfford ? '' : 'disabled'}>
        ${btnInner}
      </button>
    `;

    const btn = card.querySelector('.js-redeem') as HTMLButtonElement;
    btn.addEventListener('click', () => {
      if (!canAfford || btn.disabled) return;
      btn.disabled = true;
      onRedeemOffer(offer);
    });
    grid.appendChild(card);
  }

  wrap.appendChild(grid);
  container.innerHTML = '';
  container.appendChild(wrap);

  let timer = 0;
  if (hasActiveCooldown) {
    timer = window.setInterval(() => {
      if (!wrap.isConnected) {
        window.clearInterval(timer);
        return;
      }
      const tickNow = Date.now();
      wrap.querySelectorAll<HTMLElement>('.js-shop-cd').forEach((el) => {
        const offerId = el.dataset.offerId;
        if (!offerId) return;
        const left = getShopOfferCooldownRemaining(save, offerId, tickNow);
        if (left <= 0) {
          const btn = el.closest('button') as HTMLButtonElement | null;
          if (btn) {
            btn.disabled = false;
            btn.classList.add('gold');
            btn.textContent = 'CLAIM FREE';
          }
          window.clearInterval(timer);
        } else {
          el.textContent = formatShopCooldown(left);
        }
      });
    }, 1000);
  }

  return () => {
    if (timer) window.clearInterval(timer);
  };
}

/** Buy Booster modal matching 12_booster_popup.jpg */
export function openBoosterModal(
  host: HTMLElement,
  getSave: () => SaveData,
  onBuy: (boosterId: BoosterId, qty: number) => boolean,
  onClose: () => void
): ModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'buy-booster');

  let selectedId: BoosterId = 'nitro';
  let qty = 1;
  let closed = false;
  let releaseFocus = () => {};

  const render = () => {
    const save = getSave();
    const def = BOOSTER_LIST.find((b) => b.id === selectedId) ?? BOOSTER_LIST[0];
    const totalGemCost = def.gemCost * qty;
    const canAfford = save.gems >= totalGemCost;

    backdrop.innerHTML = `
      <div class="hcr-modal-panel" role="dialog" aria-modal="true" aria-label="Buy Booster">
        <div class="hcr-modal-header">
          <span class="hcr-modal-header-left">${ICONS.gem}</span>
          <h2 class="hcr-modal-title">BUY BOOSTER?</h2>
          <button type="button" class="hcr-modal-close js-close" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="hcr-modal-body">
          <p class="hcr-booster-desc-top">SELECT A CONSUMABLE BOOSTER YOU WANT TO USE IN GAME</p>
          <div class="hcr-booster-strip">
            ${BOOSTER_LIST.map((b) => {
              const owned = save.boosters[b.id] ?? 0;
              return `
                <button type="button" class="hcr-booster-tile ${b.id === selectedId ? 'active' : ''}"
                  data-booster-id="${escapeHtml(b.id)}" aria-label="${escapeHtml(b.name)}" aria-pressed="${b.id === selectedId}">
                  ${boosterIcon(b.id)}
                  <span class="hcr-booster-owned">${escapeHtml(owned)}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="hcr-booster-copy">${escapeHtml(def.name)}: ${escapeHtml(def.description)}</div>
          <div class="hcr-qty-row">
            <button type="button" class="hcr-qty-btn js-minus" aria-label="Decrease quantity">-</button>
            <span class="hcr-qty-val js-qty">${qty}</span>
            <button type="button" class="hcr-qty-btn js-plus" aria-label="Increase quantity">+</button>
          </div>
          <div class="hcr-center-action">
            <button type="button" class="hcr-btn ${canAfford ? 'primary' : 'red'} js-buy" data-booster-buy>
              <span class="mini-ico">${ICONS.gem}</span>
              <span>${escapeHtml(formatSpacedNumber(totalGemCost))}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector('.js-close')!.addEventListener('click', close);
    backdrop.querySelectorAll('.hcr-booster-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        selectedId = (tile as HTMLElement).dataset.boosterId as BoosterId;
        qty = 1;
        render();
      });
    });
    backdrop.querySelector('.js-minus')!.addEventListener('click', () => {
      if (qty > 1) {
        qty--;
        render();
      }
    });
    backdrop.querySelector('.js-plus')!.addEventListener('click', () => {
      if (qty < 10) {
        qty++;
        render();
      }
    });
    backdrop.querySelector('.js-buy')!.addEventListener('click', () => {
      if (onBuy(selectedId, qty)) {
        render();
      }
    });
  };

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

  render();
  host.appendChild(backdrop);
  releaseFocus = trapFocus(backdrop);
  return { el: backdrop, close };
}

/** Pause modal with live Music/Sounds toggles and Resume / Restart / Tune / Menu */
export function openPauseModal(
  host: HTMLElement,
  getSave: () => SaveData,
  callbacks: {
    onResume: () => void;
    onRestart: () => void;
    onTune: () => void;
    onMenu: () => void;
    onToggleSetting: (key: 'music' | 'sounds', value: SettingsData['music']) => void;
  }
): ModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'pause');

  let closed = false;
  let releaseFocus = () => {};

  const render = () => {
    const s = getSave().settings;
    backdrop.innerHTML = `
      <div class="hcr-modal-panel" role="dialog" aria-modal="true" aria-label="Paused">
        <div class="hcr-modal-header">
          <h2 class="hcr-modal-title">PAUSED</h2>
          <button type="button" class="hcr-modal-close js-resume" aria-label="Resume">${ICONS.close}</button>
        </div>
        <div class="hcr-modal-body" style="display:flex;flex-direction:column;gap:12px;">
          <div class="hcr-settings-row">
            <span class="hcr-settings-label">MUSIC</span>
            <button type="button" class="hcr-toggle js-toggle-music" role="switch" aria-checked="${s.music}" aria-label="Music">
              <span class="hcr-toggle-knob"></span>
            </button>
          </div>
          <div class="hcr-settings-row">
            <span class="hcr-settings-label">SOUNDS</span>
            <button type="button" class="hcr-toggle js-toggle-sounds" role="switch" aria-checked="${s.sounds}" aria-label="Sounds">
              <span class="hcr-toggle-knob"></span>
            </button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px;">
            <button type="button" class="hcr-btn green js-resume-btn">RESUME</button>
            <button type="button" class="hcr-btn primary js-restart-btn">RESTART</button>
            <button type="button" class="hcr-btn gold js-tune-btn">TUNE</button>
            <button type="button" class="hcr-btn js-menu-btn">MENU</button>
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector('.js-resume')!.addEventListener('click', callbacks.onResume);
    backdrop.querySelector('.js-resume-btn')!.addEventListener('click', callbacks.onResume);
    backdrop.querySelector('.js-restart-btn')!.addEventListener('click', callbacks.onRestart);
    backdrop.querySelector('.js-tune-btn')!.addEventListener('click', callbacks.onTune);
    backdrop.querySelector('.js-menu-btn')!.addEventListener('click', callbacks.onMenu);
    backdrop.querySelector('.js-toggle-music')!.addEventListener('click', () => {
      callbacks.onToggleSetting('music', !getSave().settings.music);
      render();
    });
    backdrop.querySelector('.js-toggle-sounds')!.addEventListener('click', () => {
      callbacks.onToggleSetting('sounds', !getSave().settings.sounds);
      render();
    });
  };

  const close = () => {
    if (closed) return;
    closed = true;
    releaseFocus();
    backdrop.remove();
  };

  render();
  host.appendChild(backdrop);
  releaseFocus = trapFocus(backdrop);
  return { el: backdrop, close };
}

/** Ad-free Second Chance gem revive modal (once per run) */
export function openSecondChanceModal(
  host: HTMLElement,
  save: SaveData,
  reason: 'driver_down' | 'out_of_fuel' | 'quit',
  callbacks: {
    onRevive: () => void;
    onSkip: () => void;
  }
): ModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'second-chance');

  const canAfford = save.gems >= SECOND_CHANCE_GEM_COST;
  const label = reason === 'out_of_fuel' ? 'OUT OF FUEL!' : 'DRIVER DOWN!';

  backdrop.innerHTML = `
    <div class="hcr-modal-panel" role="dialog" aria-modal="true" aria-label="Second Chance">
      <div class="hcr-modal-header">
        <h2 class="hcr-modal-title">SECOND CHANCE?</h2>
        <button type="button" class="hcr-modal-close js-skip" aria-label="Skip">${ICONS.close}</button>
      </div>
      <div class="hcr-modal-body" style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
        <div style="font-size:1.45rem;color:#fca5a5;" class="outlined-sm">${label}</div>
        <div style="font-family:var(--font-ui);font-size:0.95rem;font-weight:700;color:#e2eef5;">
          Upright your vehicle and refill half your fuel tank to keep this run alive!
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;">
          <button type="button" class="hcr-btn ${canAfford ? 'green' : ''} js-revive" ${canAfford ? '' : 'disabled'}>
            <span class="mini-ico">${ICONS.gem}</span>
            <span>REVIVE (${SECOND_CHANCE_GEM_COST})</span>
          </button>
          <button type="button" class="hcr-btn js-skip-btn">SKIP</button>
        </div>
      </div>
    </div>
  `;

  backdrop.querySelector('.js-skip')!.addEventListener('click', callbacks.onSkip);
  backdrop.querySelector('.js-skip-btn')!.addEventListener('click', callbacks.onSkip);
  const reviveBtn = backdrop.querySelector('.js-revive') as HTMLButtonElement | null;
  if (reviveBtn && canAfford) {
    reviveBtn.addEventListener('click', callbacks.onRevive);
  }

  let closed = false;
  let releaseFocus = () => {};

  const close = () => {
    if (closed) return;
    closed = true;
    releaseFocus();
    backdrop.remove();
  };

  host.appendChild(backdrop);
  releaseFocus = trapFocus(backdrop);
  return { el: backdrop, close };
}

/** Game Over Polaroid Snapshot screen matching 10_gameover_polaroid.jpg */
export function openGameOverOverlay(
  host: HTMLElement,
  polaroid: PolaroidData,
  callbacks: {
    onRetry: () => void;
    onTune: () => void;
    onMenu: () => void;
  }
): ModalHandle {
  const overlay = document.createElement('div');
  overlay.className = 'hcr-gameover-overlay';
  overlay.setAttribute('data-modal', 'gameover');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Game Over');

  const reasonText =
    polaroid.reason === 'out_of_fuel'
      ? 'OUT OF FUEL'
      : polaroid.reason === 'quit'
        ? 'RUN ENDED'
        : 'DRIVER DOWN';

  const stuntTags = [
    `${polaroid.stunts.nitroUsed}x NITRO BOOSTER`,
    polaroid.stunts.airTimeCount > 0 ? `${polaroid.stunts.airTimeCount}x AIR TIME` : '',
    polaroid.stunts.flips > 0 ? `${polaroid.stunts.flips}x FLIP` : '',
    polaroid.stunts.backflips > 0 ? `${polaroid.stunts.backflips}x BACKFLIP` : '',
    polaroid.stunts.neckFlips > 0 ? `${polaroid.stunts.neckFlips}x NECK FLIP` : '',
  ].filter(Boolean);

  const safePhotoUrl = safeImageDataUrl(polaroid.dataUrl);
  const stageName = escapeHtml(polaroid.stageName);

  overlay.innerHTML = `
    <div class="hcr-gameover-layout">
      <div class="hcr-polaroid">
        <div class="hcr-polaroid-photo">
          ${safePhotoUrl ? `<img src="${safePhotoUrl}" alt="Crash snapshot at ${Math.floor(polaroid.distance)}m" />` : ''}
          <div class="hcr-polaroid-stamp-top">
            <div class="hcr-polaroid-brand">CLAUDE CLIMB<br/>RACING</div>
            <div class="hcr-polaroid-dist">
              ${Math.floor(polaroid.distance)}m
              <div class="hcr-polaroid-sub">IN ${stageName}</div>
              <div class="hcr-polaroid-sub">(best: ${Math.floor(polaroid.bestDistance)}m)</div>
            </div>
          </div>
          <div class="hcr-polaroid-stunts">
            ${stuntTags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}
          </div>
        </div>
        <div class="hcr-polaroid-foot">
          <span>${stageName}</span>
          <span>SNAPSHOT</span>
        </div>
      </div>

      <div class="hcr-gameover-stats">
        <h2 class="hcr-go-reason">${reasonText}</h2>
        <div class="hcr-go-row">
          <span class="mini-ico">${ICONS.zigzagArrow}</span>
          <span>DISTANCE: ${Math.floor(polaroid.distance)}m${polaroid.isNewBest ? `<span class="hcr-go-newbest">NEW BEST!</span>` : ''}</span>
        </div>
        <div class="hcr-go-row">
          <span class="mini-ico">${ICONS.gem}</span>
          <span>+${escapeHtml(formatSpacedNumber(polaroid.gemsEarned))} GEMS</span>
        </div>
        <div class="hcr-go-row">
          <span class="mini-ico">${ICONS.coin}</span>
          <span>+${escapeHtml(formatSpacedNumber(polaroid.coinsEarned))} COINS</span>
        </div>
        ${
          polaroid.stunts.bonusCoins > 0
            ? `<div class="hcr-go-bonus-list">
                 <span class="hcr-go-chip">STUNT BONUS: +${escapeHtml(formatSpacedNumber(polaroid.stunts.bonusCoins))}</span>
               </div>`
            : ''
        }
        <div class="hcr-go-actions">
          <button type="button" class="hcr-btn green js-retry">RETRY</button>
          <button type="button" class="hcr-btn gold js-tune">TUNE</button>
          <button type="button" class="hcr-btn primary js-menu">MENU</button>
        </div>
      </div>
    </div>
  `;

  overlay.querySelector('.js-retry')!.addEventListener('click', callbacks.onRetry);
  overlay.querySelector('.js-tune')!.addEventListener('click', callbacks.onTune);
  overlay.querySelector('.js-menu')!.addEventListener('click', callbacks.onMenu);

  let closed = false;
  let releaseFocus = () => {};

  const close = () => {
    if (closed) return;
    closed = true;
    releaseFocus();
    overlay.remove();
  };

  host.appendChild(overlay);
  releaseFocus = trapFocus(overlay);
  return { el: overlay, close };
}
