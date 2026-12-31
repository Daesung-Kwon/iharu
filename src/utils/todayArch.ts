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


type SectorCtx = {
  cx: number;
  cy: number;
  rin: number;
  rout: number;
  a0: number;
  a1: number;
  d0x: number;
  d0y: number;
  d1x: number;
  d1y: number;
  e0inX: number;
  e0inY: number;
  e1inX: number;
  e1inY: number;
  e0outX: number;
  e0outY: number;
  e1outX: number;
  e1outY: number;
};

function makeSectorCtx(geo: ArchGeometry, a0: number, a1: number): SectorCtx {
  const d0 = polarPoint(0, 0, 1, a0);
  const d1 = polarPoint(0, 0, 1, a1);
  const e0in = polarPoint(geo.cx, geo.cy, geo.rin, a0);
  const e1in = polarPoint(geo.cx, geo.cy, geo.rin, a1);
  const e0out = polarPoint(geo.cx, geo.cy, geo.rout, a0);
  const e1out = polarPoint(geo.cx, geo.cy, geo.rout, a1);
  return {
    cx: geo.cx,
    cy: geo.cy,
    rin: geo.rin,
    rout: geo.rout,
    a0,
    a1,
    d0x: d0.x,
    d0y: d0.y,
    d1x: d1.x,
    d1y: d1.y,
    e0inX: e0in.x,
    e0inY: e0in.y,
    e1inX: e1in.x,
    e1inY: e1in.y,
    e0outX: e0out.x,
    e0outY: e0out.y,
    e1outX: e1out.x,
    e1outY: e1out.y,
  };
}

function pointClearanceAtLeast(x: number, y: number, ctx: SectorCtx, pad: number): boolean {
  const dx = x - ctx.cx;
  const dy = y - ctx.cy;
  const r = Math.hypot(dx, dy);
  if (r < ctx.rin - 0.01 || r > ctx.rout + 0.01) return false;
  const ang = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (ang < ctx.a0 - 0.01 || ang > ctx.a1 + 0.01) return false;
  if (ang >= ctx.a0 && ang <= ctx.a1) {
    if (Math.abs(r - ctx.rin) < pad || Math.abs(r - ctx.rout) < pad) return false;
  } else {
    if (Math.min(Math.hypot(x - ctx.e0inX, y - ctx.e0inY), Math.hypot(x - ctx.e1inX, y - ctx.e1inY)) < pad) return false;
    if (Math.min(Math.hypot(x - ctx.e0outX, y - ctx.e0outY), Math.hypot(x - ctx.e1outX, y - ctx.e1outY)) < pad) return false;
  }
  const proj0 = dx * ctx.d0x + dy * ctx.d0y;
  const c0 = Math.min(ctx.rout, Math.max(ctx.rin, proj0));
  if (Math.hypot(x - (ctx.cx + ctx.d0x * c0), y - (ctx.cy + ctx.d0y * c0)) < pad) return false;
  const proj1 = dx * ctx.d1x + dy * ctx.d1y;
  const c1 = Math.min(ctx.rout, Math.max(ctx.rin, proj1));
  if (Math.hypot(x - (ctx.cx + ctx.d1x * c1), y - (ctx.cy + ctx.d1y * c1)) < pad) return false;
  return true;
}

function pointClearanceFast(x: number, y: number, ctx: SectorCtx): number {
  const dx = x - ctx.cx;
  const dy = y - ctx.cy;
  const r = Math.hypot(dx, dy);
  if (r < ctx.rin - 0.01 || r > ctx.rout + 0.01) return -1;
  const ang = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (ang < ctx.a0 - 0.01 || ang > ctx.a1 + 0.01) return -1;
  let dIn: number;
  let dOut: number;
  if (ang >= ctx.a0 && ang <= ctx.a1) {
    dIn = Math.abs(r - ctx.rin);
    dOut = Math.abs(r - ctx.rout);
  } else {
    dIn = Math.min(Math.hypot(x - ctx.e0inX, y - ctx.e0inY), Math.hypot(x - ctx.e1inX, y - ctx.e1inY));
    dOut = Math.min(Math.hypot(x - ctx.e0outX, y - ctx.e0outY), Math.hypot(x - ctx.e1outX, y - ctx.e1outY));
  }
  const proj0 = dx * ctx.d0x + dy * ctx.d0y;
  const c0 = Math.min(ctx.rout, Math.max(ctx.rin, proj0));
  const d0 = Math.hypot(x - (ctx.cx + ctx.d0x * c0), y - (ctx.cy + ctx.d0y * c0));
  const proj1 = dx * ctx.d1x + dy * ctx.d1y;
  const c1 = Math.min(ctx.rout, Math.max(ctx.rin, proj1));
  const d1 = Math.hypot(x - (ctx.cx + ctx.d1x * c1), y - (ctx.cy + ctx.d1y * c1));
  return Math.min(d0, d1, dIn, dOut);
}

