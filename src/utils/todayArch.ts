/**
 * Phone zoom-view arch (option 1, v2). Pure geometry and label layout.
 * No React Native imports.
 */

import { categoryColor } from '../constants/designTokens';
import { overviewClockSize, phoneClockViewSize } from './todayDial';
import {
  MINUTES_PER_DAY,
  SLEEP_END_MIN,
  SLEEP_SLICE_FILL,
  SLEEP_START_MIN,
  clockRenderSlots,
  clampMinute,
  donutSlicePath,
  formatClock,
  formatHourTick,
  polarPoint,
  wrapClockWedgeLabel,
  type DialItem,
} from './todayDial';

export const ARCH_WINDOW_HOURS = 5;
export const ARCH_HALF_DEG = 90;
export const ARCH_SIDE_INSET = 32;
export const ARCH_SE_DIAMETER = 268;
export const ARCH_SE_ROUT = 134;
export const ARCH_SE_THICKNESS = 58;
export const ARCH_SCREEN_MARGIN = 16;
export const ARCH_HOUR_FONT = 13;
export const ARCH_HOUR_GAP = 6;
export const ARCH_HOUR_MIN_GAP = 8;
export const ARCH_TICK_LENGTH = 4;
export const ARCH_TICK_WIDTH = 1.5;
export const ARCH_ACTIVE_WIDTH = 2;
export const ARCH_SHORT_MINUTES = 30;
export const ARCH_SHORT_FONT = 13;
export const ARCH_SHORT_ICON = 16;
export const ARCH_SHORT_DOT = 14;
export const ARCH_SUN_SIZE = 30;
export const ARCH_TIME_FONT = 16;
export const ARCH_HINT_HEIGHT = 28;
export const ARCH_HINT_FONT = 13;
export const ARCH_TOP_PAD = 20;
export const ARCH_CONTENT_CLEARANCE = 3;
export const ARCH_TEXT_CLEARANCE = 4;
export const ARCH_EMPTY_STROKE = '#868E96';
export const ARCH_EMPTY_WIDTH = 1.25;
export const ARCH_EMPTY_DASH = '4 3';
export const ARCH_NOW_MARKER = 7;

export type ArchBox = { x: number; y: number; width: number; height: number };

export type ArchGeometry = {
  width: number;
  diameter: number;
  rout: number;
  rin: number;
  thickness: number;
  cx: number;
  cy: number;
  topPad: number;
  halfDeg: number;
  nameFont: number;
  nameFontTwo: number;
  icon: number;
  sunSize: number;
};

export type ArchHourLabel = {
  hour: number;
  text: string;
  tick: { x1: number; y1: number; x2: number; y2: number };
  box: ArchBox | null;
};

export type ArchSlice = {
  key: string;
  kind: 'item' | 'empty' | 'sleep';
  startMin: number;
  endMin: number;
  item?: DialItem;
  path: string;
  fill: string;
  dashed: boolean;
  active: boolean;
};

export type ArchMark = {
  id: string;
  name: string;
  placement: 'inside' | 'leader';
  lines: string[];
  fontSize: number;
  iconSize: number;
  showCheck: boolean;
  showDot: boolean;
  box: ArchBox;
  textBox: ArchBox;
  dotBox?: ArchBox;
  leader?: { x1: number; y1: number; x2: number; y2: number };
  color: string;
};

export type ArchHint = {
  direction: 'left' | 'right';
  text: string;
  targetMin: number;
  box: ArchBox;
};

export type ArchLayout = {
  geo: ArchGeometry;
  centerMin: number;
  windowStart: number;
  windowEnd: number;
  slices: ArchSlice[];
  hours: ArchHourLabel[];
  evenHoursOnly: boolean;
  marks: ArchMark[];
  hints: ArchHint[];
  height: number;
  sun: { x: number; y: number; size: number } | null;
  time: { text: string; x: number; y: number };
  dragging: boolean;
};

const V1_16 = { rout: 144, thickness: 64 };
const V1_PROMAX = { rout: 164, thickness: 72 };

export function archGlyphWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    if (ch === ' ') width += fontSize * 0.34;
    else if (ch === '시' || ch.charCodeAt(0) > 127) width += fontSize * 0.92;
    else width += fontSize * 0.62;
  }
  return Math.ceil(width);
}

export function archGlyphHeight(fontSize: number): number {
  return Math.ceil(fontSize);
}

export function archGeometry(screenWidth: number): ArchGeometry {
  const width = Number.isFinite(screenWidth) && screenWidth > 0 ? screenWidth : 375;
  const se = width <= 375;
  const diameter = se ? ARCH_SE_DIAMETER : width - ARCH_SIDE_INSET;
  const rout = se ? ARCH_SE_ROUT : diameter / 2;
  const ratio = width >= 430 ? V1_PROMAX.thickness / V1_PROMAX.rout : V1_16.thickness / V1_16.rout;
  const thickness = se ? ARCH_SE_THICKNESS : ratio * rout;
  const rin = rout - thickness;
  const nameFont = se ? 14 : width >= 430 ? 16 : 15;
  const nameFontTwo = se ? 13 : width >= 430 ? 15 : 14;
  const icon = width >= 430 ? 24 : 20;
  const sunSize = width >= 393 ? ARCH_SUN_SIZE : 26;
  const topPad = ARCH_TOP_PAD;
  return {
    width,
    diameter,
    rout,
    rin,
    thickness,
    cx: width / 2,
    cy: topPad + rout,
    topPad,
    halfDeg: ARCH_HALF_DEG,
    nameFont,
    nameFontTwo,
    icon,
    sunSize,
  };
}

