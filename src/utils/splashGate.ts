/**
 * Native splash hand-off.
 *
 * The native splash (#FFFBF2 + symbol) stays up until the first real screen has
 * laid out and the saved theme is known, then hides once with a 200ms fade.
 * A safety timer force-hides it if readiness never arrives.
 */

export const SPLASH_FADE_MS = 200;
/**
 * Safety timeout. Measured cold-start ready times are recorded in the
 * icon-impact checklist; keep this above the slowest ready time plus margin.
 */
export const SPLASH_SAFETY_TIMEOUT_MS = 6000;

type HideFn = () => Promise<unknown> | unknown;

export function createSplashGate(hide: HideFn, onHidden?: () => void) {
  let hidden = false;
  let laidOut = false;
  let themeReady = false;

  const hideOnce = () => {
    if (hidden) return false;
    hidden = true;
    try {
      const result = hide();
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        (result as Promise<unknown>).catch(() => {});
      }
    } catch {
      // Hiding is best effort; never throw into render.
    }
    onHidden?.();
    return true;
  };

  const maybeHide = () => {
    if (laidOut && themeReady) hideOnce();
  };

  return {
    /** Call from the root/navigator container onLayout. */
    onFirstLayout() {
      laidOut = true;
      maybeHide();
    },
    /** Call when the persisted theme has been read (or failed). */
    onThemeReady() {
      themeReady = true;
      maybeHide();
    },
    /** Safety timeout. */
    forceHide() {
      hideOnce();
    },
    isHidden() {
      return hidden;
    },
  };
}

// App registers its gate here; the tab navigator reports its first layout.
let firstScreenListener: (() => void) | null = null;

export function setFirstScreenLayoutListener(listener: (() => void) | null) {
  firstScreenListener = listener;
}

export function notifyFirstScreenLayout() {
  firstScreenListener?.();
}