function boxInsideSectorFast(bx: number, by: number, bw: number, bh: number, ctx: SectorCtx, pad: number): boolean {
  const x1 = bx + bw;
  const y1 = by + bh;
  // Check 4 corners first (rejects >98% of invalid boxes immediately)
  if (!pointClearanceAtLeast(bx, by, ctx, pad)) return false;
  if (!pointClearanceAtLeast(x1, by, ctx, pad)) return false;
  if (!pointClearanceAtLeast(bx, y1, ctx, pad)) return false;
  if (!pointClearanceAtLeast(x1, y1, ctx, pad)) return false;
  // Check edge midpoints next
  const mx = bx + bw * 0.5;
  const my = by + bh * 0.5;
  if (!pointClearanceAtLeast(mx, by, ctx, pad)) return false;
  if (!pointClearanceAtLeast(mx, y1, ctx, pad)) return false;
  if (!pointClearanceAtLeast(bx, my, ctx, pad)) return false;
  if (!pointClearanceAtLeast(x1, my, ctx, pad)) return false;
  // Exact 1px perimeter scan matching boxPerimeterSamples
  for (let x = bx + 4; x < x1; x += 4) {
    if (!pointClearanceAtLeast(x, by, ctx, pad)) return false;
    if (!pointClearanceAtLeast(x, y1, ctx, pad)) return false;
  }
  for (let y = by + 4; y < y1; y += 4) {
    if (!pointClearanceAtLeast(bx, y, ctx, pad)) return false;
    if (!pointClearanceAtLeast(x1, y, ctx, pad)) return false;
  }
  return true;
}

function boxClearancePruned(bx: number, by: number, bw: number, bh: number, ctx: SectorCtx, minBeat: number): number {
  const x1 = bx + bw;
  const y1 = by + bh;
  let min = pointClearanceFast(bx, by, ctx);
  if (min < 0 || min <= minBeat) return -1;
  min = Math.min(min, pointClearanceFast(x1, by, ctx));
  if (min < 0 || min <= minBeat) return -1;
  min = Math.min(min, pointClearanceFast(bx, y1, ctx));
  if (min < 0 || min <= minBeat) return -1;
  min = Math.min(min, pointClearanceFast(x1, y1, ctx));
  if (min < 0 || min <= minBeat) return -1;
  for (let x = bx; x <= x1 + 0.01; x += 1) {
    const sx = Math.min(x, x1);
    const dTop = pointClearanceFast(sx, by, ctx);
    if (dTop < 0 || dTop <= minBeat) return -1;
    if (dTop < min) min = dTop;
    const dBot = pointClearanceFast(sx, y1, ctx);
    if (dBot < 0 || dBot <= minBeat) return -1;
    if (dBot < min) min = dBot;
  }
  for (let y = by; y <= y1 + 0.01; y += 1) {
    const sy = Math.min(y, y1);
    const dL = pointClearanceFast(bx, sy, ctx);
    if (dL < 0 || dL <= minBeat) return -1;
    if (dL < min) min = dL;
    const dR = pointClearanceFast(x1, sy, ctx);
    if (dR < 0 || dR <= minBeat) return -1;
    if (dR < min) min = dR;
  }
  return min;
}

function boxOutsetClearanceAtLeast(
  bx: number,
  by: number,
  bw: number,
  bh: number,
  geo: ArchGeometry,
  sdx: number,
  sdy: number,
  minClearance: number,
): boolean {
  const x1 = bx + bw;
  const y1 = by + bh;
  const need = minClearance + ARCH_ACTIVE_WIDTH;
  const okPt = (x: number, y: number) => {
    const proj = (x - geo.cx) * sdx + (y - geo.cy) * sdy;
    const clamped = Math.min(geo.rout, Math.max(geo.rin, proj));
    return Math.hypot(x - (geo.cx + sdx * clamped), y - (geo.cy + sdy * clamped)) >= need;
  };
  if (!okPt(bx, by) || !okPt(x1, by) || !okPt(bx, y1) || !okPt(x1, y1)) return false;
  for (let x = bx; x <= x1 + 0.01; x += 1) {
    const sx = Math.min(x, x1);
    if (!okPt(sx, by) || !okPt(sx, y1)) return false;
  }
  for (let y = by; y <= y1 + 0.01; y += 1) {
    const sy = Math.min(y, y1);
    if (!okPt(bx, sy) || !okPt(x1, sy)) return false;
  }
  return true;
}