export function archMinuteDelta(fromMin: number, toMin: number): number {
  let delta = clampMinute(toMin) - clampMinute(fromMin);
  if (delta > MINUTES_PER_DAY / 2) delta -= MINUTES_PER_DAY;
  if (delta < -MINUTES_PER_DAY / 2) delta += MINUTES_PER_DAY;
  return delta;
}

export function archWindow(centerMin: number): { start: number; end: number; half: number } {
  const half = ARCH_WINDOW_HOURS * 30;
  return { start: centerMin - half, end: centerMin + half, half };
}

export function archAngle(minute: number, centerMin: number): number {
  const { half } = archWindow(centerMin);
  return (archMinuteDelta(centerMin, minute) / half) * ARCH_HALF_DEG;
}

export function archSlicePath(
  geo: ArchGeometry,
  startMin: number,
  endMin: number,
  centerMin: number,
  inset = 0,
): string {
  const a0 = archAngle(startMin, centerMin);
  const a1 = archAngle(endMin, centerMin);
  return donutSlicePath(geo.cx, geo.cy, geo.rout - inset, geo.rin + inset, a0, a1);
}

function boxOf(x: number, y: number, width: number, height: number): ArchBox {
  return { x, y, width, height };
}

function boxRight(box: ArchBox): number {
  return box.x + box.width;
}

function boxBottom(box: ArchBox): number {
  return box.y + box.height;
}

export function archRectGap(a: ArchBox, b: ArchBox): number {
  const dx = Math.max(a.x - boxRight(b), b.x - boxRight(a), 0);
  const dy = Math.max(a.y - boxBottom(b), b.y - boxBottom(a), 0);
  if (dx === 0 && dy === 0) {
    const ox = Math.min(boxRight(a), boxRight(b)) - Math.max(a.x, b.x);
    const oy = Math.min(boxBottom(a), boxBottom(b)) - Math.max(a.y, b.y);
    return -Math.min(ox, oy);
  }
  return Math.hypot(dx, dy);
}

function circleFarthest(cx: number, cy: number, box: ArchBox): number {
  return Math.max(
    Math.hypot(box.x - cx, box.y - cy),
    Math.hypot(boxRight(box) - cx, box.y - cy),
    Math.hypot(box.x - cx, boxBottom(box) - cy),
    Math.hypot(boxRight(box) - cx, boxBottom(box) - cy),
  );
}

function circleNearest(cx: number, cy: number, box: ArchBox): number {
  const nx = Math.min(Math.max(cx, box.x), boxRight(box));
  const ny = Math.min(Math.max(cy, box.y), boxBottom(box));
  return Math.hypot(nx - cx, ny - cy);
}

function pointAngle(cx: number, cy: number, x: number, y: number): number {
  return (Math.atan2(x - cx, -(y - cy)) * 180) / Math.PI;
}

function pointInSector(
  x: number,
  y: number,
  geo: ArchGeometry,
  a0: number,
  a1: number,
): boolean {
  const r = Math.hypot(x - geo.cx, y - geo.cy);
  if (r < geo.rin - 0.01 || r > geo.rout + 0.01) return false;
  const ang = pointAngle(geo.cx, geo.cy, x, y);
  return ang >= a0 - 0.01 && ang <= a1 + 0.01;
}

function distToSliceBoundary(
  x: number,
  y: number,
  geo: ArchGeometry,
  a0: number,
  a1: number,
): number {
  const radialDist = (angle: number) => {
    const dir = polarPoint(0, 0, 1, angle);
    const proj = (x - geo.cx) * dir.x + (y - geo.cy) * dir.y;
    const clamped = Math.min(geo.rout, Math.max(geo.rin, proj));
    return Math.hypot(x - (geo.cx + dir.x * clamped), y - (geo.cy + dir.y * clamped));
  };
  const arcDist = (radius: number) => {
    const ang = pointAngle(geo.cx, geo.cy, x, y);
    if (ang >= a0 && ang <= a1) return Math.abs(Math.hypot(x - geo.cx, y - geo.cy) - radius);
    const e0 = polarPoint(geo.cx, geo.cy, radius, a0);
    const e1 = polarPoint(geo.cx, geo.cy, radius, a1);
    return Math.min(Math.hypot(x - e0.x, y - e0.y), Math.hypot(x - e1.x, y - e1.y));
  };
  return Math.min(radialDist(a0), radialDist(a1), arcDist(geo.rin), arcDist(geo.rout));
}

function boxPerimeterSamples(box: ArchBox): Array<[number, number]> {
  const samples: Array<[number, number]> = [];
  const step = 1;
  for (let x = box.x; x <= boxRight(box) + 0.01; x += step) {
    samples.push([Math.min(x, boxRight(box)), box.y], [Math.min(x, boxRight(box)), boxBottom(box)]);
  }
  for (let y = box.y; y <= boxBottom(box) + 0.01; y += step) {
    samples.push([box.x, Math.min(y, boxBottom(box))], [boxRight(box), Math.min(y, boxBottom(box))]);
  }
  return samples;
}

export function archBoxSliceClearance(
  box: ArchBox,
  geo: ArchGeometry,
  a0: number,
  a1: number,
): number {
  let min = Infinity;
  for (const [x, y] of boxPerimeterSamples(box)) {
    if (!pointInSector(x, y, geo, a0, a1)) return -1;
    min = Math.min(min, distToSliceBoundary(x, y, geo, a0, a1));
  }
  return min;
}

function boxInsideSector(box: ArchBox, geo: ArchGeometry, a0: number, a1: number, pad: number): boolean {
  return archBoxSliceClearance(box, geo, a0, a1) >= pad;
}

export function archSliceTextPad(_active?: boolean): number {
  return ARCH_TEXT_CLEARANCE;
}

