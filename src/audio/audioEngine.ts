import { clamp } from '../core/rng';
import type { AudioEngineAPI, SettingsData, VehicleId } from '../core/types';
import { VEHICLES_BY_ID } from '../data/vehicles';

const MENU_MUSIC_URL = '/audio/menu-theme.mp3';
const MAIN_MUSIC_URL = '/audio/main-theme.mp3';

const MENU_VOLUME = 0.42;
const MAIN_VOLUME = 0.36;
const DUCK_MULTIPLIER = 0.32;
const CROSSFADE_STEP_MS = 40;
const CROSSFADE_DURATION_MS = 480;
const LOW_FUEL_COOLDOWN_MS = 1450;

const PENTATONIC_RATIOS = [1, 1.1225, 1.2599, 1.4983, 1.6818, 2.0, 2.2449];

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function isContextInactive(ctx: AudioContext): boolean {
  const state = ctx.state as string;
  return state === 'suspended' || state === 'interrupted';
}

export class AudioEngine implements AudioEngineAPI {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicEnabled = true;
  private soundsEnabled = true;
  private unlocked = false;
  private silentUnlocked = false;
  private disposed = false;
  private ducked = false;

  private menuAudio: HTMLAudioElement | null = null;
  private mainAudio: HTMLAudioElement | null = null;
  private desiredTrack: 'menu' | 'main' | 'none' = 'none';
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private fadeGen = 0;

  // Continuous engine synthesizer nodes
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineSubGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineActive = false;

  // Continuous nitro roar nodes
  private nitroSource: AudioBufferSourceNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;

  private lastLowFuelBeepAt = -LOW_FUEL_COOLDOWN_MS;
  private lastCreakAt = 0;
  private lastLandingAt = 0;
  private visibilityHandler: (() => void) | null = null;

  constructor() {
    this.initMusicElements();
    this.bindVisibilityHandler();
  }

  private initMusicElements(): void {
    if (typeof Audio === 'undefined') return;
    try {
      this.menuAudio = new Audio(MENU_MUSIC_URL);
      this.menuAudio.loop = true;
      this.menuAudio.preload = 'auto';
      this.menuAudio.volume = 0;

      this.mainAudio = new Audio(MAIN_MUSIC_URL);
      this.mainAudio.loop = true;
      this.mainAudio.preload = 'auto';
      this.mainAudio.volume = 0;
    } catch {
      this.menuAudio = null;
      this.mainAudio = null;
    }
  }

