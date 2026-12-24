/**
 * Slice label policy. Text stays horizontal. Rotated or colliding labels are never used.
 *
 * Overview 1.0x: icon only when the arc chord at the icon radius is wider than icon + 8pt.
 * 90 min or longer may also show one line of text when that chord can hold it.
 * Focus 1.7x+: labels down to 30 min, via a horizontal outer callout or the center focus area.
 */

export const OVERVIEW_TEXT_MIN = 90;
export const ICON_MIN = 30;
export const FOCUS_LABEL_SCALE = 1.7;
export const SLICE_ICON_SIZE = 16;
export const SLICE_ICON_CLEARANCE = 8;
export const SLICE_TITLE_MIN_CHORD = 56;
export const HOUR_LABEL_CLEARANCE = 18;
export const NEEDLE_TIP_EXTRA = 2;
export const NEEDLE_DOT_RADIUS = 3.5;

export type SliceLabelMode = 'none' | 'icon' | 'icon-text' | 'callout' | 'center';

export function sliceSweepDegrees(durationMin: number): number {
  return (Math.max(0, durationMin) / (24 * 60)) * 360;
}

export function sliceSweepRadians(durationMin: number): number {
  return (Math.max(0, durationMin) / (24 * 60)) * Math.PI * 2;
}

/** Straight-line width of the slice at `radius`. */
export function sliceChordWidth(radius: number, durationMin: number): number {
  const sweep = sliceSweepRadians(durationMin);
  if (!(radius > 0) || !(sweep > 0)) return 0;
  return 2 * radius * Math.sin(Math.min(sweep, Math.PI) / 2);
}

export function overviewIconFits(
  radius: number,
  durationMin: number,
  iconSize = SLICE_ICON_SIZE,
): boolean {
  return sliceChordWidth(radius, durationMin) > iconSize + SLICE_ICON_CLEARANCE;
}

/** Top-left of an icon box so the glyph center sits on the polar point. */
export function iconOverlayOrigin(
  point: { x: number; y: number },
  iconSize = SLICE_ICON_SIZE,
): { left: number; top: number } {
  return {
    left: point.x - iconSize / 2,
    top: point.y - iconSize / 2,
  };
}

export function sliceLabelMode(params: {
  durationMin: number;
  scale: number;
  isFocused: boolean;
  narrow?: boolean;
  iconRadius?: number;
}): SliceLabelMode {
  const duration = params.durationMin;
  if (params.scale >= FOCUS_LABEL_SCALE) {
    if (duration < ICON_MIN && !params.isFocused) return 'none';
    if (params.iconRadius != null && sliceChordWidth(params.iconRadius, duration) > SLICE_TITLE_MIN_CHORD) {
      return 'icon-text';
    }
    return 'callout';
  }
  if (params.iconRadius != null && !overviewIconFits(params.iconRadius, duration)) {
    return 'none';
  }
  if (duration >= OVERVIEW_TEXT_MIN) return 'icon-text';
  if (duration >= ICON_MIN) return 'icon';
  return 'none';
}

export const HOUR_LABEL_HALF = 8;

/** Hour labels sit outside the needle dot, with white space between them. */
export function hourLabelRadius(outerR: number, labelR: number, popOut = 8, dialSize?: number): number {
  const desired = Math.max(labelR, outerR + popOut + HOUR_LABEL_CLEARANCE);
  if (dialSize == null) return desired;
  return Math.min(desired, dialSize / 2 - HOUR_LABEL_HALF);
}

export function needleOuterRadius(outerR: number, popOut = 0): number {
  return needleTipRadius(outerR, popOut) + NEEDLE_DOT_RADIUS;
}

export function needleTipRadius(outerR: number, popOut = 0): number {
  return outerR + popOut + NEEDLE_TIP_EXTRA;
}

export function sliceLabelInk(fill: string, white = '#FFFFFF', ink = '#0F1419'): string {
  const hex = fill.replace('#', '');
  if (hex.length !== 6) return ink;
  const n = Number.parseInt(hex, 16);
  const channel = (shift: number) => {
    const s = ((n >> shift) & 255) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  const whiteContrast = (1.05) / (luminance + 0.05);
  return whiteContrast >= 3 ? white : ink;
}

export function overviewShowsText(durationMin: number): boolean {
  return durationMin >= OVERVIEW_TEXT_MIN;
}

export function focusShowsLabel(durationMin: number): boolean {
  return durationMin >= ICON_MIN;
}
