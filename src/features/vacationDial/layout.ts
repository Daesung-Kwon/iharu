/**
 * Dial canvas size and Plan clock layout by window width.
 * compact < 600, medium 600-839, expanded >= 840.
 */

export const COMPACT_PAD = 16;
export const EXPANDED_PAD = 24;
export const SE_DIAL_MAX = 300;
export const COMPACT_DIAL_MAX = 320;
export const EXPANDED_DIAL_MIN = 460;
export const EXPANDED_DIAL_MAX = 500;
export const EXPANDED_DIAL_SHARE = 0.58;
export const EXPANDED_PANEL_SHARE = 0.42;

export const CLOCK_FOCUS_HEIGHT = 120;
/** Title plus the add button and the vacation-day CTA. */
export const CLOCK_EMPTY_HEIGHT = 148;
export const CLOCK_BAR_HEIGHT = 44;
export const CLOCK_GAP = 12;
export const CLOCK_MIN_DIAL = 120;
/** Extra shrink on SE-class screens so the edit and preset buttons clear the bar. */
export const CLOCK_SE_BREATHING = 24;
export const CLOCK_BOTTOM_MARGIN = 12;
export const SE_SHORT_HEIGHT = 700;

export type DialLayout = {
  pad: number;
  dialSize: number;
  twoColumn: boolean;
  dialShare: number;
  panelShare: number;
};

export type ClockFit = DialLayout & {
  clipWidth: number;
  clipHeight: number;
  reservedHeight: number;
};

/** iPad portrait clock uses one column. Landscape keeps the dial and detail split. */
export function clockPortraitSingleColumn(width: number, clockOpen: boolean): boolean {
  return clockOpen && width >= 600 && width < 840;
}

export function clockShowsBottomBar(itemCount: number): boolean {
  return itemCount > 0;
}

export function focusClipHeight(dialSize: number): number {
  return Math.max(120, Math.round(dialSize * 0.62));
}

export function dialLayoutForWindow(width: number, height: number): DialLayout {
  if (width >= 840) {
    const pad = EXPANDED_PAD;
    const canvas = Math.max(0, width * EXPANDED_DIAL_SHARE - pad * 2);
    const byHeight = Math.max(EXPANDED_DIAL_MIN, height - 160);
    const dialSize = Math.min(EXPANDED_DIAL_MAX, Math.max(EXPANDED_DIAL_MIN, Math.min(canvas, byHeight)));
    return {
      pad,
      dialSize,
      twoColumn: true,
      dialShare: EXPANDED_DIAL_SHARE,
      panelShare: EXPANDED_PANEL_SHARE,
    };
  }
  if (width >= 600) {
    const pad = EXPANDED_PAD;
    return {
      pad,
      dialSize: Math.min(400, Math.max(240, width - pad * 2)),
      twoColumn: false,
      dialShare: 1,
      panelShare: 1,
    };
  }
  const pad = COMPACT_PAD;
  const cap = width <= 375 ? SE_DIAL_MAX : COMPACT_DIAL_MAX;
  return {
    pad,
    dialSize: Math.min(width - pad * 2, cap),
    twoColumn: false,
    dialShare: 1,
    panelShare: 1,
  };
}

/**
 * Fit the dial, focus block, and bottom bar into the measured height above
 * the tab bar. `availableHeight` is the clock panel after header and tab bar.
 */
export function isShortClockScreen(width: number, windowHeight: number): boolean {
  return width <= 375 || windowHeight <= SE_SHORT_HEIGHT;
}

export function clockFitForAvailable(
  width: number,
  availableHeight: number,
  empty = false,
  windowHeight = availableHeight,
): ClockFit {
  const height = Math.max(0, availableHeight);
  const base = dialLayoutForWindow(width, height);
  const breathing = isShortClockScreen(width, windowHeight) ? CLOCK_SE_BREATHING + CLOCK_BOTTOM_MARGIN : 0;
  if (base.twoColumn) {
    const reserved = CLOCK_BAR_HEIGHT + CLOCK_GAP;
    const dialBudget = Math.max(CLOCK_MIN_DIAL, height - reserved);
    const dialSize = Math.min(base.dialSize, dialBudget, Math.max(CLOCK_MIN_DIAL, width * base.dialShare - base.pad * 2));
    return {
      ...base,
      dialSize,
      clipWidth: Math.max(CLOCK_MIN_DIAL, width * base.dialShare - base.pad),
      clipHeight: dialSize,
      reservedHeight: reserved,
    };
  }
  const focus = empty ? CLOCK_EMPTY_HEIGHT : CLOCK_FOCUS_HEIGHT;
  const reserved = focus + CLOCK_BAR_HEIGHT + CLOCK_GAP * 2 + breathing;
  const dialBudget = Math.max(CLOCK_MIN_DIAL, height - reserved);
  const dialSize = Math.min(base.dialSize, dialBudget, Math.max(CLOCK_MIN_DIAL, width - base.pad * 2));
  return {
    ...base,
    dialSize,
    clipWidth: Math.max(CLOCK_MIN_DIAL, width - base.pad * 2),
    clipHeight: dialSize,
    reservedHeight: reserved,
  };
}

/** True when dial + reserved chrome fit in the available height. */
export function clockFitsAvailable(fit: ClockFit, availableHeight: number): boolean {
  return fit.clipHeight + fit.reservedHeight <= availableHeight + 0.5;
}

export const PAST_OPACITY = 0.28;
export const UPCOMING_OPACITY = 0.65;
export const ACTIVE_POP_OUT = 8;