function distToRadialEdge(
  x: number,
  y: number,
  geo: ArchGeometry,
  angle: number,
): number {
  const dir = polarPoint(0, 0, 1, angle);
  const proj = (x - geo.cx) * dir.x + (y - geo.cy) * dir.y;
  const clamped = Math.min(geo.rout, Math.max(geo.rin, proj));
  return Math.hypot(x - (geo.cx + dir.x * clamped), y - (geo.cy + dir.y * clamped));
}

function sharedActiveEdge(
  a0: number,
  a1: number,
  activeA0: number | null,
  activeA1: number | null,
): number | null {
  if (activeA0 == null || activeA1 == null) return null;
  if (Math.abs(a1 - activeA0) < 0.05) return activeA0;
  if (Math.abs(a0 - activeA1) < 0.05) return activeA1;
  return null;
}

function boxOutsetBorderClearance(
  box: ArchBox,
  geo: ArchGeometry,
  sharedAngle: number,
): number {
  let min = Infinity;
  for (const [x, y] of boxPerimeterSamples(box)) {
    min = Math.min(min, distToRadialEdge(x, y, geo, sharedAngle) - ARCH_ACTIVE_WIDTH);
  }
  return min;
}

export function archMarkTextClearance(layout: ArchLayout, mark: ArchMark): number | null {
  if (mark.placement !== 'inside' || mark.lines.length === 0) return null;
  const slice = layout.slices.find(item => item.key === mark.id);
  if (!slice) return null;
  const a0 = archAngle(slice.startMin, layout.centerMin);
  const a1 = archAngle(slice.endMin, layout.centerMin);
  let clearance = archBoxSliceClearance(mark.textBox, layout.geo, a0, a1);
  const active = layout.slices.find(item => item.active);
  if (active && !slice.active) {
    const shared = sharedActiveEdge(
      a0,
      a1,
      archAngle(active.startMin, layout.centerMin),
      archAngle(active.endMin, layout.centerMin),
    );
    if (shared != null) {
      clearance = Math.min(clearance, boxOutsetBorderClearance(mark.textBox, layout.geo, shared));
    }
  }
  return clearance;
}

export function archNowMarkerPoints(geo: ArchGeometry): Array<{ x: number; y: number }> {
  return [
    { x: geo.cx - 5, y: geo.topPad - 7 },
    { x: geo.cx + 5, y: geo.topPad - 7 },
    { x: geo.cx, y: geo.topPad },
  ];
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segmentsIntersect(
  a1x: number,
  a1y: number,
  a2x: number,
  a2y: number,
  b1x: number,
  b1y: number,
  b2x: number,
  b2y: number,
): boolean {
  const o1 = orient(a1x, a1y, a2x, a2y, b1x, b1y);
  const o2 = orient(a1x, a1y, a2x, a2y, b2x, b2y);
  const o3 = orient(b1x, b1y, b2x, b2y, a1x, a1y);
  const o4 = orient(b1x, b1y, b2x, b2y, a2x, a2y);
  return o1 * o2 <= 0 && o3 * o4 <= 0;
}

function pointInTriangle(
  x: number,
  y: number,
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): boolean {
  const o1 = orient(a.x, a.y, b.x, b.y, x, y);
  const o2 = orient(b.x, b.y, c.x, c.y, x, y);
  const o3 = orient(c.x, c.y, a.x, a.y, x, y);
  return (o1 >= 0 && o2 >= 0 && o3 >= 0) || (o1 <= 0 && o2 <= 0 && o3 <= 0);
}

export function archLeaderLineCrossesNowMarker(
  geo: ArchGeometry,
  line: { x1: number; y1: number; x2: number; y2: number },
): boolean {
  const [a, b, c] = archNowMarkerPoints(geo);
  const pad = 2;
  const grown = [
    { x: a.x - pad, y: a.y - pad },
    { x: b.x + pad, y: b.y - pad },
    { x: c.x, y: c.y + pad },
  ];
  if (pointInTriangle(line.x1, line.y1, grown[0], grown[1], grown[2])) return true;
  if (pointInTriangle(line.x2, line.y2, grown[0], grown[1], grown[2])) return true;
  return segmentsIntersect(line.x1, line.y1, line.x2, line.y2, grown[0].x, grown[0].y, grown[1].x, grown[1].y)
    || segmentsIntersect(line.x1, line.y1, line.x2, line.y2, grown[1].x, grown[1].y, grown[2].x, grown[2].y)
    || segmentsIntersect(line.x1, line.y1, line.x2, line.y2, grown[2].x, grown[2].y, grown[0].x, grown[0].y);
}

export function archLeaderLineCrossesOuterRim(
  geo: ArchGeometry,
  line: { x1: number; y1: number; x2: number; y2: number },
): boolean {
  const steps = 32;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const x = line.x1 + (line.x2 - line.x1) * t;
    const y = line.y1 + (line.y2 - line.y1) * t;
    if (Math.hypot(x - line.x1, y - line.y1) < 3) continue;
    if (Math.hypot(x - geo.cx, y - geo.cy) < geo.rout - 0.75) return true;
  }
  return false;
}

export function archLeaderLineBlocked(
  geo: ArchGeometry,
  line: { x1: number; y1: number; x2: number; y2: number },
  checkMarker: boolean,
): boolean {
  if (archLeaderLineCrossesOuterRim(geo, line)) return true;
  return checkMarker && archLeaderLineCrossesNowMarker(geo, line);
}

function boxOnScreen(box: ArchBox, width: number, height: number, margin = 0): boolean {
  return box.x >= margin && boxRight(box) <= width - margin && box.y >= 0 && boxBottom(box) <= height;
}

