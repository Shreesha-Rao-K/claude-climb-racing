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
import { ICONS } from './ui/icons';
import {
  renderStageCarousel,
  renderVehicleCarousel,
  type PreviewDrawHooks,
} from './ui/carousels';
import { openCustomizeModal } from './ui/customizeModal';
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

function bootstrap(): void {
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
  let activeModalEl: HTMLElement | null = null;
  let activeModalName: string | null = null;
  let toastTimers: number[] = [];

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

  const commitSave = (next: SaveData) => {
    save = next;
    persistSave(save);
    audio.setSettings({ music: save.settings.music, sounds: save.settings.sounds });
    if (controller.getMode() === 'menu') {
      menuShell.updateHeader(save, activeTab);
    }
  };

  const clearModal = () => {
    if (activeModalEl) {
      activeModalEl.remove();
      activeModalEl = null;
    }
    modalHost.innerHTML = '';
    activeModalName = null;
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
        audio.playLowFuelBeep();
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

  const renderMenuContent = () => {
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
          commitSave(save);
          renderMenuContent();
        },
        onUnlockVehicle: (vehicleId: VehicleId) => {
          const res = buyVehicle(save, vehicleId);
          if (res.ok) {
            audio.playUpgrade();
            const vName = VEHICLES_BY_ID[vehicleId].name;
            showToast(`UNLOCKED ${vName}!`);
            commitSave(save);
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
          commitSave(save);
          renderMenuContent();
        },
        onUnlockStage: (stageId: StageId) => {
          const res = buyStage(save, stageId);
          if (res.ok) {
            audio.playUpgrade();
            const sName = STAGES_BY_ID[stageId].name;
            showToast(`UNLOCKED ${sName}!`);
            commitSave(save);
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
          clearModal();
          activeModalName = 'upgrade-popup';
          activeModalEl = openUpgradePopup(
            modalHost,
            save,
            vehicleId,
            slotIndex,
            () => {
              const res = buyUpgrade(save, vehicleId, slotIndex);
              if (res.ok) {
                audio.playUpgrade();
                commitSave(save);
                renderMenuContent();
                if (res.newlyUnlockedAchievements?.length) {
                  showToast('ACHIEVEMENT UNLOCKED!');
                }
                return true;
              }
              showToast(res.error ?? 'Not enough coins.');
              return false;
            },
            () => {
              activeModalEl = null;
              activeModalName = null;
            }
          );
        },
        onBuyUpgrade: (vehicleId, slotIndex) => {
          const res = buyUpgrade(save, vehicleId, slotIndex);
          if (res.ok) {
            audio.playUpgrade();
            commitSave(save);
            renderMenuContent();
            return true;
          }
          showToast(res.error ?? 'Not enough coins.');
          return false;
        },
      });
    } else if (activeTab === 'shop') {
      renderShopPanel(menuShell.center, save, (offer) => {
        const res = exchangeShopItem(save, offer.id);
        if (res.ok) {
          audio.playToolboxOpen();
          showToast(`CLAIMED ${offer.title}!`);
          commitSave(save);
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
    clearModal();
    activeModalName = 'buy-booster';
    activeModalEl = openBoosterModal(
      modalHost,
      () => save,
      (boosterId: BoosterId, qty: number) => {
        const res = buyBooster(save, boosterId, qty);
        if (res.ok) {
          audio.playUpgrade();
          showToast(`BOUGHT ${qty}x ${boosterId.toUpperCase()}!`);
          commitSave(save);
          return true;
        }
        audio.playUiClick();
        showToast(res.error ?? 'Not enough gems.');
        return false;
      },
      () => {
        activeModalEl = null;
        activeModalName = null;
      }
    );
  };

  const openMissions = () => {
    audio.playUiClick();
    ensureMissionsFresh(save);
    clearModal();
    activeModalName = 'daily-missions';
    activeModalEl = openMissionsModal(modalHost, () => save, {
      onClaimMission: (missionId) => {
        const res = claimMission(save, missionId);
        if (res.ok && res.reward) {
          audio.playToolboxOpen();
          commitSave(save);
          return res.reward;
        }
        showToast(res.error ?? 'Mission not complete.');
        return null;
      },
      onClaimToolbox: () => {
        const res = claimMissionToolbox(save);
        if (res.ok && res.reward) {
          audio.playToolboxOpen();
          commitSave(save);
          return res.reward;
        }
        showToast(res.error ?? 'Complete all 3 missions first.');
        return null;
      },
      onClose: () => {
        activeModalEl = null;
        activeModalName = null;
        menuShell.updateHeader(save, activeTab);
      },
    });
  };

  const openAchievements = () => {
    audio.playUiClick();
    clearModal();
    activeModalName = 'achievements';
    activeModalEl = openAchievementsModal(modalHost, save, {
      onClose: () => {
        activeModalEl = null;
        activeModalName = null;
      },
    });
  };

  const openCustomize = () => {
    audio.playUiClick();
    clearModal();
    activeModalName = 'customize';
    activeModalEl = openCustomizeModal(modalHost, () => save, previewHooks, {
      onBuyOrEquip: (category: CustomCategory, itemId: string) => {
        const isOwned =
          (category === 'vehicle' && save.custom.ownedPaints.includes(itemId as never)) ||
          (category === 'driver' && save.custom.ownedDrivers.includes(itemId as never)) ||
          (category === 'pets' && save.custom.ownedPets.includes(itemId as never)) ||
          (category === 'pedals' && save.custom.ownedPedals.includes(itemId as never));

        if (!isOwned) {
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
        }

        const eRes = equipCustomItem(save, category, itemId, save.selectedVehicle);
        if (eRes.ok) {
          if (isOwned) audio.playUiClick();
          commitSave(save);
          return { ok: true };
        }
        return { ok: false, reason: eRes.error };
      },
      onClose: () => {
        activeModalEl = null;
        activeModalName = null;
        renderMenuContent();
      },
    });
  };

  const openSettings = () => {
    audio.playUiClick();
    clearModal();
    activeModalName = 'settings';
    activeModalEl = openSettingsModal(modalHost, () => save, {
      onChangeSetting: <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => {
        audio.playUiClick();
        save.settings[key] = value;
        controller.updateSettings({ [key]: value });
        commitSave(save);
      },
      onOpenAbout: () => {
        audio.playUiClick();
        openAboutModal(modalHost, () => {});
      },
      onResetSave: () => {
        audio.playUiClick();
        save = resetSave();
        controller.setSave(save);
        vehicleBrowseIdx = 0;
        stageBrowseIdx = 0;
        commitSave(save);
        renderMenuContent();
        showToast('SAVE RESET');
      },
      onClose: () => {
        activeModalEl = null;
        activeModalName = null;
      },
    });
  };

  const openMenu = (tab?: MenuTab) => {
    clearModal();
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
    clearModal();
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
      clearModal();
      menuShell.hide();
      audio.setDucked(false);
      audio.setMusicTrack('main');
      return;
    }

    if (mode === 'paused') {
      audio.stopEngine();
      audio.setDucked(true);
      clearModal();
      activeModalName = 'pause';
      activeModalEl = openPauseModal(modalHost, () => save, {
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
          commitSave(save);
        },
      });
      return;
    }

    if (mode === 'second_chance') {
      audio.stopEngine();
      audio.setDucked(true);
      clearModal();
      const snap = controller.getSnapshot();
      activeModalName = 'second-chance';
      activeModalEl = openSecondChanceModal(
        modalHost,
        save,
        snap.endReason ?? 'driver_down',
        {
          onRevive: () => {
            audio.playUpgrade();
            controller.useSecondChance();
          },
          onSkip: () => {
            audio.playUiClick();
            controller.skipSecondChance();
          },
        }
      );
      return;
    }

    if (mode === 'gameover') {
      audio.stopEngine();
      audio.setDucked(true);
      clearModal();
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
      activeModalName = 'gameover';
      activeModalEl = openGameOverOverlay(modalHost, fallbackPolaroid, {
        onRetry: startGameplay,
        onTune: () => {
          audio.playUiClick();
          openMenu('tune');
        },
        onMenu: () => {
          audio.playUiClick();
          openMenu('vehicle');
        },
      });
      return;
    }
  };

  const controller = new GameController({
    save,
    onSaveChange: (updated) => {
      save = updated;
      persistSave(save);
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
    // Set desired track BEFORE unlock() so menuAudio.play() runs synchronously inside this gesture!
    audio.setMusicTrack('menu');
    audio.unlock();
  };

  const playBtn = splashEl.querySelector('[data-testid="splash-play-btn"]');
  playBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissSplash();
  });
  splashEl.addEventListener('click', () => dismissSplash());
  window.addEventListener(
    'pointerdown',
    () => {
      if (!splashActive) {
        audioUnlocked = true;
        audio.unlock();
      }
    },
    { once: false, passive: true }
  );
  window.addEventListener('keydown', (e) => {
    if (splashActive) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
      }
      dismissSplash();
      return;
    }
    audioUnlocked = true;
    audio.unlock();
    if (e.code === 'Escape' && activeModalEl && controller.getMode() === 'menu') {
      clearModal();
    }
  });

  // Expose purely read-only state telemetry for verification & Playwright E2E assertions
  window.__HCR_DEBUG__ = {
    getState: () => {
      const snap = controller.getSnapshot();
      return {
        ...snap,
        splashActive,
        audioUnlocked,
        activeTab,
        activeModal: activeModalName,
        paintTokens: save.paintTokens,
        unlockedVehicles: [...save.unlockedVehicles],
        unlockedStages: [...save.unlockedStages],
        vehicleUpgrades: { ...save.vehicleUpgrades },
        settings: { ...save.settings },
        boosters: { ...save.boosters },
        playerId: save.playerId,
        bestDistances: { ...save.bestDistances },
      };
    },
    getHitRects: () => renderer.getHitRects(),
  };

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

  window.addEventListener('beforeunload', () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', handleResize);
    for (const id of toastTimers) window.clearTimeout(id);
    controller.detachInput();
    audio.dispose();
  });
}

bootstrap();
