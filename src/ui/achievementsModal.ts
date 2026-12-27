import type { SaveData } from '../core/types';
import { ACHIEVEMENT_LIST } from '../data/achievements';
import { STAGE_LIST } from '../data/stages';
import { escapeHtml, trapFocus, type ModalHandle } from './dom';
import { achievementBadgeSvg, formatSpacedNumber, ICONS } from './icons';

export interface AchievementsModalCallbacks {
  onClose: () => void;
}

export function openAchievementsModal(
  host: HTMLElement,
  save: SaveData,
  callbacks: AchievementsModalCallbacks
): ModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'achievements');

  let viewMode: 'achievements' | 'highscores' = 'achievements';
  let closed = false;
  let releaseFocus = () => {};

  const render = () => {
    const doneCount = save.unlockedAchievements.length;
    const totalCount = ACHIEVEMENT_LIST.length;

    const bodyContent =
      viewMode === 'achievements'
        ? `
          <div class="hcr-ach-grid">
            ${ACHIEVEMENT_LIST.map((ach) => {
              const raw = Math.max(0, ach.getProgress(save));
              const ratio = Math.min(1, raw / Math.max(1, ach.target));
              const pct = ratio * 100;
              const pctText =
                pct >= 10 || pct === 0 || pct === 100
                  ? `${Math.round(pct)} %`
                  : `${pct.toFixed(1)} %`;
              const completed = save.unlockedAchievements.includes(ach.id);
              return `
                <div class="hcr-ach-card ${completed ? 'done' : ''}" data-ach-id="${escapeHtml(ach.id)}">
                  <div class="hcr-ach-medal">
                    ${achievementBadgeSvg(completed)}
                    <span class="hcr-ach-pct">${completed ? '100 %' : pctText}</span>
                  </div>
                  <div class="hcr-ach-info">
                    <div class="hcr-ach-title">${escapeHtml(ach.title)}</div>
                    <div class="hcr-ach-desc">${escapeHtml(ach.description)}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `
        : `
          <div class="hcr-highscore-list">
            ${STAGE_LIST.map(
              (s) => `
              <div class="hcr-hs-row">
                <span>${escapeHtml(s.name)}</span>
                <span style="color:#ffd438;display:inline-flex;align-items:center;gap:6px;">
                  <span style="width:20px;height:16px;display:inline-block;">${ICONS.crown}</span>
                  ${Math.floor(save.bestDistances[s.id] ?? 0)}m
                </span>
              </div>`
            ).join('')}
            <div class="hcr-hs-row">
              <span>TOTAL DISTANCE</span>
              <span>${escapeHtml(formatSpacedNumber(save.stats.totalDistance))}m</span>
            </div>
            <div class="hcr-hs-row">
              <span>TOTAL RACES</span>
              <span>${escapeHtml(formatSpacedNumber(save.stats.totalRaces))}</span>
            </div>
            <div class="hcr-hs-row">
              <span>TOTAL FLIPS / BACKFLIPS</span>
              <span>${escapeHtml(save.stats.totalFlips)} / ${escapeHtml(save.stats.totalBackflips)}</span>
            </div>
            <div class="hcr-hs-row">
              <span>BEST RUN COINS</span>
              <span style="color:#ffd438;">${escapeHtml(formatSpacedNumber(save.stats.bestRunCoins))}</span>
            </div>
          </div>
        `;

    backdrop.innerHTML = `
      <div class="hcr-modal-panel wide" role="dialog" aria-modal="true" aria-label="Achievements">
        <div class="hcr-modal-header">
          <h2 class="hcr-modal-title">${viewMode === 'achievements' ? `ACHIEVEMENTS (${doneCount}/${totalCount})` : 'HIGH SCORES'}</h2>
          <button type="button" class="hcr-modal-close js-close" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="hcr-modal-body">${bodyContent}</div>
        <div class="hcr-ach-footer">
          <button type="button" class="hcr-btn js-back">
            <span class="mini-ico">${ICONS.backArrow}</span>
            <span>BACK</span>
          </button>
          <button type="button" class="hcr-btn gold js-toggle-view">
            <span class="mini-ico">${ICONS.trophy}</span>
            <span>${viewMode === 'achievements' ? 'HIGH SCORE' : 'ACHIEVEMENTS'}</span>
          </button>
        </div>
      </div>
    `;

    backdrop.querySelector('.js-close')!.addEventListener('click', close);
    backdrop.querySelector('.js-back')!.addEventListener('click', () => {
      if (viewMode === 'highscores') {
        viewMode = 'achievements';
        render();
      } else {
        close();
      }
    });
    backdrop.querySelector('.js-toggle-view')!.addEventListener('click', () => {
      viewMode = viewMode === 'achievements' ? 'highscores' : 'achievements';
      render();
    });
  };

  const close = () => {
    if (closed) return;
    closed = true;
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
