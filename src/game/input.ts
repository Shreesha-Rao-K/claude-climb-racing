import type { HudHitRects, InputState, Rect } from '../core/types';

export interface InputCallbacks {
  onPause?: () => void;
  onNitroTap?: () => void;
  onRestart?: () => void;
  onGesture?: () => void;
}

type PointerZone = 'gas' | 'brake' | 'nitro' | 'pause';

function hitRect(px: number, py: number, rect: Rect, pad = 0): boolean {
  return (
    rect.w > 0 &&
    rect.h > 0 &&
    px >= rect.x - pad &&
    px <= rect.x + rect.w + pad &&
    py >= rect.y - pad &&
    py <= rect.y + rect.h + pad
  );
}

/**
 * Unified keyboard + multi-touch pointer input controller.
 * Safe to instantiate in headless Node/Vitest environments without DOM.
 */
export class InputManager {
  private keyGas = false;
  private keyBrake = false;
  private keyNitro = false;

  private extGas = false;
  private extBrake = false;
  private extNitro = false;
  private useExternal = false;

  private pointerZones = new Map<number, PointerZone>();
  private hitRects: HudHitRects | null = null;
  private targetEl: HTMLElement | HTMLCanvasElement | null = null;
  private callbacks: InputCallbacks = {};
  private showPedals = true;

