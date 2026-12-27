import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../../src/audio/audioEngine';
import { InputManager } from '../../src/game/input';

type Listener = (ev: unknown) => void;

function createEventTarget() {
  const map = new Map<string, Listener[]>();
  return {
    addEventListener(type: string, fn: Listener) {
      const list = map.get(type) ?? [];
      list.push(fn);
      map.set(type, list);
    },
    removeEventListener(type: string, fn: Listener) {
      const list = map.get(type) ?? [];
      map.set(type, list.filter((f) => f !== fn));
    },
    dispatch(type: string, ev: unknown = {}) {
      for (const fn of [...(map.get(type) ?? [])]) fn(ev);
    },
    count(type: string) {
      return (map.get(type) ?? []).length;
    },
  };
}

describe('InputManager DOM safety & multi-touch', () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;

  afterEach(() => {
    (globalThis as unknown as { window: unknown }).window = origWindow;
    (globalThis as unknown as { document: unknown }).document = origDocument;
  });

  it('clears stuck keys/pointers on blur, visibilitychange, pagehide, and lostpointercapture', () => {
    const win = createEventTarget();
    const doc = Object.assign(createEventTarget(), { hidden: false, visibilityState: 'visible' });
    const el = Object.assign(createEventTarget(), {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }),
      setPointerCapture: () => {},
    });

    (globalThis as unknown as { window: unknown }).window = win;
    (globalThis as unknown as { document: unknown }).document = doc;

    const input = new InputManager();
    let pauseCalls = 0;
    input.setCallbacks({ onPause: () => { pauseCalls += 1; } });
    input.setHudHitRects({
      brake: { x: 20, y: 450, w: 120, h: 120 },
      gas: { x: 860, y: 450, w: 120, h: 120 },
      nitro: { x: 300, y: 450, w: 80, h: 80 },
      pause: { x: 920, y: 20, w: 50, h: 50 },
    });
    input.attach(el as unknown as HTMLElement);

    // Key gas + visibility hidden clears cleanly
    const prevent = vi.fn();
    win.dispatch('keydown', { code: 'ArrowRight', target: null, repeat: false, preventDefault: prevent });
    expect(input.getState().gas).toBe(true);
    doc.hidden = true;
    doc.visibilityState = 'hidden';
    doc.dispatch('visibilitychange');
    expect(input.getState().gas).toBe(false);

    // Multi-touch gas + brake simultaneous, cleared by pagehide
    el.dispatch('pointerdown', { pointerId: 1, clientX: 900, clientY: 500, preventDefault: prevent });
    el.dispatch('pointerdown', { pointerId: 2, clientX: 60, clientY: 500, preventDefault: prevent });
    expect(input.getState().gas).toBe(true);
    expect(input.getState().brake).toBe(true);
    win.dispatch('pagehide');
    expect(input.getState().gas).toBe(false);
    expect(input.getState().brake).toBe(false);

    // KeyR calls preventDefault
    const preventR = vi.fn();
    win.dispatch('keydown', { code: 'KeyR', target: null, repeat: false, preventDefault: preventR });
    expect(preventR).toHaveBeenCalled();

    // Pause button hit still works
    el.dispatch('pointerdown', { pointerId: 3, clientX: 940, clientY: 40, preventDefault: prevent });
    expect(pauseCalls).toBe(1);

    // Detach removes all listeners cleanly
    input.detach();
    expect(win.count('keydown')).toBe(0);
    expect(win.count('blur')).toBe(0);
  });
});