  private bindVisibilityHandler(): void {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
      return;
    }
    this.visibilityHandler = () => {
      if (this.disposed || document.visibilityState !== 'visible' || !this.unlocked) return;
      if (this.ctx && isContextInactive(this.ctx)) {
        void this.ctx.resume().catch(() => {
          /* wait for next gesture */
        });
      }
      if (this.musicEnabled && this.desiredTrack !== 'none') {
        const el = this.desiredTrack === 'menu' ? this.menuAudio : this.mainAudio;
        if (el && el.paused) {
          this.ensureTrackPlaying(this.desiredTrack);
          this.startCrossfade();
        }
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private playSilentUnlockBuffer(ctx: AudioContext): void {
    if (this.silentUnlocked) return;
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(0);
      this.silentUnlocked = true;
    } catch {
      // ignore
    }
  }

  public unlock(): void {
    if (this.disposed) return;

    const ctx = this.ensureContext();
    const needsCtxResume = Boolean(ctx && isContextInactive(ctx));
    const desiredEl =
      this.desiredTrack === 'menu'
        ? this.menuAudio
        : this.desiredTrack === 'main'
          ? this.mainAudio
          : null;
    const needsTrackPlay = Boolean(
      this.musicEnabled && this.desiredTrack !== 'none' && desiredEl && desiredEl.paused
    );

    // Fast path: prevent keydown/pointer events from thrashing crossfade interval
    if (this.unlocked && !needsCtxResume && !needsTrackPlay && this.silentUnlocked) {
      return;
    }

    this.unlocked = true;

    if (ctx) {
      if (isContextInactive(ctx)) {
        void ctx.resume().catch(() => {
          /* autoplay policy retry on next gesture */
        });
      }
      this.playSilentUnlockBuffer(ctx);
    }

    if (needsTrackPlay && this.desiredTrack !== 'none') {
      this.ensureTrackPlaying(this.desiredTrack);
      this.startCrossfade();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      return this.ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate || 44100;
    const len = Math.max(1, Math.floor(sampleRate * 1.2));
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public setSettings(settings: Pick<SettingsData, 'music' | 'sounds'>): void {
    const musicChanged = this.musicEnabled !== settings.music;
    this.musicEnabled = settings.music;
    this.soundsEnabled = settings.sounds;

    if (!this.soundsEnabled) {
      this.teardownEngineNodes();
    }

    if (musicChanged) {
      if (!this.musicEnabled) {
        this.startCrossfade();
      } else if (this.unlocked && this.desiredTrack !== 'none') {
        this.ensureTrackPlaying(this.desiredTrack);
        this.startCrossfade();
      }
    }
  }

  public setMusicTrack(track: 'menu' | 'main' | 'none'): void {
    if (this.disposed) return;
    if (this.desiredTrack === track) {
      if (this.musicEnabled && this.unlocked && track !== 'none') {
        const el = track === 'menu' ? this.menuAudio : this.mainAudio;
        if (el && el.paused) {
          this.ensureTrackPlaying(track);
          this.startCrossfade();
        }
      }
      return;
    }

    const prevTrack = this.desiredTrack;
    this.desiredTrack = track;

    // Reset main theme to start cleanly on a fresh run (not Pause/Resume, where desiredTrack stays 'main')
    if (track === 'main' && prevTrack !== 'main' && this.mainAudio) {
      try {
        this.mainAudio.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }

    if (track === 'menu' || track === 'none') {
      this.teardownEngineNodes();
    }

    if (this.musicEnabled && this.unlocked && track !== 'none') {
      this.ensureTrackPlaying(track);
    }
    this.startCrossfade();
  }

  public setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.startCrossfade();
  }

  private ensureTrackPlaying(track: 'menu' | 'main'): void {
    const el = track === 'menu' ? this.menuAudio : this.mainAudio;
    if (!el || this.disposed) return;
    const expectedGen = this.fadeGen;
    if (el.paused) {
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          // If state changed while play() promise was pending, immediately pause orphaned element
          const stillWanted =
            !this.disposed &&
            this.musicEnabled &&
            this.unlocked &&
            this.desiredTrack === track &&
            expectedGen <= this.fadeGen;
          if (!stillWanted && !el.paused) {
            el.pause();
          }
        }).catch(() => {
          // Browser blocked autoplay; allow next unlock gesture to retry
          if (this.desiredTrack === track && !this.disposed) {
            this.unlocked = false;
          }
        });
      }
    }
  }