export function archNameLines(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return [];
  const wrapped = wrapClockWedgeLabel(trimmed);
  if (wrapped.length > 1) return wrapped;
  if (trimmed.length >= 6) {
    const mid = Math.ceil(trimmed.length / 2);
    return [trimmed.slice(0, mid), trimmed.slice(mid)];
  }
  return [trimmed];
}

function contentSize(icon: number, lines: string[], fontSize: number, mode: 'vertical' | 'horizontal') {
  const lineW = Math.max(0, ...lines.map(line => archGlyphWidth(line, fontSize)));
  const lineH = archGlyphHeight(fontSize);
  const textH = lines.length * lineH + Math.max(0, lines.length - 1) * 2;
  if (mode === 'vertical') {
    return {
      width: Math.max(icon, lineW),
      height: (icon > 0 ? icon + 2 : 0) + textH,
    };
  }
  return {
    width: (icon > 0 ? icon + 4 : 0) + lineW,
    height: Math.max(icon, textH),
  };
}

function localTextBox(
  icon: number,
  lines: string[],
  fontSize: number,
  mode: 'vertical' | 'horizontal',
  contentW: number,
  contentH: number,
): ArchBox {
  const textW = Math.max(0, ...lines.map(line => archGlyphWidth(line, fontSize)));
  const lineH = archGlyphHeight(fontSize);
  const textH = lines.length * lineH + Math.max(0, lines.length - 1) * 2;
  if (mode === 'vertical') {
    return boxOf((contentW - textW) / 2, contentH - textH, textW, textH);
  }
  const iconSpan = icon > 0 ? icon + 4 : 0;
  return boxOf(iconSpan, (contentH - textH) / 2, textW, textH);
}

function findInside(
  geo: ArchGeometry,
  a0: number,
  a1: number,
  width: number,
  height: number,
  textLocal: ArchBox,
  textPad: number,
  contentPad: number,
  sharedAngle: number | null = null,
): { x: number; y: number } | null {
  const mid = polarPoint(geo.cx, geo.cy, (geo.rout + geo.rin) / 2, (a0 + a1) / 2);
  let best: { x: number; y: number; dist: number } | null = null;
  const samples = [a0, (a0 + a1) / 2, a1].flatMap(angle => [
    polarPoint(geo.cx, geo.cy, geo.rout, angle),
    polarPoint(geo.cx, geo.cy, geo.rin, angle),
  ]);
  const minX = Math.max(ARCH_SCREEN_MARGIN, Math.min(...samples.map(p => p.x)) - 8);
  const maxX = Math.min(geo.width - ARCH_SCREEN_MARGIN, Math.max(...samples.map(p => p.x)) + 8);
  const minY = Math.max(2, Math.min(...samples.map(p => p.y)) - 8);
  const maxY = Math.min(geo.cy + 4, Math.max(...samples.map(p => p.y)) + 8);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const box = boxOf(x - width / 2, y - height / 2, width, height);
      const textBox = boxOf(box.x + textLocal.x, box.y + textLocal.y, textLocal.width, textLocal.height);
      if (!boxInsideSector(textBox, geo, a0, a1, textPad)) continue;
      if (!boxInsideSector(box, geo, a0, a1, contentPad)) continue;
      if (sharedAngle != null && boxOutsetBorderClearance(textBox, geo, sharedAngle) < ARCH_TEXT_CLEARANCE) continue;
      const dist = Math.hypot(x - mid.x, y - mid.y);
      if (!best || dist < best.dist) best = { x, y, dist };
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

function findInsideBest(
  geo: ArchGeometry,
  a0: number,
  a1: number,
  width: number,
  height: number,
): { x: number; y: number } | null {
  let best: { x: number; y: number; clearance: number } | null = null;
  const samples = [a0, (a0 + a1) / 2, a1].flatMap(angle => [
    polarPoint(geo.cx, geo.cy, geo.rout, angle),
    polarPoint(geo.cx, geo.cy, geo.rin, angle),
  ]);
  const minX = Math.max(ARCH_SCREEN_MARGIN, Math.min(...samples.map(p => p.x)) - 8);
  const maxX = Math.min(geo.width - ARCH_SCREEN_MARGIN, Math.max(...samples.map(p => p.x)) + 8);
  const minY = Math.max(2, Math.min(...samples.map(p => p.y)) - 8);
  const maxY = Math.min(geo.cy + 4, Math.max(...samples.map(p => p.y)) + 8);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const box = boxOf(x - width / 2, y - height / 2, width, height);
      const clearance = archBoxSliceClearance(box, geo, a0, a1);
      if (clearance < 0) continue;
      if (!best || clearance > best.clearance) best = { x, y, clearance };
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

function unwrapMinute(minute: number, centerMin: number): number {
  return centerMin + archMinuteDelta(centerMin, minute);
}

function visibleRange(startMin: number, endMin: number, centerMin: number, winStart: number, winEnd: number) {
  let start = unwrapMinute(startMin, centerMin);
  let end = unwrapMinute(endMin, centerMin);
  if (end < start) end += MINUTES_PER_DAY;
  const clippedStart = Math.max(start, winStart);
  const clippedEnd = Math.min(end, winEnd);
  if (clippedEnd - clippedStart < 1) return null;
  return { start: clippedStart, end: clippedEnd };
}

function itemCategory(item: DialItem): string {
  return item.category === 'snack' ? 'meal' : (item.category ?? 'rest');
}

function itemFill(item: DialItem): string {
  return categoryColor(itemCategory(item)).tile;
}

function hourLabelBox(
  geo: ArchGeometry,
  angle: number,
  text: string,
  occupied: ArchBox[],
): ArchBox | null {
  const lw = archGlyphWidth(text, ARCH_HOUR_FONT);
  const lh = archGlyphHeight(ARCH_HOUR_FONT);
  const tickInner = polarPoint(geo.cx, geo.cy, geo.rin - ARCH_TICK_LENGTH, angle);
  let best: { box: ArchBox; score: number } | null = null;
  for (let ox = -lw / 2 - 18; ox <= lw / 2 + 18; ox += 1) {
    for (let oy = -lh / 2 - 18; oy <= lh / 2 + 18; oy += 1) {
      const box = boxOf(tickInner.x + ox - lw / 2, tickInner.y + oy - lh / 2, lw, lh);
      if (geo.rin - circleFarthest(geo.cx, geo.cy, box) < ARCH_HOUR_GAP) continue;
      if (box.x < ARCH_SCREEN_MARGIN || boxRight(box) > geo.width - ARCH_SCREEN_MARGIN) continue;
      if (box.y < 2) continue;
      if (occupied.some(other => archRectGap(box, other) < 4)) continue;
      const lc = { x: box.x + lw / 2, y: box.y + lh / 2 };
      const la = pointAngle(geo.cx, geo.cy, lc.x, lc.y);
      if (Math.abs(la) > geo.halfDeg + 8) continue;
      const score = Math.hypot(lc.x - tickInner.x, lc.y - tickInner.y);
      if (!best || score < best.score) best = { box, score };
    }
  }
  return best?.box ?? null;
}

function minLabelGap(labels: ArchHourLabel[]): number | null {
  const boxes = labels.map(label => label.box).filter((box): box is ArchBox => box != null);
  if (boxes.length < 2) return null;
  let min = Infinity;
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      min = Math.min(min, archRectGap(boxes[i], boxes[j]));
    }
  }
  return min;
}