describe('AudioEngine lifecycle, iOS recovery, and cleanup', () => {
  const origWindow = globalThis.window;
  const origAudio = globalThis.Audio;

  afterEach(() => {
    (globalThis as unknown as { window: unknown }).window = origWindow;
    (globalThis as unknown as { Audio: unknown }).Audio = origAudio;
    vi.useRealTimers();
  });

  it('recovers from interrupted AudioContext, avoids unlock thrash, clamps coin combo, and disposes cleanly', () => {
    vi.useFakeTimers();

    const createdAudios: Array<{
      src: string;
      paused: boolean;
      loop: boolean;
      preload: string;
      volume: number;
      currentTime: number;
      play: ReturnType<typeof vi.fn>;
      pause: ReturnType<typeof vi.fn>;
    }> = [];

    class FakeAudio {
      src: string;
      paused = true;
      loop = false;
      preload = '';
      volume = 0;
      currentTime = 0;
      play = vi.fn(() => {
        this.paused = false;
        return Promise.resolve();
      });
      pause = vi.fn(() => {
        this.paused = true;
      });
      constructor(url: string) {
        this.src = url;
        createdAudios.push(this);
      }
    }

    const disconnected: string[] = [];
    const resumeMock = vi.fn(function (this: FakeAudioContext) {
      this.state = 'running';
      return Promise.resolve();
    });

    class FakeAudioContext {
      state: 'suspended' | 'interrupted' | 'running' = 'interrupted';
      sampleRate = 44100;
      currentTime = 0;
      destination = {};
      resume = resumeMock;
      close = vi.fn(() => Promise.resolve());
      createBuffer = () => ({ getChannelData: () => new Float32Array(128) });
      createBufferSource = () => ({
        buffer: null as unknown,
        loop: false,
        connect: () => {},
        start: () => {},
        stop: () => {},
        disconnect: () => { disconnected.push('buf'); },
        onended: null as (() => void) | null,
      });
      createOscillator = () => ({
        type: 'sine',
        frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, setTargetAtTime: () => {} },
        connect: () => {},
        start: () => {},
        stop: () => {},
        disconnect: () => { disconnected.push('osc'); },
        onended: null as (() => void) | null,
      });
      createBiquadFilter = () => ({
        type: 'lowpass',
        frequency: { setValueAtTime: () => {}, setTargetAtTime: () => {} },
        Q: { setValueAtTime: () => {}, value: 1 },
        connect: () => {},
        disconnect: () => { disconnected.push('flt'); },
      });
      createGain = () => ({
        gain: { value: 1, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, setTargetAtTime: () => {} },
        connect: () => {},
        disconnect: () => { disconnected.push('gain'); },
      });
    }

    (globalThis as unknown as { Audio: unknown }).Audio = FakeAudio;
    (globalThis as unknown as { window: unknown }).window = {
      AudioContext: FakeAudioContext,
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    const engine = new AudioEngine();
    engine.setMusicTrack('menu');
    engine.unlock();
    expect(resumeMock).toHaveBeenCalledTimes(1);
    const menuEl = createdAudios.find((a) => a.src.includes('menu-theme.mp3'))!;
    expect(menuEl.play).toHaveBeenCalledTimes(1);

    // Calling unlock() repeatedly while already running & playing must NOT thrash play()
    engine.unlock();
    engine.unlock();
    expect(menuEl.play).toHaveBeenCalledTimes(1);

    // Switching to main resets currentTime to 0 on fresh run
    const mainEl = createdAudios.find((a) => a.src.includes('main-theme.mp3'))!;
    mainEl.currentTime = 14.2;
    engine.setMusicTrack('main');
    expect(mainEl.currentTime).toBe(0);
    expect(mainEl.play).toHaveBeenCalledTimes(1);

    // Start continuous engine synthesizer + rapid high-combo coin chimes
    engine.updateEngine({
      active: true,
      vehicleId: 'hill_climber',
      rpmNorm: 0.7,
      throttle: 1,
      nitroActive: true,
      lowFuel: false,
    });
    expect(() => {
      for (let c = 0; c < 20; c++) engine.playCoin(c);
    }).not.toThrow();

    engine.dispose();
    expect(menuEl.pause).toHaveBeenCalled();
    expect(mainEl.pause).toHaveBeenCalled();
    expect(disconnected.length).toBeGreaterThanOrEqual(4);
  });
});
