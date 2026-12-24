/**
 * Pure 24-hour dial geometry.
 * 00:00 sits at 12 o'clock and time runs clockwise.
 * Angles are radians from 12 o'clock, clockwise, in [0, 2π).
 */

import { toMinutes } from '../../utils/timelineLayout';

export const DAY_MINUTES = 24 * 60;
export const TAU = Math.PI * 2;
export const MIN_GAP_MINUTES = 10;

export type DialItemInput = {
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes?: number;
  orderIndex?: number;
  name?: string;
  category?: string;
  emojiKey?: string;
};

export type DialSpan = {
  startMin: number;
  endMin: number;
};

export type DialSlice = {
  id: string;
  sourceId: string;
  kind: 'activity' | 'gap';
  startMin: number;
  endMin: number;
  durationMin: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  midMinute: number;
  wrapsMidnight: boolean;
  /** Later slices paint on top. Gaps stay under activities. */
  layer: number;
  /** 0 = outer ring, 1 = inner ring when two schedules overlap. */
  track: 0 | 1;
  name?: string;
  category?: string;
  emojiKey?: string;
  /** Arc pieces after midnight wrap. One piece unless the slice crosses 00:00. */
  pieces: DialSpan[];
};

export type DialModel = {
  activities: DialSlice[];
  gaps: DialSlice[];
  /** Activities first in paint order (low layer → high), then gaps are separate. */
  slices: DialSlice[];
};

export function wrapMinute(minute: number): number {
  if (!Number.isFinite(minute)) return 0;
  const wrapped = minute % DAY_MINUTES;
  return wrapped < 0 ? wrapped + DAY_MINUTES : wrapped;
}

export function minuteToAngle(minute: number): number {
  return (wrapMinute(minute) / DAY_MINUTES) * TAU;
}

export function angleToMinute(angle: number): number {
  const wrapped = ((angle % TAU) + TAU) % TAU;
  return (wrapped / TAU) * DAY_MINUTES;
}

/** Point on the dial. 0 rad is 12 o'clock, clockwise. */
export function polarPoint(
  cx: number,
  cy: number,
  radius: number,
  angle: number,
): { x: number; y: number } {
  return {
    x: cx + radius * Math.sin(angle),
    y: cy - radius * Math.cos(angle),
  };
}

