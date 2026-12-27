import type { SaveData, SettingsData } from '../core/types';
import { escapeHtml, trapFocus, type ModalHandle } from './dom';
import { ICONS } from './icons';

export interface SettingsModalCallbacks {
  onChangeSetting: <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => void;
  onOpenAbout: () => void;
  onResetSave: () => void;
  onClose: () => void;
}

/** Settings modal matching exact_settings.jpg (no ads, honest English language display!) */
export function openSettingsModal(
  host: HTMLElement,
  getSave: () => SaveData,
  callbacks: SettingsModalCallbacks
): ModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'settings');

  let disarmTimer = 0;
  let closed = false;
  let releaseFocus = () => {};

  const clearDisarm = () => {
    if (disarmTimer) {
      window.clearTimeout(disarmTimer);
      disarmTimer = 0;
    }
  };

  const render = () => {
    clearDisarm();
    const save = getSave();
    const s = save.settings;

    const toggleRow = (
      key: 'music' | 'sounds' | 'drawDirt' | 'showPedals',
      label: string,
      checked: boolean
    ) => `
      <div class="hcr-settings-row">
        <span class="hcr-settings-label">${label}</span>
        <button type="button" class="hcr-toggle js-toggle" role="switch" aria-checked="${checked}"
          data-setting="${key}" aria-label="${label}">
          <span class="hcr-toggle-knob"></span>
        </button>
      </div>
    `;

    backdrop.innerHTML = `
      <div class="hcr-modal-panel" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="hcr-modal-header">
          <span class="hcr-modal-header-left">${ICONS.support}</span>
          <h2 class="hcr-modal-title">SETTINGS</h2>
          <button type="button" class="hcr-modal-close js-close" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="hcr-modal-body">
          <div class="hcr-settings-id">Player ID: ${escapeHtml(save.playerId)}</div>

          <div class="hcr-settings-row">
            <span class="hcr-settings-label">LANGUAGE</span>
            <span class="hcr-settings-val" data-testid="setting-language">English</span>
          </div>
          ${toggleRow('music', 'MUSIC', s.music)}
          ${toggleRow('sounds', 'SOUNDS', s.sounds)}
          ${toggleRow('drawDirt', 'DRAW DIRT', s.drawDirt)}
          ${toggleRow('showPedals', 'PEDALS', s.showPedals)}

          <div class="hcr-settings-footer">
            <button type="button" class="hcr-btn primary js-about">ABOUT</button>
            <button type="button" class="hcr-btn red js-reset">RESET SAVE</button>
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector('.js-close')!.addEventListener('click', close);

    backdrop.querySelectorAll('.js-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn as HTMLElement).dataset.setting as
          | 'music'
          | 'sounds'
          | 'drawDirt'
          | 'showPedals';
        const nextVal = !getSave().settings[key];
        callbacks.onChangeSetting(key, nextVal);
        render();
      });
    });

    backdrop.querySelector('.js-about')!.addEventListener('click', callbacks.onOpenAbout);
    backdrop.querySelector('.js-reset')!.addEventListener('click', () => {
      const btn = backdrop.querySelector('.js-reset') as HTMLButtonElement;
      if (btn.dataset.armed === '1') {
        clearDisarm();
        callbacks.onResetSave();
        render();
      } else {
        btn.dataset.armed = '1';
        btn.textContent = 'CONFIRM RESET?';
        clearDisarm();
        disarmTimer = window.setTimeout(() => {
          disarmTimer = 0;
          if (!closed && btn.isConnected) {
            delete btn.dataset.armed;
            btn.textContent = 'RESET SAVE';
          }
        }, 4000);
      }
    });
  };

  const close = () => {
    if (closed) return;
    closed = true;
    clearDisarm();
    releaseFocus();
    backdrop.remove();
    callbacks.onClose();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  render();
  host.appendChild(backdrop);
  releaseFocus = trapFocus(backdrop);
  return { el: backdrop, close };
}

export function openAboutModal(host: HTMLElement, onClose: () => void): ModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'about');

  backdrop.innerHTML = `
    <div class="hcr-modal-panel" role="dialog" aria-modal="true" aria-label="About">
      <div class="hcr-modal-header">
        <h2 class="hcr-modal-title">ABOUT</h2>
        <button type="button" class="hcr-modal-close js-close" aria-label="Close">${ICONS.close}</button>
      </div>
      <div class="hcr-modal-body" style="font-family:var(--font-ui);font-size:0.95rem;line-height:1.45;color:#e4eff5;">
        <h3 style="font-family:var(--font-display);margin:0 0 8px;color:#ffd438;font-size:1.35rem;">CLAUDE CLIMB RACING</h3>
        <p style="margin:0 0 10px;">
          Built from scratch with TypeScript, Vite, Planck.js (Box2D rigid-body physics),
          high-DPI procedural Canvas2D art, and Web Audio SFX.
        </p>
        <p style="margin:0 0 10px;">
          <strong>Ad-Free &amp; Local Saves:</strong> Zero third-party ads or ad SDKs.
          All game progress, upgrades, and settings stay locally in your browser&apos;s storage.
          When hosted online, the server records basic visit metadata (IP address, timestamp,
          request path, country/region, and browser User-Agent) in a temporary access log
          viewable only by the site owner.
        </p>
        <p style="margin:0 0 14px;color:#a5d8ee;">
          <strong>Controls:</strong><br/>
          Gas / Backflip: <code>ArrowRight</code> / <code>D</code> / <code>W</code><br/>
          Brake / Frontflip: <code>ArrowLeft</code> / <code>A</code> / <code>S</code><br/>
          Nitro Booster: <code>Shift</code> / <code>Space</code><br/>
          Pause: <code>P</code> / <code>Escape</code> &nbsp;|&nbsp; Restart: <code>R</code>
        </p>
        <div class="hcr-center-action">
          <button type="button" class="hcr-btn primary js-close-btn">GOT IT</button>
        </div>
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
  backdrop.querySelector('.js-close-btn')!.addEventListener('click', close);

  host.appendChild(backdrop);
  releaseFocus = trapFocus(backdrop);
  return { el: backdrop, close };
}