function layoutHours(
  geo: ArchGeometry,
  centerMin: number,
  evenOnly: boolean,
  occupied: ArchBox[],
): ArchHourLabel[] {
  const { start, end } = archWindow(centerMin);
  const hours: ArchHourLabel[] = [];
  const first = Math.ceil(start / 60);
  const last = Math.floor(end / 60);
  for (let hour = first; hour <= last; hour += 1) {
    const minute = hour * 60;
    const angle = archAngle(minute, centerMin);
    if (Math.abs(angle) > geo.halfDeg + 0.01) continue;
    const outer = polarPoint(geo.cx, geo.cy, geo.rin, angle);
    const inner = polarPoint(geo.cx, geo.cy, geo.rin - ARCH_TICK_LENGTH, angle);
    const text = formatHourTick(((hour % 24) + 24) % 24);
    const show = !evenOnly || (((hour % 24) + 24) % 24) % 2 === 0;
    const box = show ? hourLabelBox(geo, angle, text, occupied) : null;
    hours.push({
      hour: ((hour % 24) + 24) % 24,
      text,
      tick: { x1: outer.x, y1: outer.y, x2: inner.x, y2: inner.y },
      box,
    });
    if (box) occupied.push(box);
  }
  return hours;
}

function leaderLineToBox(
  start: { x: number; y: number },
  box: ArchBox,
): { x1: number; y1: number; x2: number; y2: number } {
  return {
    x1: start.x,
    y1: start.y,
    x2: Math.min(Math.max(start.x, box.x), boxRight(box)),
    y2: Math.min(Math.max(start.y, box.y), boxBottom(box)),
  };
}

function leaderBox(
  geo: ArchGeometry,
  angle: number,
  width: number,
  height: number,
  occupied: ArchBox[],
  floorY: number,
  checkMarker: boolean,
): { box: ArchBox; line: { x1: number; y1: number; x2: number; y2: number } } | null {
  const start = polarPoint(geo.cx, geo.cy, geo.rout, angle);
  let best: { box: ArchBox; dist: number } | null = null;
  for (let y = 8 + height / 2; y <= geo.cy + 8; y += 4) {
    for (let x = ARCH_SCREEN_MARGIN + width / 2; x <= geo.width - ARCH_SCREEN_MARGIN - width / 2; x += 4) {
      const box = boxOf(x - width / 2, y - height / 2, width, height);
      if (circleNearest(geo.cx, geo.cy, box) < geo.rout + 8) continue;
      if (occupied.some(other => archRectGap(box, other) < 4)) continue;
      const line = leaderLineToBox(start, box);
      if (archLeaderLineBlocked(geo, line, checkMarker)) continue;
      const dist = Math.hypot(x - start.x, y - start.y);
      if (!best || dist < best.dist) best = { box, dist };
    }
  }
  if (!best) {
    const direction = angle >= 0 ? 1 : -1;
    let y = floorY + 8 + height / 2;
    const x = Math.min(
      Math.max(geo.cx + direction * Math.max(0, geo.rout - width / 2 - 4), ARCH_SCREEN_MARGIN + width / 2),
      geo.width - ARCH_SCREEN_MARGIN - width / 2,
    );
    while (occupied.some(other => archRectGap(boxOf(x - width / 2, y - height / 2, width, height), other) < 4)) {
      y += height + 6;
    }
    const box = boxOf(x - width / 2, y - height / 2, width, height);
    const line = leaderLineToBox(start, box);
    if (!archLeaderLineBlocked(geo, line, checkMarker)) best = { box, dist: 0 };
  }
  if (!best) return null;
  return { box: best.box, line: leaderLineToBox(start, best.box) };
}