export function parseClockMinutes(hhmm: string): number | null {
  if (hhmm === '24:00') return DAY_MINUTES;
  if (!/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const minutes = toMinutes(hhmm);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return minutes;
}

/**
 * Start/end in minutes. End may be 24:00 or past midnight (end < start).
 * Returns null when the span cannot be read.
 */
export function readItemSpan(item: DialItemInput): DialSpan | null {
  const start = parseClockMinutes(item.startTime);
  if (start == null || start >= DAY_MINUTES) return null;
  let end = parseClockMinutes(item.endTime);
  if (end == null || end === start) {
    const duration = item.durationMinutes ?? 0;
    if (!(duration > 0)) return null;
    end = start + duration;
  } else if (end < start) {
    end += DAY_MINUTES;
  }
  if (end > start + DAY_MINUTES) end = start + DAY_MINUTES;
  if (!(end > start)) return null;
  return { startMin: start, endMin: end };
}

export function spanPieces(span: DialSpan): DialSpan[] {
  if (span.endMin <= DAY_MINUTES) return [{ startMin: span.startMin, endMin: span.endMin }];
  const pieces: DialSpan[] = [{ startMin: span.startMin, endMin: DAY_MINUTES }];
  const tail = span.endMin - DAY_MINUTES;
  if (tail > 0) pieces.push({ startMin: 0, endMin: tail });
  return pieces;
}

export function spanDuration(span: DialSpan): number {
  return Math.max(0, span.endMin - span.startMin);
}

export function midMinuteOf(span: DialSpan): number {
  return wrapMinute(span.startMin + spanDuration(span) / 2);
}

function sliceFromSpan(
  id: string,
  sourceId: string,
  kind: 'activity' | 'gap',
  span: DialSpan,
  layer: number,
  extra?: { name?: string; category?: string; emojiKey?: string },
): DialSlice {
  const durationMin = spanDuration(span);
  const midMinute = midMinuteOf(span);
  return {
    id,
    sourceId,
    kind,
    startMin: span.startMin,
    endMin: span.endMin,
    durationMin,
    startAngle: minuteToAngle(span.startMin),
    endAngle: minuteToAngle(span.endMin),
    midAngle: minuteToAngle(midMinute),
    midMinute,
    wrapsMidnight: span.endMin > DAY_MINUTES,
    layer,
    track: 0,
    name: extra?.name,
    category: extra?.category,
    emojiKey: extra?.emojiKey,
    pieces: spanPieces(span),
  };
}

function spansOverlap(a: DialSpan, b: DialSpan): boolean {
  const aPieces = spanPieces(a);
  const bPieces = spanPieces(b);
  return aPieces.some(ap => bPieces.some(bp => ap.startMin < bp.endMin && ap.endMin > bp.startMin));
}

/**
 * Concentric 2-track layout. The earlier slice stays on the outer ring.
 * A later overlapping slice moves to the inner ring so the arcs never mash.
 */
export function assignOverlapTracks(slices: DialSlice[]): DialSlice[] {
  const ranked = [...slices].sort((a, b) => a.startMin - b.startMin || a.layer - b.layer);
  const placed: DialSlice[] = [];
  for (const slice of ranked) {
    const outerBusy = placed.some(prev => prev.track === 0 && spansOverlap(
      { startMin: prev.startMin, endMin: prev.endMin },
      { startMin: slice.startMin, endMin: slice.endMin },
    ));
    placed.push({ ...slice, track: outerBusy ? 1 : 0 });
  }
  return slices.map(slice => placed.find(row => row.id === slice.id) ?? slice);
}

export function trackRadii(
  size: number,
  track: 0 | 1,
  twoTrack: boolean,
): { outerR: number; innerR: number } {
  const { outerR, innerR } = dialRadii(size);
  if (!twoTrack) return { outerR, innerR };
  const mid = (outerR + innerR) / 2;
  if (track === 0) return { outerR, innerR: mid + 1 };
  return { outerR: mid - 1, innerR };
}

function compareItems(a: DialItemInput, b: DialItemInput): number {
  const as = parseClockMinutes(a.startTime) ?? 0;
  const bs = parseClockMinutes(b.startTime) ?? 0;
  if (as !== bs) return as - bs;
  const ao = a.orderIndex ?? 0;
  const bo = b.orderIndex ?? 0;
  if (ao !== bo) return ao - bo;
  return a.id.localeCompare(b.id);
}

/** Merge occupied ranges on a circular day so gaps stay correct under overlap. */
export function mergeOccupied(spans: DialSpan[]): DialSpan[] {
  const pieces = spans.flatMap(spanPieces).filter(p => p.endMin > p.startMin);
  if (pieces.length === 0) return [];
  const sorted = [...pieces].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const merged: DialSpan[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const last = merged[merged.length - 1];
    const next = sorted[i];
    if (next.startMin <= last.endMin) {
      last.endMin = Math.max(last.endMin, next.endMin);
    } else {
      merged.push({ ...next });
    }
  }
  if (merged.length > 1) {
    const first = merged[0];
    const last = merged[merged.length - 1];
    if (first.startMin === 0 && last.endMin === DAY_MINUTES) {
      merged[0] = { startMin: last.startMin, endMin: first.endMin + DAY_MINUTES };
      merged.pop();
    }
  }
  return merged;
}

export function gapsFromOccupied(occupied: DialSpan[], minGap = MIN_GAP_MINUTES): DialSpan[] {
  const busy = new Array<boolean>(DAY_MINUTES).fill(false);
  for (const span of occupied) {
    for (const piece of spanPieces(span.endMin > DAY_MINUTES || span.startMin >= DAY_MINUTES ? span : span)) {
      const start = Math.max(0, Math.floor(piece.startMin));
      const end = Math.min(DAY_MINUTES, Math.ceil(piece.endMin));
      for (let m = start; m < end; m += 1) busy[m] = true;
    }
    if (span.endMin > DAY_MINUTES) {
      const tail = Math.min(DAY_MINUTES, Math.ceil(span.endMin - DAY_MINUTES));
      for (let m = 0; m < tail; m += 1) busy[m] = true;
      const head = Math.max(0, Math.floor(span.startMin));
      for (let m = head; m < DAY_MINUTES; m += 1) busy[m] = true;
    }
  }

  if (busy.every(Boolean)) return [];
  if (busy.every(flag => !flag)) return [{ startMin: 0, endMin: DAY_MINUTES }];

  const gaps: DialSpan[] = [];
  let cursor = 0;
  while (cursor < DAY_MINUTES) {
    if (busy[cursor]) {
      cursor += 1;
      continue;
    }
    const start = cursor;
    while (cursor < DAY_MINUTES && !busy[cursor]) cursor += 1;
    gaps.push({ startMin: start, endMin: cursor });
  }

  if (gaps.length >= 2 && gaps[0].startMin === 0 && gaps[gaps.length - 1].endMin === DAY_MINUTES) {
    const head = gaps.shift()!;
    const tail = gaps.pop()!;
    gaps.push({ startMin: tail.startMin, endMin: head.endMin + DAY_MINUTES });
  }

  return gaps.filter(gap => spanDuration(gap) >= minGap);
}

export function buildDialModel(items: DialItemInput[], minGap = MIN_GAP_MINUTES): DialModel {
  const ranked = [...items].sort(compareItems);
  const raw: DialSlice[] = [];
  ranked.forEach((item, index) => {
    const span = readItemSpan(item);
    if (!span) return;
    raw.push(sliceFromSpan(
      `activity:${item.id}`,
      item.id,
      'activity',
      span,
      index + 1,
      { name: item.name, category: item.category, emojiKey: item.emojiKey },
    ));
  });
  const activities = assignOverlapTracks(raw);

  const occupied = mergeOccupied(activities.map(slice => ({ startMin: slice.startMin, endMin: slice.endMin })));
  const gaps = gapsFromOccupied(occupied, minGap).map((span, index) => sliceFromSpan(
    `gap:${span.startMin}-${span.endMin}`,
    `gap:${span.startMin}-${span.endMin}`,
    'gap',
    span,
    0,
  ));

  return {
    activities,
    gaps,
    slices: [...gaps, ...activities],
  };
}

export function sliceContainsMinute(slice: DialSlice, minute: number): boolean {
  return minuteInSpan({ startMin: slice.startMin, endMin: slice.endMin }, minute);
}

/** Inclusive start, exclusive end, with 24:00 treated as the end of the day. */
export function minuteInSpan(span: DialSpan, minute: number): boolean {
  const m = wrapMinute(minute);
  if (span.endMin <= DAY_MINUTES) {
    if (span.endMin === DAY_MINUTES) return m >= span.startMin && m < DAY_MINUTES;
    return m >= span.startMin && m < span.endMin;
  }
  return m >= span.startMin || m < span.endMin - DAY_MINUTES;
}

export function findSliceAtMinute(model: DialModel, minute: number, track?: 0 | 1): DialSlice | null {
  const hits = model.activities.filter(slice => minuteInSpan({ startMin: slice.startMin, endMin: slice.endMin }, minute));
  if (hits.length > 0) {
    if (track != null) {
      const onTrack = hits.filter(slice => slice.track === track);
      if (onTrack.length > 0) {
        return onTrack.reduce((top, slice) => (slice.layer >= top.layer ? slice : top));
      }
    }
    return hits.reduce((top, slice) => (slice.layer >= top.layer ? slice : top));
  }
  return model.gaps.find(gap => minuteInSpan({ startMin: gap.startMin, endMin: gap.endMin }, minute)) ?? null;
}

export function modelHasOverlap(model: DialModel): boolean {
  return model.activities.some(slice => slice.track === 1);
}

export function adjacentSlices(model: DialModel, slice: DialSlice): { prev: DialSlice | null; next: DialSlice | null } {
  const ordered = [...model.activities, ...model.gaps].sort((a, b) => a.startMin - b.startMin || a.layer - b.layer);
  if (ordered.length === 0) return { prev: null, next: null };
  const index = ordered.findIndex(row => row.id === slice.id);
  if (index < 0) return { prev: null, next: null };
  const prev = ordered[(index - 1 + ordered.length) % ordered.length];
  const next = ordered[(index + 1) % ordered.length];
  return {
    prev: prev.id === slice.id ? null : prev,
    next: next.id === slice.id ? null : next,
  };
}

/**
 * Donut slice path. Angles are radians from 12 o'clock, clockwise.
 * A full-day ring uses two semicircle arcs so SVG can close it.
 */
export function donutSlicePath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number,
): string {
  let sweep = endAngle - startAngle;
  if (sweep <= 0) sweep += TAU;
  if (sweep >= TAU - 1e-6) {
    const topOuter = polarPoint(cx, cy, outerR, 0);
    const botOuter = polarPoint(cx, cy, outerR, Math.PI);
    const topInner = polarPoint(cx, cy, innerR, 0);
    const botInner = polarPoint(cx, cy, innerR, Math.PI);
    return [
      `M ${topOuter.x} ${topOuter.y}`,
      `A ${outerR} ${outerR} 0 1 1 ${botOuter.x} ${botOuter.y}`,
      `A ${outerR} ${outerR} 0 1 1 ${topOuter.x} ${topOuter.y}`,
      `M ${topInner.x} ${topInner.y}`,
      `A ${innerR} ${innerR} 0 1 0 ${botInner.x} ${botInner.y}`,
      `A ${innerR} ${innerR} 0 1 0 ${topInner.x} ${topInner.y}`,
      'Z',
    ].join(' ');
  }
  const large = sweep > Math.PI ? 1 : 0;
  const o1 = polarPoint(cx, cy, outerR, startAngle);
  const o2 = polarPoint(cx, cy, outerR, startAngle + sweep);
  const i2 = polarPoint(cx, cy, innerR, startAngle + sweep);
  const i1 = polarPoint(cx, cy, innerR, startAngle);
  return [
    `M ${o1.x} ${o1.y}`,
    `A ${outerR} ${outerR} 0 ${large} 1 ${o2.x} ${o2.y}`,
    `L ${i2.x} ${i2.y}`,
    `A ${innerR} ${innerR} 0 ${large} 0 ${i1.x} ${i1.y}`,
    'Z',
  ].join(' ');
}