const layoutCache = new WeakMap<readonly DialItem[], Map<string, ArchLayout>>();
const MAX_CACHE_PER_ITEMS = 128;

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
  // Fast analytic rejection: if the box cannot fit radially inside the annulus even at the widest radius, bail in O(1)
  const annulusSpan = geo.rout - geo.rin;
  if (Math.min(textLocal.width, textLocal.height) + textPad * 2 > annulusSpan + 1) return null;

  const ctx = makeSectorCtx(geo, a0, a1);
  const sharedDir = sharedAngle != null ? polarPoint(0, 0, 1, sharedAngle) : null;
  const halfW = width / 2;
  const halfH = height / 2;
  const midA = (a0 + a1) / 2;
  const midR = (geo.rout + geo.rin) / 2;
  const mid = polarPoint(geo.cx, geo.cy, midR, midA);

  const check = (x: number, y: number): boolean => {
    const bx = x - halfW;
    const by = y - halfH;
    if (bx < ARCH_SCREEN_MARGIN || bx + width > geo.width - ARCH_SCREEN_MARGIN) return false;
    if (by < 2 || by + height > geo.cy + 4) return false;
    const tx = bx + textLocal.x;
    const ty = by + textLocal.y;
    if (!boxInsideSectorFast(tx, ty, textLocal.width, textLocal.height, ctx, textPad)) return false;
    if (!boxInsideSectorFast(bx, by, width, height, ctx, contentPad)) return false;
    if (sharedDir && !boxOutsetClearanceAtLeast(tx, ty, textLocal.width, textLocal.height, geo, sharedDir.x, sharedDir.y, ARCH_TEXT_CLEARANCE)) return false;
    return true;
  };

  // 1. Analytic center placement (1 step)
  if (check(mid.x, mid.y)) return { x: mid.x, y: mid.y };

  // 2. Small analytic polar fan around the slice center (radial & angular offsets, closest first)
  const spanA = a1 - a0;
  const rOffsets = [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 12, -12, 14, -14, 16, -16, 18, -18, 20];
  const aFracs = [0, 0.06, -0.06, 0.14, -0.14, 0.24, -0.24, 0.34, -0.34];
  let best: { x: number; y: number; dist: number } | null = null;
  for (const af of aFracs) {
    const ang = midA + spanA * af;
    for (const ro of rOffsets) {
      if (af === 0 && ro === 0) continue;
      const r = midR + ro;
      if (r <= geo.rin + 2 || r >= geo.rout - 2) continue;
      const pt = polarPoint(geo.cx, geo.cy, r, ang);
      const dist = Math.hypot(pt.x - mid.x, pt.y - mid.y);
      if (best && dist >= best.dist) continue;
      if (check(pt.x, pt.y)) best = { x: pt.x, y: pt.y, dist };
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
  const ctx = makeSectorCtx(geo, a0, a1);
  const halfW = width / 2;
  const halfH = height / 2;
  const midA = (a0 + a1) / 2;
  const spanA = a1 - a0;
  const midR = (geo.rout + geo.rin) / 2;
  let best: { x: number; y: number; clearance: number } | null = null;
  for (const af of [0, 0.15, -0.15, 0.3, -0.3]) {
    const ang = midA + spanA * af;
    for (const ro of [0, 5, -5, 10, -10, 15, -15]) {
      const r = midR + ro;
      if (r <= geo.rin || r >= geo.rout) continue;
      const pt = polarPoint(geo.cx, geo.cy, r, ang);
      const clearance = boxClearancePruned(pt.x - halfW, pt.y - halfH, width, height, ctx, best ? best.clearance : -1);
      if (clearance < 0) continue;
      if (!best || clearance > best.clearance) best = { x: pt.x, y: pt.y, clearance };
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
  const startOx = -lw / 2 - 18;
  const endOx = lw / 2 + 18;
  const startOy = -lh / 2 - 18;
  const endOy = lh / 2 + 18;
  const maxIx = Math.floor(endOx - startOx);
  const maxIy = Math.floor(endOy - startOy);
  const cIx = Math.max(0, Math.min(maxIx, Math.round(-startOx)));
  const cIy = Math.max(0, Math.min(maxIy, Math.round(-startOy)));
  const maxRing = Math.max(cIx, maxIx - cIx, cIy, maxIy - cIy);
  let bestBox: ArchBox | null = null, bestScore = Infinity, bestIx = 0, bestIy = 0;

  const testOffset = (ix: number, iy: number) => {
    const ox = startOx + ix;
    const oy = startOy + iy;
    const bx = tickInner.x + ox - lw / 2;
    const by = tickInner.y + oy - lh / 2;
    const lcx = bx + lw / 2;
    const lcy = by + lh / 2;
    const score = Math.hypot(lcx - tickInner.x, lcy - tickInner.y);
    if (bestBox) {
      if (score > bestScore) return;
      if (score === bestScore && (ix > bestIx || (ix === bestIx && iy > bestIy))) return;
    }
    if (bx < ARCH_SCREEN_MARGIN || bx + lw > geo.width - ARCH_SCREEN_MARGIN || by < 2) return;
    const box = boxOf(bx, by, lw, lh);
    if (geo.rin - circleFarthest(geo.cx, geo.cy, box) < ARCH_HOUR_GAP) return;
    if (occupied.some(other => archRectGap(box, other) < 4)) return;
    const la = pointAngle(geo.cx, geo.cy, lcx, lcy);
    if (Math.abs(la) > geo.halfDeg + 8) return;
    bestBox = box; bestScore = score; bestIx = ix; bestIy = iy;
  };

  for (let ring = 0; ring <= maxRing; ring += 1) {
    if (bestBox && ring - 1 > bestScore + 1) break;
    if (ring === 0) {
      testOffset(cIx, cIy);
      continue;
    }
    const topY = cIy - ring;
    const botY = cIy + ring;
    const leftX = cIx - ring;
    const rightX = cIx + ring;
    const xStart = Math.max(0, leftX);
    const xEnd = Math.min(maxIx, rightX);
    if (topY >= 0 && topY <= maxIy) {
      for (let ix = xStart; ix <= xEnd; ix += 1) testOffset(ix, topY);
    }
    if (botY >= 0 && botY <= maxIy) {
      for (let ix = xStart; ix <= xEnd; ix += 1) testOffset(ix, botY);
    }
    const yStart = Math.max(0, topY + 1);
    const yEnd = Math.min(maxIy, botY - 1);
    if (leftX >= 0 && leftX <= maxIx) {
      for (let iy = yStart; iy <= yEnd; iy += 1) testOffset(leftX, iy);
    }
    if (rightX >= 0 && rightX <= maxIx) {
      for (let iy = yStart; iy <= yEnd; iy += 1) testOffset(rightX, iy);
    }
  }
  return bestBox;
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
  const diagHalf = Math.hypot(width / 2, height / 2);
  let best: { box: ArchBox; dist: number } | null = null;

  const tryPos = (cx: number, cy: number) => {
    const bx = cx - width / 2;
    const by = cy - height / 2;
    if (bx < ARCH_SCREEN_MARGIN || bx + width > geo.width - ARCH_SCREEN_MARGIN) return;
    if (by < 8 || cy > geo.cy + 8) return;
    const dist = Math.hypot(cx - start.x, cy - start.y);
    if (best && dist >= best.dist) return;
    const box = boxOf(bx, by, width, height);
    if (circleNearest(geo.cx, geo.cy, box) < geo.rout + 8) return;
    if (occupied.some(other => archRectGap(box, other) < 4)) return;
    const line = leaderLineToBox(start, box);
    if (archLeaderLineBlocked(geo, line, checkMarker)) return;
    best = { box, dist };
  };

  // Analytic radial outward fan from the slice's outer rim point
  for (const rOff of [10, 16, 24, 34, 46]) {
    const r = geo.rout + rOff + diagHalf * 0.55;
    for (const da of [0, 6, -6, 12, -12, 20, -20, 30, -30, 42, -42]) {
      const pt = polarPoint(geo.cx, geo.cy, r, angle + da);
      tryPos(pt.x, pt.y);
    }
  }
  if (!best) {
    // Fallback sparse 12px sweep if polar fan was blocked by screen edge / now marker
    for (let y = 8 + height / 2; y <= geo.cy + 8; y += 12) {
      for (let x = ARCH_SCREEN_MARGIN + width / 2; x <= geo.width - ARCH_SCREEN_MARGIN - width / 2; x += 12) {
        tryPos(x, y);
      }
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
  const found = best as { box: ArchBox; dist: number };
  return { box: found.box, line: leaderLineToBox(start, found.box) };
}

export function layoutTodayArch(input: {
  width: number;
  items: readonly DialItem[];
  centerMin: number;
  nowMin: number;
  viewingToday: boolean;
  dragging?: boolean;
}): ArchLayout {
  let itemMap = layoutCache.get(input.items);
  const cacheKey = `${input.width}|${input.centerMin}|${input.nowMin}|${input.viewingToday ? 1 : 0}|${input.dragging ? 1 : 0}`;
  if (itemMap) {
    const cached = itemMap.get(cacheKey);
    if (cached) return cached;
  }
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

  const result: ArchLayout = {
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
  if (!itemMap) {
    itemMap = new Map<string, ArchLayout>();
    layoutCache.set(input.items, itemMap);
  }
  if (itemMap.size >= MAX_CACHE_PER_ITEMS) {
    const oldest = itemMap.keys().next().value;
    if (oldest !== undefined) itemMap.delete(oldest);
  }
  itemMap.set(cacheKey, result);
  return result;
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
