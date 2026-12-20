import type { RewardBundle, SaveData } from '../core/types';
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
): HTMLElement {
  const overlay = document.createElement('div');
  overlay.className = 'hcr-toolbox-overlay';
  overlay.setAttribute('data-modal', 'toolbox-reveal');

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
        ${lines.map((line) => `<div class="hcr-toolbox-loot-text">${line}</div>`).join('')}
      </div>
      ${ICONS.toolbox}
      <button type="button" class="hcr-btn green js-collect">AWESOME!</button>
    </div>
  `;

  const close = () => {
    overlay.remove();
    onDone?.();
  };

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelector('.js-collect')!.addEventListener('click', close);

  host.appendChild(overlay);
  return overlay;
}

export function openMissionsModal(
  host: HTMLElement,
  getSave: () => SaveData,
  callbacks: MissionsModalCallbacks
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'hcr-modal-backdrop';
  backdrop.setAttribute('data-modal', 'daily-missions');

  let timerHandle = 0;

  const render = () => {
    const save = getSave();
    const ms = save.missions;
    const allClaimed = ms.missions.every((m) => m.claimed);
    const toolboxReady = allClaimed && !ms.toolboxClaimed;

    const firstTwo = ms.missions.slice(0, 3);
    const missionCardsHtml = firstTwo
      .map((m) => {
        const pct = Math.min(100, (m.progress / Math.max(1, m.target)) * 100);
        const ready = !m.claimed && m.progress >= m.target;
        return `
          <div class="hcr-mission-card" data-mission-id="${m.id}">
            <div class="hcr-mission-title">${m.title}</div>
            ${
              m.claimed
                ? `<div class="hcr-btn green" style="pointer-events:none;">CLAIMED</div>`
                : ready
                  ? `<button type="button" class="hcr-btn gold js-claim-mission" data-claim-id="${m.id}">CLAIM!</button>`
                  : `<div class="hcr-mission-progress">
                       <div class="hcr-mission-progress-fill" style="width:${pct.toFixed(1)}%"></div>
                       <span class="hcr-mission-progress-text">${Math.floor(m.progress)} / ${m.target}</span>
                     </div>`
            }
          </div>
        `;
      })
      .join('');

    const bonus = ms.toolboxReward;
    const rewardCardHtml = `
      <div class="hcr-mission-card reward-card" data-mission-reward-card>
        <div class="hcr-mission-title">${ms.difficulty}</div>
        <div class="hcr-reward-rows">
          <div class="hcr-reward-line">
            <span class="mini-ico">${ICONS.coinStack}</span>
            <span>${formatSpacedNumber(bonus.coins)}</span>
          </div>
          <div class="hcr-reward-line">
            <span class="mini-ico">${ICONS.gemCluster}</span>
            <span>${formatSpacedNumber(bonus.gems)}</span>
          </div>
          <div class="hcr-reward-line">
            <span class="mini-ico">${ICONS.paint}</span>
            <span>${formatSpacedNumber(bonus.paintTokens)}</span>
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
          <div class="hcr-missions-cards" style="grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));">
            ${missionCardsHtml}
            ${rewardCardHtml}
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector('.js-close')!.addEventListener('click', close);

    backdrop.querySelectorAll('.js-claim-mission').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.claimId;
        if (!id) return;
        const reward = callbacks.onClaimMission(id);
        if (reward) {
          showToolboxReveal(host, reward, () => render());
        }
      });
    });

    const boxBtn = backdrop.querySelector('.js-claim-toolbox');
    if (boxBtn) {
      boxBtn.addEventListener('click', () => {
        const reward = callbacks.onClaimToolbox();
        if (reward) {
          showToolboxReveal(host, reward, () => render());
        }
      });
    }
  };

  const close = () => {
    window.clearInterval(timerHandle);
    backdrop.remove();
    callbacks.onClose();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  render();
  host.appendChild(backdrop);

  timerHandle = window.setInterval(() => {
    const el = backdrop.querySelector('.js-timer');
    if (el) el.textContent = formatCountdown(getSave().missions.refreshAt - Date.now());
  }, 1000);

  return backdrop;
}