export function dialRadii(size: number): { outerR: number; innerR: number; labelR: number; cx: number; cy: number } {
  const cx = size / 2;
  const cy = size / 2;
  const labelPad = Math.max(46, Math.round(size * 0.16));
  const outerR = Math.max(24, size / 2 - labelPad);
  const innerR = Math.max(16, outerR * 0.6);
  const labelR = outerR + Math.max(26, labelPad * 0.58);
  return { outerR, innerR, labelR, cx, cy };
}

export const FOCAL_POP_OUT = 16;
export const FOCAL_HALF_MINUTES = 150;
export const NIGHT_START_MIN = 21 * 60;
export const NIGHT_END_MIN = 6 * 60;
export const NIGHT_ARC_GAP = 8;

export function minuteDelta(fromMin: number, toMin: number): number {
  const delta = wrapMinute(toMin) - wrapMinute(fromMin);
  return delta >= 0 ? delta : delta + DAY_MINUTES;
}

export function minuteInFocalWindow(minute: number, focusMinute: number, half = FOCAL_HALF_MINUTES): boolean {
  const ahead = minuteDelta(focusMinute, minute);
  const behind = minuteDelta(minute, focusMinute);
  return ahead <= half || behind <= half;
}

export function spanOverlapsFocalWindow(
  startMin: number,
  endMin: number,
  focusMinute: number,
  half = FOCAL_HALF_MINUTES,
): boolean {
  const duration = Math.max(0, endMin - startMin);
  if (duration <= 0) return minuteInFocalWindow(startMin, focusMinute, half);
  const steps = Math.max(1, Math.ceil(duration / 15));
  for (let i = 0; i <= steps; i += 1) {
    const minute = startMin + (duration * i) / steps;
    if (minuteInFocalWindow(minute, focusMinute, half)) return true;
  }
  return false;
}