export function layoutTodayArch(input: {
  width: number;
  items: readonly DialItem[];
  centerMin: number;
  nowMin: number;
  viewingToday: boolean;
  dragging?: boolean;
}): ArchLayout {
  const geo = archGeometry(input.width);
  const centerMin = clampMinute(input.centerMin);
  const nowMin = clampMinute(input.nowMin);
  const { start: windowStart, end: windowEnd } = archWindow(centerMin);
  const dragging = Boolean(input.dragging) || (input.viewingToday && Math.abs(archMinuteDelta(centerMin, nowMin)) >= 1 && input.centerMin !== input.nowMin);
  const slots = clockRenderSlots(input.items);
  const slices: ArchSlice[] = [];

  for (const slot of slots) {
    const vis = visibleRange(slot.startMin, slot.endMin, centerMin, windowStart, windowEnd);
    if (!vis) continue;
    if (slot.kind === 'empty' && slot.sleep) {
      slices.push({
        key: `sleep-${vis.start}`,
        kind: 'sleep',
        startMin: vis.start,
        endMin: vis.end,
        path: archSlicePath(geo, vis.start, vis.end, centerMin),
        fill: SLEEP_SLICE_FILL,
        dashed: false,
        active: false,
      });
      continue;
    }
    if (slot.kind === 'empty') {
      slices.push({
        key: `empty-${vis.start}`,
        kind: 'empty',
        startMin: vis.start,
        endMin: vis.end,
        path: archSlicePath(geo, vis.start, vis.end, centerMin, ARCH_EMPTY_WIDTH / 2),
        fill: '#FFFFFF',
        dashed: true,
        active: false,
      });
      continue;
    }
    const active = input.viewingToday && nowMin >= slot.item.startMin && nowMin < slot.item.endMin && slot.item.status !== 'completed';
    slices.push({
      key: slot.item.id,
      kind: 'item',
      startMin: vis.start,
      endMin: vis.end,
      item: slot.item,
      path: archSlicePath(geo, vis.start, vis.end, centerMin),
      fill: itemFill(slot.item),
      dashed: false,
      active,
    });
  }

  const sunSize = geo.sunSize;
  const sunTop = geo.cy - geo.rin + ARCH_HOUR_GAP + 16 + 7;
  const sun = dragging || !input.viewingToday
    ? null
    : { x: geo.cx - sunSize / 2, y: sunTop, size: sunSize };
  const timeText = formatClock(dragging || !input.viewingToday ? centerMin : nowMin);
  const timeH = archGlyphHeight(ARCH_TIME_FONT);
  const timeW = archGlyphWidth(timeText, ARCH_TIME_FONT);
  const restTimeY = sunTop + sunSize + 6 + timeH / 2;
  const timeY = dragging || !input.viewingToday
    ? (sunTop + restTimeY + timeH / 2) / 2
    : restTimeY;
  const time = { text: timeText, x: geo.cx, y: timeY };

  const occupied: ArchBox[] = [
    boxOf(time.x - timeW / 2, time.y - timeH / 2, timeW, timeH),
  ];
  if (sun) occupied.push(boxOf(sun.x, sun.y, sun.size, sun.size));

  const geometryHours = layoutHours(geo, centerMin, false, []);
  const gap = minLabelGap(geometryHours);
  const evenHoursOnly = gap != null && gap < ARCH_HOUR_MIN_GAP;
  let hours = layoutHours(geo, centerMin, evenHoursOnly, [...occupied]);
  for (const hour of hours) {
    if (hour.box) occupied.push(hour.box);
  }

  const marks: ArchMark[] = [];
  let floorY = geo.cy;
  for (const hour of hours) {
    if (hour.box) floorY = Math.max(floorY, boxBottom(hour.box));
  }
  floorY = Math.max(floorY, time.y + timeH / 2);
  const activeSlice = slices.find(slice => slice.active);
  const activeA0 = activeSlice ? archAngle(activeSlice.startMin, centerMin) : null;
  const activeA1 = activeSlice ? archAngle(activeSlice.endMin, centerMin) : null;
  const checkMarker = input.viewingToday && !dragging;

  for (const slice of slices) {
    if (slice.kind === 'empty') continue;
    const a0 = archAngle(slice.startMin, centerMin);
    const a1 = archAngle(slice.endMin, centerMin);
    const duration = slice.kind === 'sleep' ? slice.endMin - slice.startMin : (slice.item!.endMin - slice.item!.startMin);
    const visible = slice.endMin - slice.startMin;
    const short = duration <= ARCH_SHORT_MINUTES || visible <= ARCH_SHORT_MINUTES;
    const name = slice.kind === 'sleep' ? '수면' : slice.item!.name;
    const done = slice.kind === 'item' && slice.item!.status === 'completed';
    const color = slice.kind === 'sleep' ? '#536471' : categoryColor(itemCategory(slice.item!)).ink;
    const lines = short ? [name] : archNameLines(name);
    const two = lines.length > 1;
    const textPad = ARCH_TEXT_CLEARANCE;
    const contentPad = 0;
    const sharedAngle = slice.active ? null : sharedActiveEdge(a0, a1, activeA0, activeA1);

    const tryPlace = (icon: number, font: number, mode: 'vertical' | 'horizontal', useLines: string[]) => {
      const size = contentSize(icon, useLines, font, mode);
      const textLocal = localTextBox(icon, useLines, font, mode, size.width, size.height);
      const found = findInside(geo, a0, a1, size.width, size.height, textLocal, textPad, contentPad, sharedAngle);
      if (!found) return null;
      const box = boxOf(found.x - size.width / 2, found.y - size.height / 2, size.width, size.height);
      return {
        box,
        textBox: boxOf(box.x + textLocal.x, box.y + textLocal.y, textLocal.width, textLocal.height),
        font,
        icon,
        lines: useLines,
      };
    };

    let placed: { box: ArchBox; textBox: ArchBox; font: number; icon: number; lines: string[] } | null = null;
    if (short) {
      placed = tryPlace(ARCH_SHORT_ICON, ARCH_SHORT_FONT, 'vertical', [name])
        ?? tryPlace(0, ARCH_SHORT_FONT, 'vertical', [name]);
    } else {
      const fonts = [two ? geo.nameFontTwo : geo.nameFont, 13].filter((value, index, all) => all.indexOf(value) === index && value >= 13);
      for (const font of fonts) {
        placed = tryPlace(geo.icon, font, 'vertical', lines)
          ?? tryPlace(geo.icon, font, 'horizontal', lines);
        if (placed) break;
        placed = tryPlace(16, font, 'vertical', lines)
          ?? tryPlace(16, font, 'horizontal', lines);
        if (placed) break;
        placed = tryPlace(0, font, 'vertical', lines);
        if (placed) break;
      }
    }

    if (!placed && slice.active) {
      const size = contentSize(0, [name], short ? ARCH_SHORT_FONT : 13, 'vertical');
      const found = findInsideBest(geo, a0, a1, size.width, size.height);
      if (found) {
        const box = boxOf(found.x - size.width / 2, found.y - size.height / 2, size.width, size.height);
        placed = { box, textBox: box, font: short ? ARCH_SHORT_FONT : 13, icon: 0, lines: [name] };
      }
    }

    if (placed) {
      marks.push({
        id: slice.key,
        name,
        placement: 'inside',
        lines: placed.lines,
        fontSize: placed.font,
        iconSize: placed.icon,
        showCheck: done && !short,
        showDot: false,
        box: placed.box,
        textBox: placed.textBox,
        color,
      });
      occupied.push(placed.box);
      floorY = Math.max(floorY, boxBottom(placed.box));
      continue;
    }

    const size = contentSize(ARCH_SHORT_ICON, [name], ARCH_SHORT_FONT, 'horizontal');
    const leader = leaderBox(geo, (a0 + a1) / 2, size.width, size.height, occupied, floorY, checkMarker);
    const leaderOk = Boolean(leader);
    const dotLocal = boxOf(0, 0, ARCH_SHORT_DOT, ARCH_SHORT_DOT);
    const iconLocal = boxOf(0, 0, ARCH_SHORT_ICON, ARCH_SHORT_ICON);
    const iconAt = findInside(geo, a0, a1, ARCH_SHORT_ICON, ARCH_SHORT_ICON, iconLocal, 2, 2);
    const dotAt = findInside(geo, a0, a1, ARCH_SHORT_DOT, ARCH_SHORT_DOT, dotLocal, 2, 2);
    const markerAt = iconAt ?? dotAt;
    const markerSize = iconAt ? ARCH_SHORT_ICON : ARCH_SHORT_DOT;
    const markerBox = markerAt
      ? boxOf(markerAt.x - markerSize / 2, markerAt.y - markerSize / 2, markerSize, markerSize)
      : undefined;
    const insideDot = dotAt
      ? boxOf(dotAt.x - ARCH_SHORT_DOT / 2, dotAt.y - ARCH_SHORT_DOT / 2, ARCH_SHORT_DOT, ARCH_SHORT_DOT)
      : undefined;

    if (!leaderOk) {
      const fallback = markerBox ?? boxOf(geo.cx - markerSize / 2, geo.cy - geo.rin - markerSize, markerSize, markerSize);
      marks.push({
        id: slice.key,
        name,
        placement: 'inside',
        lines: [],
        fontSize: ARCH_SHORT_FONT,
        iconSize: iconAt ? ARCH_SHORT_ICON : 0,
        showCheck: false,
        showDot: !iconAt,
        box: fallback,
        textBox: fallback,
        dotBox: !iconAt ? fallback : undefined,
        color,
      });
      continue;
    }

    const leaderBoxValue = leader!.box;
    marks.push({
      id: slice.key,
      name,
      placement: 'leader',
      lines: [name],
      fontSize: ARCH_SHORT_FONT,
      iconSize: 0,
      showCheck: false,
      showDot: Boolean(insideDot),
      box: leaderBoxValue,
      textBox: leaderBoxValue,
      dotBox: insideDot,
      leader: leader!.line,
      color,
    });
    occupied.push(leaderBoxValue);
    floorY = Math.max(floorY, boxBottom(leaderBoxValue));
  }

  const past = input.items.filter(item => unwrapMinute(item.endMin, centerMin) <= windowStart);
  const future = input.items.filter(item => unwrapMinute(item.startMin, centerMin) >= windowEnd);
  const hints: ArchHint[] = [];
  const hintY = floorY + 6;
  if (past.length > 0) {
    const text = `이전 ${past.length}개`;
    const tw = archGlyphWidth(text, ARCH_HINT_FONT) + 40;
    hints.push({
      direction: 'left',
      text,
      targetMin: past[past.length - 1].startMin,
      box: boxOf(ARCH_SCREEN_MARGIN, hintY, Math.max(64, tw), ARCH_HINT_HEIGHT),
    });
  }
  if (future.length > 0) {
    const text = `이후 ${future.length}개, ${future[0].name}`;
    const tw = archGlyphWidth(text, ARCH_HINT_FONT) + 40;
    const width = Math.max(64, tw);
    hints.push({
      direction: 'right',
      text,
      targetMin: future[0].startMin,
      box: boxOf(geo.width - ARCH_SCREEN_MARGIN - width, hintY, width, ARCH_HINT_HEIGHT),
    });
  }
  if (hints.length > 0) floorY = hintY + ARCH_HINT_HEIGHT;

  return {
    geo,
    centerMin,
    windowStart,
    windowEnd,
    slices,
    hours,
    evenHoursOnly,
    marks,
    hints,
    height: Math.ceil(floorY + 8),
    sun,
    time,
    dragging: Boolean(dragging),
  };
}

