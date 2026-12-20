import type { LanguageOption, SaveData, SettingsData } from '../core/types';
import { ICONS } from './icons';

export interface SettingsModalCallbacks {
  onChangeSetting: <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => void;
  onOpenAbout: () => void;
  onResetSave: () => void;
  onClose: () => void;
}

const LANGUAGES: LanguageOption[] = [
  'English',
  'Español',
  'Français',
  'Deutsch',
  'Português',
];

/** Settings modal matching exact_settings.jpg (no ads, no external tracking links!) */
export function openSettingsModal(
  host: HTMLElement,
  getSave: () => SaveData,
  callbacks: SettingsModalCallbacks
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'settings');

  const render = () => {
    const save = getSave();
    const s = save.settings;

    const toggleRow = (key: 'music' | 'sounds' | 'drawDirt' | 'showPedals', label: string, checked: boolean) => `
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
          <div class="hcr-settings-id">Player ID: ${save.playerId}</div>

          <div class="hcr-settings-row">
            <span class="hcr-settings-label">LANGUAGE</span>
            <button type="button" class="hcr-settings-val js-lang" data-testid="setting-language">${s.language}</button>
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

    backdrop.querySelector('.js-lang')!.addEventListener('click', () => {
      const idx = LANGUAGES.indexOf(getSave().settings.language);
      const next = LANGUAGES[(idx + 1) % LANGUAGES.length];
      callbacks.onChangeSetting('language', next);
      render();
    });

    backdrop.querySelectorAll('.js-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn as HTMLElement).dataset.setting as 'music' | 'sounds' | 'drawDirt' | 'showPedals';
        const nextVal = !getSave().settings[key];
        callbacks.onChangeSetting(key, nextVal);
        render();
      });
    });

    backdrop.querySelector('.js-about')!.addEventListener('click', callbacks.onOpenAbout);
    backdrop.querySelector('.js-reset')!.addEventListener('click', () => {
      const btn = backdrop.querySelector('.js-reset') as HTMLButtonElement;
      if (btn.dataset.armed === '1') {
        callbacks.onResetSave();
        render();
      } else {
        btn.dataset.armed = '1';
        btn.textContent = 'CONFIRM RESET?';
      }
    });
  };

  const close = () => {
    backdrop.remove();
    callbacks.onClose();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  render();
  host.appendChild(backdrop);
  return backdrop;
}

export function openAboutModal(host: HTMLElement, onClose: () => void): HTMLElement {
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
          <strong>100% Offline &amp; Ad-Free:</strong> Zero trackers, zero third-party ad SDKs,
          and all progress persists locally inside your browser&apos;s storage.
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

  const close = () => {
    backdrop.remove();
    onClose();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelector('.js-close')!.addEventListener('click', close);
  backdrop.querySelector('.js-close-btn')!.addEventListener('click', close);

  host.appendChild(backdrop);
  return backdrop;
}
