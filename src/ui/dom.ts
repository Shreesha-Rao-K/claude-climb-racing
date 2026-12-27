/**
 * Shared DOM sanitization and modal accessibility helpers.
 */

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeImageDataUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url.trim())) {
    return url.trim();
  }
  return '';
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export interface ModalHandle {
  el: HTMLElement;
  close: () => void;
}

/**
 * Traps Tab/Shift+Tab keyboard focus inside a modal container while open,
 * and returns a cleanup function that restores previous focus.
 */
export function trapFocus(container: HTMLElement): () => void {
  const prevFocused =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const getFocusable = (): HTMLElement[] =>
    Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement
    );

  // Move focus into the modal on open (without scrolling)
  const initialFocus = () => {
    if (!container.isConnected) return;
    if (container.contains(document.activeElement)) return;
    const focusables = getFocusable();
    const target = focusables[0] ?? container;
    if (target === container && !container.hasAttribute('tabindex')) {
      container.setAttribute('tabindex', '-1');
    }
    try {
      target.focus({ preventScroll: true });
    } catch {
      /* ignore focus errors on detached elements */
    }
  };
  queueMicrotask(initialFocus);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !container.isConnected) return;
    const focusables = getFocusable();
    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (e.shiftKey) {
      if (!active || !container.contains(active) || active === first) {
        e.preventDefault();
        last.focus();
      }
    } else if (!active || !container.contains(active) || active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  container.addEventListener('keydown', onKeyDown);

  return () => {
    container.removeEventListener('keydown', onKeyDown);
    if (prevFocused && prevFocused.isConnected) {
      try {
        prevFocused.focus({ preventScroll: true });
      } catch {
        /* ignore focus restore failures */
      }
    }
  };
}