  private startCrossfade(): void {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const gen = ++this.fadeGen;
    if (!this.menuAudio && !this.mainAudio) return;

    const duckMul = this.ducked ? DUCK_MULTIPLIER : 1;
    const menuTarget =
      this.musicEnabled && this.unlocked && this.desiredTrack === 'menu'
        ? MENU_VOLUME * duckMul
        : 0;
    const mainTarget =
      this.musicEnabled && this.unlocked && this.desiredTrack === 'main'
        ? MAIN_VOLUME * duckMul
        : 0;

    // Immediately pause tracks when music is globally turned off
    if (!this.musicEnabled) {
      if (this.menuAudio) {
        this.menuAudio.volume = 0;
        if (!this.menuAudio.paused) this.menuAudio.pause();
      }
      if (this.mainAudio) {
        this.mainAudio.volume = 0;
        if (!this.mainAudio.paused) this.mainAudio.pause();
      }
      return;
    }

    const menuStart = this.menuAudio ? this.menuAudio.volume : 0;
    const mainStart = this.mainAudio ? this.mainAudio.volume : 0;
    const steps = Math.max(1, Math.round(CROSSFADE_DURATION_MS / CROSSFADE_STEP_MS));
    let step = 0;

    this.fadeTimer = setInterval(() => {
      if (this.disposed || gen !== this.fadeGen) {
        if (gen === this.fadeGen && this.fadeTimer) {
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
        return;
      }
      step++;
      const t = clamp(step / steps, 0, 1);

      if (this.menuAudio) {
        this.menuAudio.volume = clamp(menuStart + (menuTarget - menuStart) * t, 0, 1);
        if (t >= 1 && menuTarget === 0 && !this.menuAudio.paused) {
          this.menuAudio.pause();
        }
      }
      if (this.mainAudio) {
        this.mainAudio.volume = clamp(mainStart + (mainTarget - mainStart) * t, 0, 1);
        if (t >= 1 && mainTarget === 0 && !this.mainAudio.paused) {
          this.mainAudio.pause();
        }
      }

      if (t >= 1 && this.fadeTimer) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
    }, CROSSFADE_STEP_MS);
  }

  private ensureEngineNodes(ctx: AudioContext): boolean {
    if (
      this.engineOscMain &&
      this.engineOscSub &&
      this.engineSubGain &&
      this.engineFilter &&
      this.engineGain
    ) {
      return true;
    }
    try {
      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const subGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscMain.type = 'sawtooth';
      oscSub.type = 'triangle';
      subGain.gain.value = 0.65;

      filter.type = 'lowpass';
      filter.frequency.value = 320;
      filter.Q.value = 2.4;

      gain.gain.value = 0;

      oscMain.connect(filter);
      oscSub.connect(subGain);
      subGain.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      oscMain.start();
      oscSub.start();

      this.engineOscMain = oscMain;
      this.engineOscSub = oscSub;
      this.engineSubGain = subGain;
      this.engineFilter = filter;
      this.engineGain = gain;
      return true;
    } catch {
      return false;
    }
  }

  private ensureNitroNodes(ctx: AudioContext): boolean {
    if (this.nitroSource && this.nitroFilter && this.nitroGain) return true;
    if (!this.noiseBuffer) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 540;
      filter.Q.value = 0.9;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.nitroSource = src;
      this.nitroFilter = filter;
      this.nitroGain = gain;
      return true;
    } catch {
      return false;
    }
  }

  private teardownEngineNodes(): void {
    this.engineActive = false;
    const stopAndDisconnect = (node: AudioNode | null, stoppable = false) => {
      if (!node) return;
      if (stoppable && 'stop' in node && typeof (node as OscillatorNode).stop === 'function') {
        try {
          (node as OscillatorNode).stop();
        } catch {
          // Already stopped
        }
      }
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    };

    stopAndDisconnect(this.engineOscMain, true);
    stopAndDisconnect(this.engineOscSub, true);
    stopAndDisconnect(this.engineSubGain);
    stopAndDisconnect(this.engineFilter);
    stopAndDisconnect(this.engineGain);
    stopAndDisconnect(this.nitroSource, true);
    stopAndDisconnect(this.nitroFilter);
    stopAndDisconnect(this.nitroGain);

    this.engineOscMain = null;
    this.engineOscSub = null;
    this.engineSubGain = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.nitroSource = null;
    this.nitroFilter = null;
    this.nitroGain = null;
  }

