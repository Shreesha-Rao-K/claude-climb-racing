import './styles/main.css';

import { createAudioEngine } from './audio/audioEngine';
import { ensureMissionsFresh, loadSave, persistSave, resetSave } from './core/save';
import type {
  BoosterId,
  CustomCategory,
  GameMode,
  HudEvent,
  PolaroidData,
  SaveData,
  SettingsData,
  StageId,
  VehicleId,
} from './core/types';
import {
  DRIVER_SKINS_BY_ID,
  PAINTS_BY_ID,
  PEDALS_BY_ID,
  PETS_BY_ID,
} from './data/customization';
import { STAGE_LIST, STAGES_BY_ID } from './data/stages';
import { VEHICLE_LIST, VEHICLES_BY_ID } from './data/vehicles';
import { GameController } from './game/gameController';
import {
  buyBooster,
  buyStage,
  buyUpgrade,
  buyVehicle,
  claimMission,
  claimMissionToolbox,
  equipCustomItem,
  exchangeShopItem,
  unlockCustomItem,
} from './game/progression';
import {
  capturePolaroidSnapshot,
  drawStagePreview,
  drawVehiclePreview,
  GameRenderer,
} from './render/renderer';
import { openAchievementsModal } from './ui/achievementsModal';
import {
  redrawVisibleCarouselPreviews,
  renderStageCarousel,
  renderVehicleCarousel,
  type PreviewDrawHooks,
} from './ui/carousels';
import { openCustomizeModal } from './ui/customizeModal';
import type { ModalHandle } from './ui/dom';
import { ICONS } from './ui/icons';
import { createMenuShell, type MenuTab } from './ui/menuShell';
import { openMissionsModal } from './ui/missionsModal';
import {
  openBoosterModal,
  openGameOverOverlay,
  openPauseModal,
  openSecondChanceModal,
  renderShopPanel,
} from './ui/modals';
import { openAboutModal, openSettingsModal } from './ui/settingsModal';
import { openUpgradePopup, renderTunePanel } from './ui/tunePanel';

declare global {
  interface Window {
    __HCR_DEBUG__?: {
      getState: () => Record<string, unknown>;
      getHitRects: () => ReturnType<GameRenderer['getHitRects']>;
    };
  }
}

interface StackedModal {
  name: string;
  handle: ModalHandle;
}

/** Fire-and-forget first-party visit log sent once per page load (never blocks offline play). */
function logVisit(): void {
  try {
    if (typeof window === 'undefined') return;
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;
    const payload = JSON.stringify({
      path: `${window.location.pathname}${window.location.search}`.slice(0, 200),
      referer: (document.referrer || '').slice(0, 250),
    });
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/log-visit', blob)) {
        return;
      }
    }
    void fetch('/api/log-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => {
      /* ignore offline / local-static failures */
    });
  } catch {
    /* ignore visit logging failures */
  }
}

function isSplashDismissKey(e: KeyboardEvent): boolean {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.code === 'Space' || e.code === 'Enter') return true;
  // Ignore Tab, Shift, modifiers, Arrows, Escape, Function keys so keyboard nav works
  if (/^[a-zA-Z0-9]$/.test(e.key)) return true;
  return false;
}

