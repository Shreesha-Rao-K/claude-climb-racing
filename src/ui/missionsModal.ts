import type { RewardBundle, SaveData } from '../core/types';
import { canClaimToolbox } from '../game/progression';
import { escapeHtml, trapFocus, type ModalHandle } from './dom';
import { formatSpacedNumber, ICONS } from './icons';

export interface MissionsModalCallbacks {
  onClaimMission: (missionId: string) => RewardBundle | null;
  onClaimToolbox: () => RewardBundle | null;
  onClose: () => void;
}

function formatCountdown(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Shows animated Red Toolbox opening sequence matching 15_toolbox_open.jpg */
export function showToolboxReveal(
  host: HTMLElement,
  reward: RewardBundle,
  onDone?: () => void
): ModalHandle {
  const overlay = document.createElement('div');
  overlay.className = 'hcr-toolbox-overlay';
  overlay.setAttribute('data-modal', 'toolbox-reveal');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Toolbox Reward');

  const lines: string[] = [];
  if (reward.coins > 0) lines.push(`+${formatSpacedNumber(reward.coins)} COINS`);
  if (reward.gems > 0) lines.push(`+${formatSpacedNumber(reward.gems)} GEMS`);
  if (reward.paintTokens > 0) lines.push(`+${formatSpacedNumber(reward.paintTokens)} PAINT`);

  overlay.innerHTML = `
    <div class="hcr-sunburst" aria-hidden="true"></div>
    <div class="hcr-toolbox-stage">
      <div class="hcr-toolbox-loot">
        <div class="hcr-toolbox-loot-icons">
          ${reward.coins > 0 ? `<span class="mini-ico">${ICONS.coinStack}</span>` : ''}
          ${reward.gems > 0 ? `<span class="mini-ico">${ICONS.gemCluster}</span>` : ''}
          ${reward.paintTokens > 0 ? `<span class="mini-ico">${ICONS.paint}</span>` : ''}
        </div>
        ${lines.map((line) => `<div class="hcr-toolbox-loot-text">${escapeHtml(line)}</div>`).join('')}
      </div>
      ${ICONS.toolbox}
      <button type="button" class="hcr-btn green js-collect">AWESOME!</button>
    </div>
  `;

  let closed = false;
  let releaseFocus = () => {};

  const close = () => {
    if (closed) return;
    closed = true;
    releaseFocus();
    overlay.remove();
    onDone?.();
  };

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelector('.js-collect')!.addEventListener('click', close);

  host.appendChild(overlay);
  releaseFocus = trapFocus(overlay);
  return { el: overlay, close };
}

export function openMissionsModal(
  host: HTMLElement,
  getSave: () => SaveData,
  callbacks: MissionsModalCallbacks
): ModalHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'daily-missions');

  let timerHandle = 0;
  let closed = false;
  let releaseFocus = () => {};
  let activeReveal: ModalHandle | null = null;

  const render = () => {
    if (closed) return;
    const save = getSave();
    const ms = save.missions;
    const toolboxReady = canClaimToolbox(save);

    const dailyCards = ms.missions.slice(0, 3);
    const missionCardsHtml = dailyCards
      .map((m) => {
        const pct = Math.min(100, (m.progress / Math.max(1, m.target)) * 100);
        const ready = !m.claimed && m.progress >= m.target;
        return `
          <div class="hcr-mission-card" data-mission-id="${escapeHtml(m.id)}">
            <div class="hcr-mission-title">${escapeHtml(m.title)}</div>
            ${
              m.claimed
                ? `<div class="hcr-btn green" style="pointer-events:none;">CLAIMED</div>`
                : ready
                  ? `<button type="button" class="hcr-btn gold js-claim-mission" data-claim-id="${escapeHtml(m.id)}">CLAIM!</button>`
                  : `<div class="hcr-mission-progress">
                       <div class="hcr-mission-progress-fill" style="width:${pct.toFixed(1)}%"></div>
                       <span class="hcr-mission-progress-text">${Math.floor(m.progress)} / ${escapeHtml(m.target)}</span>
                     </div>`
            }
          </div>
        `;
      })
      .join('');

    const bonus = ms.toolboxReward;
    const rewardCardHtml = `
      <div class="hcr-mission-card reward-card" data-mission-reward-card>
        <div class="hcr-mission-title">${escapeHtml(ms.difficulty)}</div>
        <div class="hcr-reward-rows">
          <div class="hcr-reward-line">
            <span class="mini-ico">${ICONS.coinStack}</span>
            <span>${escapeHtml(formatSpacedNumber(bonus.coins))}</span>
          </div>
          <div class="hcr-reward-line">
            <span class="mini-ico">${ICONS.gemCluster}</span>
            <span>${escapeHtml(formatSpacedNumber(bonus.gems))}</span>
          </div>
          <div class="hcr-reward-line">
            <span class="mini-ico">${ICONS.paint}</span>
            <span>${escapeHtml(formatSpacedNumber(bonus.paintTokens))}</span>
          </div>
        </div>
        ${
          ms.toolboxClaimed
            ? `<div class="hcr-btn green" style="pointer-events:none;">OPENED</div>`
            : toolboxReady
              ? `<button type="button" class="hcr-btn gold js-claim-toolbox">OPEN BOX!</button>`
              : `<div class="hcr-mission-progress-text" style="font-size:0.86rem;">Complete all 3</div>`
        }
      </div>
    `;

    backdrop.innerHTML = `
      <div class="hcr-modal-panel wide" role="dialog" aria-modal="true" aria-label="Daily Missions">
        <div class="hcr-modal-header">
          <h2 class="hcr-modal-title">Daily Missions!</h2>
          <button type="button" class="hcr-modal-close js-close" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="hcr-modal-body">
          <div class="hcr-missions-sub">
            Complete Missions, Earn Prizes
            <span class="hcr-missions-timer">Time Until Refresh <strong class="js-timer">${formatCountdown(ms.refreshAt - Date.now())}</strong></span>
          </div>
          <div class="hcr-missions-cards">
            ${missionCardsHtml}
            ${rewardCardHtml}
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector('.js-close')!.addEventListener('click', close);

    backdrop.querySelectorAll('.js-claim-mission').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLButtonElement;
        const id = el.dataset.claimId;
        if (!id || el.disabled) return;
        el.disabled = true;
        const reward = callbacks.onClaimMission(id);
        if (reward) {
          activeReveal?.close();
          activeReveal = showToolboxReveal(host, reward, () => {
            activeReveal = null;
            render();
          });
        } else {
          el.disabled = false;
        }
      });
    });

    const boxBtn = backdrop.querySelector('.js-claim-toolbox') as HTMLButtonElement | null;
    if (boxBtn) {
      boxBtn.addEventListener('click', () => {
        if (boxBtn.disabled) return;
        boxBtn.disabled = true;
        const reward = callbacks.onClaimToolbox();
        if (reward) {
          activeReveal?.close();
          activeReveal = showToolboxReveal(host, reward, () => {
            activeReveal = null;
            render();
          });
        } else {
          boxBtn.disabled = false;
        }
      });
    }
  };

  const close = () => {
    if (closed) return;
    closed = true;
    window.clearInterval(timerHandle);
    activeReveal?.close();
    activeReveal = null;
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

  timerHandle = window.setInterval(() => {
    if (closed || !backdrop.isConnected) {
      window.clearInterval(timerHandle);
      return;
    }
    const el = backdrop.querySelector('.js-timer');
    if (el) el.textContent = formatCountdown(getSave().missions.refreshAt - Date.now());
  }, 1000);

  return { el: backdrop, close };
}