  public updateEngine(params: {
    active: boolean;
    vehicleId: VehicleId;
    rpmNorm: number;
    throttle: number;
    nitroActive: boolean;
    lowFuel: boolean;
  }): void {
    if (this.disposed || !this.soundsEnabled || !this.unlocked || !params.active) {
      if (this.engineActive) this.stopEngine();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (isContextInactive(ctx)) {
      void ctx.resume().catch(() => {});
      return;
    }
    if (!this.ensureEngineNodes(ctx)) return;

    this.engineActive = true;
    const vDef = VEHICLES_BY_ID[params.vehicleId];
    const now = ctx.currentTime;
    const rpm = clamp(params.rpmNorm, 0, 1.15);
    const thr = clamp(params.throttle, 0, 1);

    let waveMain: OscillatorType = 'sawtooth';
    let waveSub: OscillatorType = 'triangle';
    let subRatio = 0.5;
    let pitchSpan = 1.9;
    let filterBase = 240;

    if (vDef.engineTone === 'super') {
      waveMain = 'sawtooth';
      waveSub = 'square';
      subRatio = 0.5;
      pitchSpan = 1.75;
      filterBase = 200;
    } else if (vDef.engineTone === 'bike') {
      waveMain = 'sawtooth';
      waveSub = 'sawtooth';
      subRatio = 1.007;
      pitchSpan = 2.35;
      filterBase = 420;
    } else if (vDef.engineTone === 'vintage') {
      waveMain = 'triangle';
      waveSub = 'square';
      subRatio = 0.5;
      pitchSpan = 1.55;
      filterBase = 190;
    }

    if (this.engineOscMain && this.engineOscSub && this.engineFilter && this.engineGain) {
      if (this.engineOscMain.type !== waveMain) this.engineOscMain.type = waveMain;
      if (this.engineOscSub.type !== waveSub) this.engineOscSub.type = waveSub;

      const baseFreq =
        vDef.enginePitchBase * (0.78 + rpm * pitchSpan + (params.nitroActive ? 0.35 : 0));
      this.engineOscMain.frequency.setTargetAtTime(baseFreq, now, 0.045);
      this.engineOscSub.frequency.setTargetAtTime(baseFreq * subRatio, now, 0.045);
      this.engineFilter.frequency.setTargetAtTime(
        filterBase + rpm * 680 + thr * 420 + (params.nitroActive ? 450 : 0),
        now,
        0.05
      );
      const targetVol = 0.038 + thr * 0.038 + rpm * 0.022;
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.05);
    }

    if (params.nitroActive) {
      if (this.ensureNitroNodes(ctx) && this.nitroGain && this.nitroFilter) {
        this.nitroFilter.frequency.setTargetAtTime(620 + rpm * 460, now, 0.04);
        this.nitroGain.gain.setTargetAtTime(0.11, now, 0.04);
      }
    } else if (this.nitroGain) {
      this.nitroGain.gain.setTargetAtTime(0, now, 0.06);
    }

    if (params.lowFuel) {
      this.playLowFuelBeep();
    }
  }