export function focalOuterRadius(outerR: number, inWindow: boolean, focusMode: boolean, pop = FOCAL_POP_OUT): number {
  return focusMode && inWindow ? outerR + pop : outerR;
}

export function nightArcRadius(outerR: number, focusMode: boolean, pop = FOCAL_POP_OUT): number {
  return outerR + (focusMode ? pop : 0) + NIGHT_ARC_GAP;
}

/** Open arc stroke. Angles run clockwise from 12 o'clock. */
export function arcStrokePath(
  cx: number,
  cy: number,
  radius: number,
  startMin: number,
  endMin: number,
): string {
  const startAngle = minuteToAngle(startMin);
  let sweep = minuteToAngle(endMin) - startAngle;
  if (sweep <= 0) sweep += TAU;
  const large = sweep > Math.PI ? 1 : 0;
  const p0 = polarPoint(cx, cy, radius, startAngle);
  const p1 = polarPoint(cx, cy, radius, startAngle + sweep);
  return `M ${p0.x} ${p0.y} A ${radius} ${radius} 0 ${large} 1 ${p1.x} ${p1.y}`;
}

export function nightArcPath(cx: number, cy: number, radius: number): string {
  return arcStrokePath(cx, cy, radius, NIGHT_START_MIN, NIGHT_END_MIN);
}

export function splitSpanAtMinute(
  startMin: number,
  endMin: number,
  nowMin: number,
): { elapsed: DialSpan | null; remaining: DialSpan | null } {
  const now = wrapMinute(nowMin);
  const start = wrapMinute(startMin);
  const duration = endMin > DAY_MINUTES ? endMin - startMin : minuteDelta(startMin, endMin === DAY_MINUTES ? 0 : endMin) || (endMin - startMin);
  const spanEnd = start + duration;
  const nowAbs = now >= start ? now : now + DAY_MINUTES;
  if (nowAbs <= start) return { elapsed: null, remaining: { startMin: start, endMin: spanEnd } };
  if (nowAbs >= spanEnd) return { elapsed: { startMin: start, endMin: spanEnd }, remaining: null };
  return {
    elapsed: { startMin: start, endMin: nowAbs },
    remaining: { startMin: nowAbs, endMin: spanEnd },
  };
}

export function freeTimeProgress(
  nowMin: number,
  nextStartMin: number | null,
): { startMin: number; endMin: number } | null {
  if (nextStartMin == null) return null;
  const start = wrapMinute(nowMin);
  const end = wrapMinute(nextStartMin);
  if (start === end) return null;
  return { startMin: start, endMin: end };
}