export function archLayoutInsideScreen(layout: ArchLayout): boolean {
  const { geo } = layout;
  for (const slice of layout.slices) {
    const a0 = archAngle(slice.startMin, layout.centerMin);
    const a1 = archAngle(slice.endMin, layout.centerMin);
    for (const angle of [a0, (a0 + a1) / 2, a1]) {
      const outer = polarPoint(geo.cx, geo.cy, geo.rout, angle);
      if (outer.x < -0.5 || outer.x > geo.width + 0.5) return false;
    }
  }
  for (const hour of layout.hours) {
    if (hour.box && !boxOnScreen(hour.box, geo.width, layout.height + 40, 0)) return false;
    if (hour.tick.x1 < -0.5 || hour.tick.x1 > geo.width + 0.5) return false;
  }
  for (const mark of layout.marks) {
    if (!boxOnScreen(mark.box, geo.width, layout.height + 80, 0)) return false;
    if (mark.dotBox && !boxOnScreen(mark.dotBox, geo.width, layout.height + 80, 0)) return false;
  }
  for (const hint of layout.hints) {
    if (!boxOnScreen(hint.box, geo.width, layout.height + 80, 0)) return false;
  }
  return true;
}

export function archHourLabelMinGap(layout: ArchLayout): number | null {
  return minLabelGap(layout.hours);
}