function bootstrap(): void {
  logVisit();

  const appRoot = document.getElementById('app');
  if (!appRoot) {
    throw new Error('Missing #app root element');
  }

  // Create full-viewport canvas + UI hosts
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  canvas.setAttribute('aria-label', 'Claude Climb Racing game canvas');

  const modalHost = document.createElement('div');
  modalHost.id = 'modal-host';

  const toastHost = document.createElement('div');
  toastHost.className = 'hcr-toast-host';

  const splashEl = document.createElement('div');
  splashEl.className = 'hcr-splash';
  splashEl.setAttribute('data-screen', 'splash');
  splashEl.innerHTML = `
    <div class="hcr-garage-grid" aria-hidden="true"></div>
    <div class="hcr-spotlights" aria-hidden="true"></div>
    <div class="hcr-mountains" aria-hidden="true"></div>
    <div class="hcr-splash-content">
      <div class="hcr-splash-logo">
        <span class="hcr-splash-top">CLAUDE CLIMB</span>
        <span class="hcr-splash-main">RACING</span>
      </div>
      <button type="button" class="hcr-btn green hcr-splash-play" data-testid="splash-play-btn">
        <span class="mini-ico">${ICONS.playTri}</span>
        <span>PLAY</span>
      </button>
      <div class="hcr-splash-hint">Click PLAY to enable soundtrack &amp; enter garage</div>
    </div>
  `;

  appRoot.innerHTML = '';
  appRoot.appendChild(canvas);

  let save: SaveData = loadSave();
  ensureMissionsFresh(save);
  const audio = createAudioEngine();
  audio.setSettings({ music: save.settings.music, sounds: save.settings.sounds });

  const renderer = new GameRenderer(canvas);

  let activeTab: MenuTab = 'vehicle';
  let vehicleBrowseIdx = Math.max(
    0,
    VEHICLE_LIST.findIndex((v) => v.id === save.selectedVehicle)
  );
  let stageBrowseIdx = Math.max(
    0,
    STAGE_LIST.findIndex((s) => s.id === save.selectedStage)
  );
  let splashActive = true;
  let audioUnlocked = false;
  let modalStack: StackedModal[] = [];
  let shopCleanup: (() => void) | null = null;
  let toastTimers: number[] = [];
  let lastQuotaToastAt = 0;

  const showToast = (message: string) => {
    const el = document.createElement('div');
    el.className = 'hcr-toast';
    el.textContent = message;
    toastHost.appendChild(el);
    const id = window.setTimeout(() => {
      el.remove();
      toastTimers = toastTimers.filter((t) => t !== id);
    }, 2200);
    toastTimers.push(id);
  };

  const getTopModalName = (): string | null =>
    modalStack.length > 0 ? modalStack[modalStack.length - 1].name : null;

  const removeModalEntry = (name: string) => {
    modalStack = modalStack.filter((m) => m.name !== name);
  };

  const popModal = () => {
    const top = modalStack.pop();
    if (top) {
      top.handle.close();
    }
  };

  const closeAllModals = () => {
    // Pop top-down invoking every modal's cleanup callback (stops rAF/timers/focus traps)
    while (modalStack.length > 0) {
      const entry = modalStack.pop()!;
      entry.handle.close();
    }
    modalHost.innerHTML = '';
  };

  const pushModal = (name: string, factory: () => ModalHandle, replaceStack = false) => {
    if (replaceStack) {
      closeAllModals();
    } else if (modalStack.some((m) => m.name === name)) {
      return;
    }
    const handle = factory();
    modalStack.push({ name, handle });
  };

  const saveAndSync = (next: SaveData) => {
    save = next;
    const ok = persistSave(save);
    if (!ok) {
      const now = Date.now();
      if (now - lastQuotaToastAt > 10000) {
        lastQuotaToastAt = now;
        showToast('Storage full — progress may not save!');
      }
    }
    audio.setSettings({ music: save.settings.music, sounds: save.settings.sounds });
    if (controller.getMode() === 'menu') {
      menuShell.updateHeader(save, activeTab);
    }
  };

  // Preview rendering hooks wrapping renderer's Canvas2D preview helpers with DPR scaling
  const previewHooks: PreviewDrawHooks = {
    drawVehiclePreview: (targetCanvas, vehicleId, opts = {}) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = targetCanvas.width / dpr;
      const cssH = targetCanvas.height / dpr;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawVehiclePreview(ctx, cssW, cssH, {
        vehicleId,
        paint: opts.paint ?? save.custom.equipped.paint[vehicleId],
        driverSkin: opts.driverSkin ?? save.custom.equipped.driver,
        pet: opts.pet ?? save.custom.equipped.pet,
        time: opts.time ?? performance.now() / 1000,
        background: opts.showGround === false ? 'transparent' : 'countryside',
        bounce: opts.showGround === false,
      });
      ctx.restore();
    },
    drawStagePreview: (targetCanvas, stageId, time = 0) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      const stageDef = STAGES_BY_ID[stageId];
      if (!stageDef) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = targetCanvas.width / dpr;
      const cssH = targetCanvas.height / dpr;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawStagePreview(ctx, cssW, cssH, stageDef, save.bestDistances[stageId] ?? 0, time);
      ctx.restore();
    },
  };

  const handleHudEvent = (ev: HudEvent) => {
    switch (ev.type) {
      case 'coin':
        audio.playCoin(ev.combo);
        break;
      case 'gem':
        audio.playGem();
        break;
      case 'fuel':
        audio.playFuelRefill();
        break;
      case 'low_fuel':
        // Handled by audioEngine.updateEngine() cadence to prevent overlapping double beeps
        break;
      case 'stunt':
        audio.playStunt(ev.kind);
        break;
      case 'landing':
        audio.playLanding(ev.intensity);
        break;
      case 'bridge_creak':
        audio.playBridgeCreak(ev.stress);
        break;
      case 'nitro_start':
        audio.playNitroStart();
        break;
      case 'crash':
        if (ev.reason === 'driver_down') {
          audio.playNeckSnap();
        }
        audio.playShutter();
        break;
      case 'new_best':
        showToast(`NEW BEST: ${Math.floor(ev.distance)}m!`);
        break;
      default:
        break;
    }
  };

  const cleanupShopTimer = () => {
    if (shopCleanup) {
      shopCleanup();
      shopCleanup = null;
    }
  };

  const renderMenuContent = () => {
    cleanupShopTimer();
    menuShell.updateHeader(save, activeTab);
    if (activeTab === 'vehicle') {
      renderVehicleCarousel(menuShell.center, save, vehicleBrowseIdx, previewHooks, {
        onBrowseIndex: (idx) => {
          audio.playUiClick();
          vehicleBrowseIdx = idx;
          renderMenuContent();
        },
        onSelectVehicle: (vehicleId: VehicleId) => {
          audio.playUiClick();
          save.selectedVehicle = vehicleId;
          saveAndSync(save);
          renderMenuContent();
        },
        onUnlockVehicle: (vehicleId: VehicleId) => {
          const res = buyVehicle(save, vehicleId);
          if (res.ok) {
            audio.playUpgrade();
            const vName = VEHICLES_BY_ID[vehicleId].name;
            showToast(`UNLOCKED ${vName}!`);
            saveAndSync(save);
            renderMenuContent();
          } else {
            audio.playUiClick();
            showToast(res.error ?? 'Not enough coins.');
          }
        },
      });
    } else if (activeTab === 'stage') {
      renderStageCarousel(menuShell.center, save, stageBrowseIdx, previewHooks, {
        onBrowseIndex: (idx) => {
          audio.playUiClick();
          stageBrowseIdx = idx;
          renderMenuContent();
        },
        onSelectStage: (stageId: StageId) => {
          audio.playUiClick();
          save.selectedStage = stageId;
          saveAndSync(save);
          renderMenuContent();
        },
        onUnlockStage: (stageId: StageId) => {
          const res = buyStage(save, stageId);
          if (res.ok) {
            audio.playUpgrade();
            const sName = STAGES_BY_ID[stageId].name;
            showToast(`UNLOCKED ${sName}!`);
            saveAndSync(save);
            renderMenuContent();
          } else {
            audio.playUiClick();
            showToast(res.error ?? 'Not enough coins.');
          }
        },
      });
    } else if (activeTab === 'tune') {
      renderTunePanel(menuShell.center, save, {
        onOpenUpgradePopup: (vehicleId, slotIndex) => {
          audio.playUiClick();
          pushModal(
            'upgrade-popup',
            () =>
              openUpgradePopup(
                modalHost,
                save,
                vehicleId,
                slotIndex,
                () => {
                  const res = buyUpgrade(save, vehicleId, slotIndex);
                  if (res.ok) {
                    audio.playUpgrade();
                    saveAndSync(save);
                    renderMenuContent();
                    if (res.newlyUnlockedAchievements?.length) {
                      showToast('ACHIEVEMENT UNLOCKED!');
                    }
                    return true;
                  }
                  showToast(res.error ?? 'Not enough coins.');
                  return false;
                },
                () => removeModalEntry('upgrade-popup')
              ),
            true
          );
        },
      });
    } else if (activeTab === 'shop') {
      shopCleanup = renderShopPanel(menuShell.center, save, (offer) => {
        const res = exchangeShopItem(save, offer.id);
        if (res.ok) {
          audio.playToolboxOpen();
          showToast(`CLAIMED ${offer.title}!`);
          saveAndSync(save);
          renderMenuContent();
        } else {
          audio.playUiClick();
          showToast(res.error ?? 'Unable to claim offer.');
        }
      });
    }
  };

  const openBoosters = () => {
    audio.playUiClick();
    pushModal(
      'buy-booster',
      () =>
        openBoosterModal(
          modalHost,
          () => save,
          (boosterId: BoosterId, qty: number) => {
            const res = buyBooster(save, boosterId, qty);
            if (res.ok) {
              audio.playUpgrade();
              showToast(`BOUGHT ${qty}x ${boosterId.toUpperCase()}!`);
              saveAndSync(save);
              return true;
            }
            audio.playUiClick();
            showToast(res.error ?? 'Not enough gems.');
            return false;
          },
          () => removeModalEntry('buy-booster')
        ),
      true
    );
  };

  const openMissions = () => {
    audio.playUiClick();
    ensureMissionsFresh(save);
    pushModal(
      'daily-missions',
      () =>
        openMissionsModal(modalHost, () => save, {
          onClaimMission: (missionId) => {
            const res = claimMission(save, missionId);
            if (res.ok && res.reward) {
              audio.playToolboxOpen();
              saveAndSync(save);
              return res.reward;
            }
            showToast(res.error ?? 'Mission not complete.');
            return null;
          },
          onClaimToolbox: () => {
            const res = claimMissionToolbox(save);
            if (res.ok && res.reward) {
              audio.playToolboxOpen();
              saveAndSync(save);
              return res.reward;
            }
            showToast(res.error ?? 'Complete all 3 missions first.');
            return null;
          },
          onClose: () => {
            removeModalEntry('daily-missions');
            menuShell.updateHeader(save, activeTab);
          },
        }),
      true
    );
  };

  const openAchievements = () => {
    audio.playUiClick();
    pushModal(
      'achievements',
      () =>
        openAchievementsModal(modalHost, save, {
          onClose: () => removeModalEntry('achievements'),
        }),
      true
    );
  };

  const openCustomize = () => {
    audio.playUiClick();
    pushModal(
      'customize',
      () =>
        openCustomizeModal(modalHost, () => save, previewHooks, {
          onUnlockItem: (category: CustomCategory, itemId: string) => {
            const uRes = unlockCustomItem(save, category, itemId);
            if (!uRes.ok) {
              audio.playUiClick();
              showToast(uRes.error ?? 'Not enough paint tokens.');
              return { ok: false, reason: uRes.error };
            }
            audio.playUpgrade();
            const name =
              category === 'vehicle'
                ? PAINTS_BY_ID[itemId as keyof typeof PAINTS_BY_ID]?.name
                : category === 'driver'
                  ? DRIVER_SKINS_BY_ID[itemId as keyof typeof DRIVER_SKINS_BY_ID]?.name
                  : category === 'pets'
                    ? PETS_BY_ID[itemId as keyof typeof PETS_BY_ID]?.name
                    : PEDALS_BY_ID[itemId as keyof typeof PEDALS_BY_ID]?.name;
            showToast(`UNLOCKED ${name ?? itemId}!`);
            saveAndSync(save);
            return { ok: true };
          },
          onCommitSelection: (sel) => {
            const vId = save.selectedVehicle;
            equipCustomItem(save, 'vehicle', sel.paint, vId);
            equipCustomItem(save, 'driver', sel.driver, vId);
            equipCustomItem(save, 'pets', sel.pet, vId);
            equipCustomItem(save, 'pedals', sel.pedal, vId);
            if (sel.paintTouched) {
              save.custom.equipped.paintCustomized = {
                ...save.custom.equipped.paintCustomized,
                [vId]: true,
              };
            }
            if (sel.driverTouched) {
              save.custom.equipped.driverCustomized = true;
            }
            audio.playUiClick();
            saveAndSync(save);
            showToast('APPLIED!');
          },
          onClose: () => {
            removeModalEntry('customize');
            renderMenuContent();
          },
        }),
      true
    );
  };

  const openSettings = () => {
    audio.playUiClick();
    pushModal(
      'settings',
      () =>
        openSettingsModal(modalHost, () => save, {
          onChangeSetting: <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => {
            audio.playUiClick();
            save.settings[key] = value;
            controller.updateSettings({ [key]: value });
            saveAndSync(save);
          },
          onOpenAbout: () => {
            audio.playUiClick();
            // Push onto modal stack so duplicates are blocked and Escape pops About before Settings
            pushModal('about', () =>
              openAboutModal(modalHost, () => removeModalEntry('about'))
            );
          },
          onResetSave: () => {
            audio.playUiClick();
            save = resetSave();
            controller.setSave(save);
            vehicleBrowseIdx = 0;
            stageBrowseIdx = 0;
            saveAndSync(save);
            renderMenuContent();
            showToast('SAVE RESET');
          },
          onClose: () => removeModalEntry('settings'),
        }),
      true
    );
  };

  const openMenu = (tab?: MenuTab) => {
    closeAllModals();
    cleanupShopTimer();
    if (tab) activeTab = tab;
    controller.returnToMenu();
    audio.stopEngine();
    audio.setDucked(false);
    audio.setMusicTrack('menu');
    menuShell.show();
    renderMenuContent();
  };

  const startGameplay = () => {
    audio.playUiClick();
    closeAllModals();
    cleanupShopTimer();
    menuShell.hide();
    audio.setDucked(false);
    audio.setMusicTrack('main');
    controller.startRun({
      stageId: save.selectedStage,
      vehicleId: save.selectedVehicle,
    });
  };

  const menuShell = createMenuShell({
    onSelectTab: (tab) => {
      audio.playUiClick();
      activeTab = tab;
      renderMenuContent();
    },
    onStartRun: startGameplay,
    onOpenCustomize: openCustomize,
    onOpenBoosters: openBoosters,
    onOpenMissions: openMissions,
    onOpenAchievements: openAchievements,
    onOpenSettings: openSettings,
  });

  appRoot.appendChild(menuShell.root);
  appRoot.appendChild(modalHost);
  appRoot.appendChild(toastHost);
  appRoot.appendChild(splashEl);

  const handleModeChange = (mode: GameMode) => {
    if (mode === 'running') {
      closeAllModals();
      cleanupShopTimer();
      menuShell.hide();
      audio.setDucked(false);
      audio.setMusicTrack('main');
      return;
    }

    if (mode === 'paused') {
      audio.stopEngine();
      audio.setDucked(true);
      pushModal(
        'pause',
        () =>
          openPauseModal(modalHost, () => save, {
            onResume: () => {
              audio.playUiClick();
              controller.resume();
            },
            onRestart: () => {
              startGameplay();
            },
            onTune: () => {
              audio.playUiClick();
              openMenu('tune');
            },
            onMenu: () => {
              audio.playUiClick();
              openMenu('vehicle');
            },
            onToggleSetting: (key, val) => {
              audio.playUiClick();
              save.settings[key] = val;
              controller.updateSettings({ [key]: val });
              saveAndSync(save);
            },
          }),
        true
      );
      return;
    }

    if (mode === 'second_chance') {
      audio.stopEngine();
      audio.setDucked(true);
      const snap = controller.getSnapshot();
      pushModal(
        'second-chance',
        () =>
          openSecondChanceModal(modalHost, save, snap.endReason ?? 'driver_down', {
            onRevive: () => {
              audio.playUpgrade();
              controller.useSecondChance();
            },
            onSkip: () => {
              audio.playUiClick();
              controller.skipSecondChance();
            },
          }),
        true
      );
      return;
    }

    if (mode === 'gameover') {
      audio.stopEngine();
      audio.setDucked(true);
      const polaroid: PolaroidData | null = controller.getLastPolaroid();
      const snap = controller.getSnapshot();
      const fallbackPolaroid: PolaroidData = polaroid ?? {
        dataUrl: '',
        reason: snap.endReason ?? 'driver_down',
        stageId: snap.stageId,
        stageName: STAGES_BY_ID[snap.stageId]?.name ?? snap.stageId.toUpperCase(),
        vehicleId: snap.vehicleId,
        distance: snap.distance,
        bestDistance: snap.bestDistance,
        isNewBest: snap.distance > 0 && snap.distance >= snap.bestDistance,
        coinsEarned: snap.runCoins + snap.stunts.bonusCoins,
        gemsEarned: snap.runGems,
        stunts: { ...snap.stunts },
        timestamp: Date.now(),
      };
      pushModal(
        'gameover',
        () =>
          openGameOverOverlay(modalHost, fallbackPolaroid, {
            onRetry: startGameplay,
            onTune: () => {
              audio.playUiClick();
              openMenu('tune');
            },
            onMenu: () => {
              audio.playUiClick();
              openMenu('vehicle');
            },
          }),
        true
      );
      return;
    }
  };

  const controller = new GameController({
    save,
    onSaveChange: (updated) => {
      save = updated;
      const ok = persistSave(save);
      if (!ok) {
        const now = Date.now();
        if (now - lastQuotaToastAt > 10000) {
          lastQuotaToastAt = now;
          showToast('Storage full — progress may not save!');
        }
      }
      if (controller.getMode() === 'menu') {
        menuShell.updateHeader(save, activeTab);
      }
    },
    onHudEvent: handleHudEvent,
    onModeChange: handleModeChange,
  });

  controller.setPolaroidCapture((state, info) => {
    const captured = capturePolaroidSnapshot(state, info.reason, {
      coinsEarned: info.coinsEarned,
      gemsEarned: info.gemsEarned,
      stunts: info.stunts,
      isNewBest: info.isNewBest,
    });
    return captured.dataUrl;
  });

  controller.attachInput(canvas);

  const handleResize = () => {
    const size = renderer.resize(window.innerWidth, window.innerHeight);
    controller.setViewportSize(size.width, size.height);
    if (controller.getMode() === 'menu' && (activeTab === 'vehicle' || activeTab === 'stage')) {
      redrawVisibleCarouselPreviews(menuShell.center, save, previewHooks);
    }
  };
  handleResize();
  window.addEventListener('resize', handleResize);

  const dismissSplash = () => {
    if (!splashActive) return;
    splashActive = false;
    audioUnlocked = true;
    splashEl.classList.add('fade-out');
    window.setTimeout(() => splashEl.remove(), 340);
    controller.setSplashDone();
    menuShell.show();
    renderMenuContent();
    // Set desired track BEFORE unlock() so menuAudio.play() runs synchronously inside this gesture
    audio.setMusicTrack('menu');
    audio.unlock();
  };

  const onPlayBtnClick = (e: Event) => {
    e.stopPropagation();
    dismissSplash();
  };
  const onSplashClick = () => dismissSplash();
  const playBtn = splashEl.querySelector('[data-testid="splash-play-btn"]');
  playBtn?.addEventListener('click', onPlayBtnClick);
  splashEl.addEventListener('click', onSplashClick);

  const onWindowPointerDown = () => {
    if (!splashActive) {
      audioUnlocked = true;
      audio.unlock();
    }
  };

  const onWindowKeyDown = (e: KeyboardEvent) => {
    if (splashActive) {
      if (!isSplashDismissKey(e)) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
      }
      dismissSplash();
      return;
    }

    audioUnlocked = true;
    audio.unlock();

    const mode = controller.getMode();
    if (e.code === 'Escape') {
      if (mode === 'menu' && modalStack.length > 0) {
        e.preventDefault();
        popModal();
      } else if (mode === 'second_chance') {
        e.preventDefault();
        audio.playUiClick();
        controller.skipSecondChance();
      } else if (mode === 'gameover') {
        e.preventDefault();
        audio.playUiClick();
        openMenu('vehicle');
      }
      return;
    }

    if (mode === 'menu' && modalStack.length === 0) {
      if (activeTab === 'vehicle' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault();
        const delta = e.code === 'ArrowRight' ? 1 : -1;
        vehicleBrowseIdx = (vehicleBrowseIdx + delta + VEHICLE_LIST.length) % VEHICLE_LIST.length;
        const hovered = VEHICLE_LIST[vehicleBrowseIdx];
        if (save.unlockedVehicles.includes(hovered.id)) {
          save.selectedVehicle = hovered.id;
          saveAndSync(save);
        }
        audio.playUiClick();
        renderMenuContent();
      } else if (activeTab === 'stage' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault();
        const total = STAGE_LIST.length + 1;
        const delta = e.code === 'ArrowRight' ? 1 : -1;
        stageBrowseIdx = (stageBrowseIdx + delta + total) % total;
        if (stageBrowseIdx < STAGE_LIST.length) {
          const hovered = STAGE_LIST[stageBrowseIdx];
          if (save.unlockedStages.includes(hovered.id)) {
            save.selectedStage = hovered.id;
            saveAndSync(save);
          }
        }
        audio.playUiClick();
        renderMenuContent();
      } else if (
        e.code === 'Enter' &&
        !(document.activeElement instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        startGameplay();
      }
    }
  };

  window.addEventListener('pointerdown', onWindowPointerDown, { passive: true });
  window.addEventListener('keydown', onWindowKeyDown);

  // Gate debug telemetry strictly to dev or explicit test builds (and omit playerId)
  if (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEBUG === '1') {
    window.__HCR_DEBUG__ = {
      getState: () => {
        const snap = controller.getSnapshot();
        return {
          ...snap,
          splashActive,
          audioUnlocked,
          activeTab,
          activeModal: getTopModalName(),
          modalCount: modalStack.length,
          paintTokens: save.paintTokens,
          unlockedVehicles: [...save.unlockedVehicles],
          unlockedStages: [...save.unlockedStages],
          vehicleUpgrades: { ...save.vehicleUpgrades },
          settings: { ...save.settings },
          boosters: { ...save.boosters },
          bestDistances: { ...save.bestDistances },
        };
      },
      getHitRects: () => renderer.getHitRects(),
    };
  }

  // Main RAF loop
  let lastTime = performance.now();
  let rafId = 0;

  const tick = (now: number) => {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0, rawDt));

    const mode = controller.getMode();
    if (mode === 'running' || mode === 'ready') {
      controller.step(dt);
    }

    if (mode !== 'menu' && !splashActive) {
      const renderState = controller.getRenderState();
      const rects = renderer.render(renderState);
      controller.setHudHitRects(rects);

      if (mode === 'running') {
        audio.updateEngine({
          active: true,
          vehicleId: renderState.vehicle.id,
          rpmNorm: renderState.hud.rpmNorm,
          throttle: renderState.hud.gasPressed ? 1 : renderState.hud.brakePressed ? 0.35 : 0,
          nitroActive: renderState.hud.nitroActive,
          lowFuel: renderState.hud.lowFuel,
        });
      } else {
        audio.stopEngine();
      }
    } else {
      audio.stopEngine();
    }

    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);

  const onBeforeUnload = () => {
    window.cancelAnimationFrame(rafId);
    cleanupShopTimer();
    closeAllModals();
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('pointerdown', onWindowPointerDown);
    window.removeEventListener('keydown', onWindowKeyDown);
    playBtn?.removeEventListener('click', onPlayBtnClick);
    splashEl.removeEventListener('click', onSplashClick);
    for (const id of toastTimers) window.clearTimeout(id);
    controller.detachInput();
    audio.dispose();
  };

  window.addEventListener('beforeunload', onBeforeUnload);
}

bootstrap();
