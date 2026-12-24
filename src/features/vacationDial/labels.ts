/**
 * Slice label policy. Text stays horizontal. Rotated or colliding labels are never used.
 *
 * Overview 1.0x: icon only when the arc chord at the icon radius is wider than icon + 8pt.
 * 90 min or longer may also show one line of text when that chord can hold it.
 * Focus 1.7x+: labels down to 30 min, via a horizontal outer callout or the center focus area.
 */

export const OVERVIEW_TEXT_MIN = 90;
export const ICON_MIN = 30;
export const FOCUS_LABEL_SCALE = 1.04;
export const SLICE_ICON_SIZE = 16;
export const SLICE_ICON_MIN = 9;
export const SLICE_ICON_OMIT_CHORD = 12;
export const SLICE_ICON_CLEARANCE = 8;
export const SLICE_TITLE_MIN_CHORD = 56;
export const FOCUS_TITLE_MIN = 60;
export const FOCUS_TITLE_FONT = 12;
export const FOCUS_TITLE_LINE = 16;
export const FOCUS_TITLE_WIDTH = 108;
export const FOCUS_TITLE_HEIGHT = 18;
export const FOCUS_TITLE_GAP = 116;
export const HOUR_TITLE_GAP = 28;
export const NEEDLE_TITLE_CLEARANCE = 8;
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

/**
 * Icon size that stays inside the slice chord after the camera scale.
 * The returned size is in dial coordinates. Null means the zoomed chord
 * is still too narrow for even a compact glyph.
 */
export function sliceIconSizeForChord(
  chord: number,
  scale = 1,
  maxSize = SLICE_ICON_SIZE,
): number | null {
  const zoom = Math.max(scale, 1);
  const visualChord = chord * zoom;
  if (!(visualChord >= SLICE_ICON_OMIT_CHORD)) return null;
  const fitted = Math.floor(visualChord - 4);
  if (fitted < SLICE_ICON_MIN) return null;
  return Math.min(maxSize, fitted) / zoom;
}

export function nearestUpcomingActivityId(
  activities: { id: string; startMin: number }[],
  nowMin: number | null,
): string | null {
  if (activities.length === 0) return null;
  const now = nowMin ?? 0;
  const ordered = [...activities].sort((a, b) => a.startMin - b.startMin);
  return (ordered.find(row => row.startMin > now) ?? ordered[0]).id;
}

/** Focused activity, or the next activity when the current slice is free time. */
export function focusTitleAnchorId(params: {
  focusedId: string | null;
  activities: { id: string; startMin: number }[];
  nowMin: number | null;
}): string | null {
  if (params.focusedId && params.activities.some(row => row.id === params.focusedId)) {
    return params.focusedId;
  }
  return nearestUpcomingActivityId(params.activities, params.nowMin);
}

export function focusTitleCandidateIds(params: {
  anchorId: string | null;
  activities: { id: string; durationMin: number }[];
  neighborIds?: Array<string | null | undefined>;
}): string[] {
  const ids: string[] = [];
  const add = (id: string | null | undefined) => {
    if (id && !ids.includes(id)) ids.push(id);
  };
  add(params.anchorId);
  for (const id of params.neighborIds ?? []) add(id);
  for (const row of params.activities) {
    if (row.durationMin >= FOCUS_TITLE_MIN) add(row.id);
  }
  return ids;
}

export function titleHitsPoint(
  title: { x: number; y: number },
  point: { x: number; y: number },
  gap: number,
): boolean {
  return Math.hypot(title.x - point.x, title.y - point.y) < gap;
}

/** Keep a title box at least `clearance` away from the needle dot. */
export function nudgeTitleFromNeedle(
  title: { x: number; y: number },
  needle: { x: number; y: number } | null,
  clearance = NEEDLE_TITLE_CLEARANCE,
  halfWidth = FOCUS_TITLE_WIDTH / 2,
  halfHeight = FOCUS_TITLE_HEIGHT / 2,
): { x: number; y: number } {
  if (!needle) return title;
  const left = title.x - halfWidth;
  const right = title.x + halfWidth;
  const top = title.y - halfHeight;
  const bottom = title.y + halfHeight;
  const overlapsX = needle.x >= left - clearance && needle.x <= right + clearance;
  const overlapsY = needle.y >= top - clearance && needle.y <= bottom + clearance;
  if (!overlapsX || !overlapsY) return title;
  if (title.x <= needle.x) {
    return { x: needle.x - clearance - halfWidth, y: title.y };
  }
  return { x: needle.x + clearance + halfWidth, y: title.y };
}

export function titleInsideViewport(
  title: { x: number; y: number },
  viewport: { width: number; height: number },
): boolean {
  return title.x >= 0 && title.y >= 0 && title.x <= viewport.width && title.y <= viewport.height;
}

/** Push neighboring title boxes apart so Korean names stay fully visible. */
export function separateTitleBoxes(
  titles: { id: string; point: { x: number; y: number } }[],
  width = FOCUS_TITLE_WIDTH,
  gap = 8,
): { id: string; point: { x: number; y: number } }[] {
  const ordered = titles
    .map(title => ({ id: title.id, point: { ...title.point } }))
    .sort((a, b) => a.point.x - b.point.x || a.point.y - b.point.y);
  for (let i = 1; i < ordered.length; i += 1) {
    const prev = ordered[i - 1];
    const current = ordered[i];
    const minCenterGap = width + gap;
    if (Math.abs(current.point.y - prev.point.y) > FOCUS_TITLE_HEIGHT) continue;
    const overlap = minCenterGap - (current.point.x - prev.point.x);
    if (overlap <= 0) continue;
    prev.point.x -= overlap / 2;
    current.point.x += overlap / 2;
  }
  return ordered;
}

export function clampTitleToViewport(
  title: { x: number; y: number },
  viewport: { width: number; height: number },
  halfWidth = FOCUS_TITLE_WIDTH / 2,
  halfHeight = FOCUS_TITLE_HEIGHT / 2,
): { x: number; y: number } {
  return {
    x: Math.min(viewport.width - halfWidth, Math.max(halfWidth, title.x)),
    y: Math.min(viewport.height - halfHeight, Math.max(halfHeight, title.y)),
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
  const desired = Math.max(labelR, outerR + popOut + 8 + 2 + HOUR_LABEL_CLEARANCE);
  if (dialSize == null) return desired;
  return Math.min(desired, dialSize / 2 - HOUR_LABEL_HALF);
}

export function needleOuterRadius(outerR: number, popOut = 0): number {
  return needleTipRadius(outerR, popOut) + NEEDLE_DOT_RADIUS;
}

export function needleTipRadius(outerR: number, popOut = 0): number {
  return outerR + popOut + 4;
}

/** Needle starts on the inner donut edge so the center text stays clear. */
export function needleStartRadius(innerR: number): number {
  return innerR;
}

export function focusOuterLabelVisible(
  startMin: number,
  endMin: number,
  focusMinute: number,
  inFocalWindow: (startMin: number, endMin: number, focusMinute: number) => boolean,
): boolean {
  return inFocalWindow(startMin, endMin, focusMinute);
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