  public stopEngine(): void {
    this.engineActive = false;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if (this.nitroGain) {
        this.nitroGain.gain.setTargetAtTime(0, now, 0.04);
      }
    }
  }

  private getReadyCtx(): AudioContext | null {
    if (this.disposed || !this.soundsEnabled || !this.unlocked) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (isContextInactive(ctx)) {
      void ctx.resume().catch(() => {});
      return null;
    }
    if (ctx.state !== 'running') return null;
    return ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0
  ): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private playNoise(
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freq: number,
    q = 1,
    delay = 0
  ): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  public playCoin(combo = 0): void {
    const idx = clamp(Math.floor(combo), 0, PENTATONIC_RATIOS.length - 1);
    const base = 780 * PENTATONIC_RATIOS[idx];
    this.playTone(base, base * 1.18, 0.085, 0.11, 'triangle', 0);
    this.playTone(base * 1.5, base * 1.52, 0.11, 0.06, 'sine', 0.032);
  }

  public playGem(): void {
    this.playTone(880, 920, 0.12, 0.09, 'sine', 0);
    this.playTone(1174.66, 1210, 0.13, 0.08, 'triangle', 0.055);
    this.playTone(1567.98, 1660, 0.18, 0.08, 'sine', 0.11);
  }

  public playFuelRefill(): void {
    this.playTone(320, 560, 0.11, 0.1, 'sine', 0);
    this.playTone(460, 740, 0.12, 0.1, 'triangle', 0.09);
    this.playTone(740, 1040, 0.16, 0.08, 'sine', 0.18);
  }

  public playLowFuelBeep(): void {
    const ms = nowMs();
    if (ms - this.lastLowFuelBeepAt < LOW_FUEL_COOLDOWN_MS) return;
    this.lastLowFuelBeepAt = ms;
    this.playTone(980, 960, 0.08, 0.075, 'square', 0);
    this.playTone(980, 960, 0.08, 0.075, 'square', 0.12);
  }

  public playLanding(intensity: number): void {
    const ms = nowMs();
    if (ms - this.lastLandingAt < 110) return;
    this.lastLandingAt = ms;
    const k = clamp(intensity, 0.15, 1);
    this.playTone(115, 42, 0.16, 0.14 * k, 'sine', 0);
    this.playNoise(0.11, 0.08 * k, 'lowpass', 360 + k * 380, 0.8);
  }

  public playBridgeCreak(stress: number): void {
    const ms = nowMs();
    if (ms - this.lastCreakAt < 210) return;
    this.lastCreakAt = ms;
    const k = clamp(stress, 0.15, 1);
    this.playTone(170 + k * 70, 125 + k * 45, 0.09, 0.045 * k, 'sawtooth', 0);
    this.playNoise(0.055, 0.03 * k, 'bandpass', 540, 3.2);
  }

  public playStunt(kind: 'air_time' | 'flip' | 'backflip' | 'neck_flip'): void {
    if (kind === 'air_time') {
      this.playTone(587.33, 660, 0.12, 0.08, 'triangle', 0);
      this.playTone(880, 920, 0.15, 0.06, 'sine', 0.06);
      return;
    }
    if (kind === 'neck_flip') {
      this.playTone(440, 523.25, 0.1, 0.08, 'square', 0);
      this.playTone(659.25, 783.99, 0.18, 0.08, 'triangle', 0.07);
      return;
    }
    // flip / backflip
    this.playTone(523.25, 554, 0.1, 0.09, 'triangle', 0);
    this.playTone(659.25, 680, 0.1, 0.09, 'triangle', 0.06);
    this.playTone(783.99, 810, 0.12, 0.09, 'triangle', 0.12);
    this.playTone(1046.5, 1080, 0.24, 0.1, 'sine', 0.18);
  }

  public playNitroStart(): void {
    this.playNoise(0.32, 0.16, 'bandpass', 420, 0.7, 0);
    this.playTone(120, 480, 0.26, 0.11, 'sawtooth', 0);
  }

  public playNeckSnap(): void {
    this.playNoise(0.09, 0.18, 'bandpass', 1100, 1.4, 0);
    this.playTone(210, 62, 0.14, 0.16, 'sawtooth', 0.01);
    this.playTone(95, 38, 0.22, 0.14, 'triangle', 0.06);
  }

  public playShutter(): void {
    this.playNoise(0.04, 0.14, 'highpass', 1800, 0.7, 0);
    this.playNoise(0.055, 0.12, 'bandpass', 2400, 1.2, 0.055);
  }

  public playUiClick(): void {
    this.playTone(620, 420, 0.045, 0.07, 'triangle', 0);
  }

  public playUpgrade(): void {
    this.playNoise(0.04, 0.08, 'highpass', 2200, 1.4, 0);
    this.playTone(580, 880, 0.1, 0.08, 'triangle', 0.03);
    this.playTone(880, 1175, 0.16, 0.08, 'sine', 0.09);
  }

  public playToolboxOpen(): void {
    this.playTone(392, 415, 0.12, 0.1, 'triangle', 0);
    this.playTone(523.25, 523.25, 0.12, 0.1, 'triangle', 0.08);
    this.playTone(659.25, 659.25, 0.14, 0.1, 'triangle', 0.16);
    this.playTone(783.99, 783.99, 0.18, 0.1, 'sine', 0.24);
    this.playTone(1046.5, 1080, 0.36, 0.12, 'sine', 0.32);
  }

  public dispose(): void {
    this.disposed = true;
    this.fadeGen++;
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.menuAudio) {
      this.menuAudio.pause();
      this.menuAudio.src = '';
      this.menuAudio = null;
    }
    if (this.mainAudio) {
      this.mainAudio.pause();
      this.mainAudio.src = '';
      this.mainAudio = null;
    }
    this.teardownEngineNodes();

    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}

export function createAudioEngine(): AudioEngineAPI {
  return new AudioEngine();
}
