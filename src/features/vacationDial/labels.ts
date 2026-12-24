/**
 * Slice label policy. Text stays horizontal. Rotated or colliding labels are never used.
 *
 * Overview 1.0x: icon + 1-line text only when duration >= 90 min (22.5 deg).
 * 30~89 min: 16px icon, or the color arc alone.
 * Focus 1.7x+: labels down to 30 min, via a horizontal outer callout or the center focus area.
 */

export const OVERVIEW_TEXT_MIN = 90;
export const ICON_MIN = 30;
export const FOCUS_LABEL_SCALE = 1.7;

export type SliceLabelMode = 'none' | 'icon' | 'icon-text' | 'callout' | 'center';

export function sliceSweepDegrees(durationMin: number): number {
  return (Math.max(0, durationMin) / (24 * 60)) * 360;
}

export function sliceLabelMode(params: {
  durationMin: number;
  scale: number;
  isFocused: boolean;
  narrow?: boolean;
}): SliceLabelMode {
  const duration = params.durationMin;
  if (params.scale >= FOCUS_LABEL_SCALE) {
    if (duration < ICON_MIN) return 'none';
    if (params.isFocused || params.narrow) return 'center';
    return 'callout';
  }
  if (duration >= OVERVIEW_TEXT_MIN) return 'icon-text';
  if (duration >= ICON_MIN) return 'icon';
  return 'none';
}

export function overviewShowsText(durationMin: number): boolean {
  return durationMin >= OVERVIEW_TEXT_MIN;
}

export function focusShowsLabel(durationMin: number): boolean {
  return durationMin >= ICON_MIN;
}
