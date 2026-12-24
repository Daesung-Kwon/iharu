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

export type DialLayout = {
  pad: number;
  dialSize: number;
  twoColumn: boolean;
  dialShare: number;
  panelShare: number;
};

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

export const PAST_OPACITY = 0.28;
export const UPCOMING_OPACITY = 0.65;
export const ACTIVE_POP_OUT = 8;