  private boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
  private boundKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
  private boundPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
  private boundPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
  private boundPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
  private boundBlur = () => this.clear();
  private boundVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.clear();
    }
  };

  setCallbacks(callbacks: InputCallbacks): void {
    this.callbacks = callbacks;
  }

  setHudHitRects(rects: HudHitRects | null): void {
    this.hitRects = rects;
  }

  setShowPedals(show: boolean): void {
    this.showPedals = show;
  }

  setExternal(partial: Partial<InputState>): void {
    this.useExternal = true;
    if (typeof partial.gas === 'boolean') this.extGas = partial.gas;
    if (typeof partial.brake === 'boolean') this.extBrake = partial.brake;
    if (typeof partial.nitro === 'boolean') this.extNitro = partial.nitro;
  }

  clearExternal(): void {
    this.useExternal = false;
    this.extGas = false;
    this.extBrake = false;
    this.extNitro = false;
  }

  clear(): void {
    this.keyGas = false;
    this.keyBrake = false;
    this.keyNitro = false;
    this.pointerZones.clear();
  }

  getState(): InputState {
    let ptrGas = false;
    let ptrBrake = false;
    let ptrNitro = false;
    for (const z of this.pointerZones.values()) {
      if (z === 'gas') ptrGas = true;
      if (z === 'brake') ptrBrake = true;
      if (z === 'nitro') ptrNitro = true;
    }
    return {
      gas: this.keyGas || ptrGas || (this.useExternal && this.extGas),
      brake: this.keyBrake || ptrBrake || (this.useExternal && this.extBrake),
      nitro: this.keyNitro || ptrNitro || (this.useExternal && this.extNitro),
    };
  }

  attach(el: HTMLElement | HTMLCanvasElement): void {
    this.detach();
    this.targetEl = el;
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.boundKeyDown);
      window.addEventListener('keyup', this.boundKeyUp);
      window.addEventListener('blur', this.boundBlur);
      window.addEventListener('pagehide', this.boundBlur);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibilityChange);
    }
    el.addEventListener('pointerdown', this.boundPointerDown as EventListener);
    el.addEventListener('pointermove', this.boundPointerMove as EventListener);
    el.addEventListener('pointerup', this.boundPointerUp as EventListener);
    el.addEventListener('pointercancel', this.boundPointerUp as EventListener);
    el.addEventListener('lostpointercapture', this.boundPointerUp as EventListener);
  }

  detach(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.boundKeyDown);
      window.removeEventListener('keyup', this.boundKeyUp);
      window.removeEventListener('blur', this.boundBlur);
      window.removeEventListener('pagehide', this.boundBlur);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    }
    if (this.targetEl) {
      this.targetEl.removeEventListener('pointerdown', this.boundPointerDown as EventListener);
      this.targetEl.removeEventListener('pointermove', this.boundPointerMove as EventListener);
      this.targetEl.removeEventListener('pointerup', this.boundPointerUp as EventListener);
      this.targetEl.removeEventListener('pointercancel', this.boundPointerUp as EventListener);
      this.targetEl.removeEventListener('lostpointercapture', this.boundPointerUp as EventListener);
      this.targetEl = null;
    }
    this.clear();
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!target || typeof HTMLElement === 'undefined') return false;
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.isTypingTarget(e.target)) return;
    this.callbacks.onGesture?.();

    switch (e.code) {
      case 'ArrowRight':
      case 'KeyD':
      case 'KeyW':
      case 'ArrowUp':
        this.keyGas = true;
        e.preventDefault();
        break;
      case 'ArrowLeft':
      case 'KeyA':
      case 'KeyS':
      case 'ArrowDown':
        this.keyBrake = true;
        e.preventDefault();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'Space':
        if (!this.keyNitro && !e.repeat) {
          this.callbacks.onNitroTap?.();
        }
        this.keyNitro = true;
        e.preventDefault();
        break;
      case 'KeyP':
      case 'Escape':
        if (!e.repeat) {
          this.callbacks.onPause?.();
        }
        e.preventDefault();
        break;
      case 'KeyR':
        if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
          this.callbacks.onRestart?.();
          e.preventDefault();
        }
        break;
      default:
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    switch (e.code) {
      case 'ArrowRight':
      case 'KeyD':
      case 'KeyW':
      case 'ArrowUp':
        this.keyGas = false;
        break;
      case 'ArrowLeft':
      case 'KeyA':
      case 'KeyS':
      case 'ArrowDown':
        this.keyBrake = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'Space':
        this.keyNitro = false;
        break;
      default:
        break;
    }
  }

  private getCanvasPoint(e: PointerEvent): { x: number; y: number } | null {
    if (!this.targetEl) return null;
    const rect = this.targetEl.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private resolveZone(x: number, y: number, extraPad = 0): PointerZone | null {
    if (!this.hitRects) return null;
    if (hitRect(x, y, this.hitRects.pause, 10 + extraPad * 0.25)) return 'pause';
    if (hitRect(x, y, this.hitRects.nitro, 12 + extraPad * 0.6)) return 'nitro';
    if (this.showPedals) {
      if (hitRect(x, y, this.hitRects.brake, 16 + extraPad)) return 'brake';
      if (hitRect(x, y, this.hitRects.gas, 16 + extraPad)) return 'gas';
    }
    return null;
  }

  private handlePointerDown(e: PointerEvent): void {
    this.callbacks.onGesture?.();
    const pt = this.getCanvasPoint(e);
    if (!pt) return;
    const zone = this.resolveZone(pt.x, pt.y);
    if (!zone) return;

    e.preventDefault();
    try {
      this.targetEl?.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events.
    }

    if (zone === 'pause') {
      this.callbacks.onPause?.();
      return;
    }
    if (zone === 'nitro') {
      this.callbacks.onNitroTap?.();
    }
    this.pointerZones.set(e.pointerId, zone);
  }

  private handlePointerMove(e: PointerEvent): void {
    const held = this.pointerZones.get(e.pointerId);
    if (!held) return;
    const pt = this.getCanvasPoint(e);
    if (!pt) return;
    // Generous +20px extra release hysteresis (+36px total on pedals) avoids jitter on bumpy hills.
    const zone = this.resolveZone(pt.x, pt.y, 20);
    if (zone === 'gas' || zone === 'brake' || zone === 'nitro') {
      this.pointerZones.set(e.pointerId, zone);
    } else {
      this.pointerZones.delete(e.pointerId);
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    this.pointerZones.delete(e.pointerId);
  }
}