export function snapArchMinute(minute: number, items: readonly DialItem[]): number {
  const raw = clampMinute(minute);
  let nearestStart: number | null = null;
  let nearestDist = 11;
  for (const item of items) {
    const dist = Math.abs(archMinuteDelta(raw, item.startMin));
    if (dist <= 10 && dist < nearestDist) {
      nearestDist = dist;
      nearestStart = item.startMin;
    }
  }
  if (nearestStart != null) return nearestStart;
  return clampMinute(Math.round(raw / 15) * 15);
}

export function archNowChipVisible(centerMin: number, nowMin: number): boolean {
  return Math.abs(archMinuteDelta(centerMin, nowMin)) >= 15;
}

export const TOMORROW_CARD_HEIGHT = 84;
export const TOMORROW_CARD_SURFACE = '#F7F9F9';
export const TOMORROW_CARD_EMPHASIS = '#0F1419';
export const TOMORROW_CARD_EMPHASIS_WIDTH = 1.5;
export const TODAY_DONE_SURFACE = '#F7F9F9';

export function tomorrowCardEmphasized(input: {
  now: Date;
  items: readonly { status: string; endMin?: number; endTime?: string }[];
}): boolean {
  if (input.now.getHours() >= 18) return true;
  if (input.items.length > 0 && input.items.every(item => item.status === 'completed')) return true;
  const ends = input.items
    .map(item => item.endMin)
    .filter((value): value is number => typeof value === 'number');
  if (ends.length === 0) return false;
  const lastEnd = Math.max(...ends);
  const nowMin = input.now.getHours() * 60 + input.now.getMinutes();
  return nowMin >= lastEnd;
}

export function hideNextLineForTomorrowCard(input: {
  emphasized: boolean;
  view: 'zoom' | 'overview';
  width: number;
  height: number;
}): boolean {
  return input.emphasized && input.view === 'overview';
}

export function hideOverviewStageForTomorrowCard(input: {
  emphasized: boolean;
  allDone: boolean;
  width: number;
  height: number;
}): boolean {
  if (input.allDone) return true;
  return input.emphasized && Math.max(input.width, input.height) < 700;
}

export function phoneTodayTabBarOffset(width: number, height: number): number {
  const small = Math.max(width, height) < 700;
  const bar = small ? 60 : 68;
  const safeBottom = small ? 0 : 34;
  const floor = safeBottom === 0 ? 8 : Math.max(safeBottom, 10);
  return bar + floor;
}

export function tomorrowCardFirstScreen(input: {
  width: number;
  height: number;
  tabBarOffset: number;
  view: 'zoom' | 'overview';
  emphasized: boolean;
  hideNextLine: boolean;
  allDone?: boolean;
  archHeight?: number;
}): { cardTop: number; cardBottom: number; tabTop: number; fullyVisible: boolean } {
  const small = Math.max(input.width, input.height) < 700;
  const safeTop = small ? 20 : 59;
  const header = 78;
  const tabTop = input.height - input.tabBarOffset;
  let y = safeTop + header;
  if (input.view === 'zoom') {
    y += input.archHeight ?? layoutTodayArch({
      width: input.width,
      items: [],
      centerMin: 11 * 60 + 10,
      nowMin: 11 * 60 + 10,
      viewingToday: true,
    }).height;
    y += 12;
    y += 148;
  } else {
    const clock = overviewClockSize('phone', input.width, input.height);
    const view = phoneClockViewSize(clock, input.width);
    y += (input.emphasized && small ? 4 : 8) + view;
    const hideStage = hideOverviewStageForTomorrowCard({
      emphasized: input.emphasized,
      allDone: Boolean(input.allDone),
      width: input.width,
      height: input.height,
    });
    if (!hideStage) {
      y += 12;
      y += input.hideNextLine ? 72 : 100;
    }
    y += hideStage ? 8 : 12;
  }
  if (input.view === 'zoom') y += 12;
  const cardTop = y;
  const cardBottom = cardTop + TOMORROW_CARD_HEIGHT;
  return {
    cardTop,
    cardBottom,
    tabTop,
    fullyVisible: cardBottom <= tabTop,
  };
}
