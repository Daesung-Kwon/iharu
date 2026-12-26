/**
 * Pure geometry and focus rules for the Today vertical dial, 24-hour clock,
 * and tablet split / desk-focus layouts. No React Native imports.
 */

import type { ClockSide } from './clockPosition';
import { toMinutes } from './timelineLayout';

export type { ClockSide };

export const MINUTES_PER_DAY = 24 * 60;
export const DIAL_VISIBLE_HOURS = 5;
export const DIAL_VISIBLE_HALF_HOURS = 3.5;
export const DIAL_VISIBLE_HALF_MIN = DIAL_VISIBLE_HALF_HOURS * 60;
export const FOCUS_LINE_RATIO = 0.455;
export const FOCUS_POP_OUT_PX = 6;
export const DAY_LIST_START_MIN = 7 * 60;
export const DAY_LIST_END_MIN = 22 * 60;
export const DAY_CLOCK_LABEL_PAD = 28;
export const SUN_SIZE_PX = 32;
export const PHONE_OVERVIEW_CLOCK = 320;
export const TABLET_PORTRAIT_CLOCK = 440;
export const HOUR_TICK_NUDGE_PX = 6;
export const HOUR_TICK_CLEARANCE_PX = 22;
export const HOUR_TICK_WIDTH_PX = 36;
export const SLEEP_START_MIN = 22 * 60;
export const SLEEP_END_MIN = 7 * 60;
export const SLEEP_SLICE_FILL = '#E8ECF2';
export const SLEEP_LABEL = '🌙 수면';
export const SHORT_ACTIVITY_MAX_MIN = 30;
export const SNAP_NOW_THRESHOLD_MIN = 1;
export const PHONE_FOCUS_RATIO = 0.62;
export const PHONE_DIAL_RATIO = 0.38;
export const TABLET_CLOCK_RATIO = 0.58;
export const TABLET_LIST_RATIO = 0.42;
export const TABLET_LIST_MIN_WIDTH = 480;
export const DIAL_EDGE_MARGIN = 24;
export const DIAL_LABEL_BAND = 28;
export const DIAL_DIVIDER_MARGIN = 32;
export const TABLET_FOCUS_TOP = 56;
export const TABLET_FOCUS_BOTTOM = 64;
export const TABLET_FOCUS_DIAL_CAP = 620;
export const TABLET_FOCUS_SPLIT_GAP = 16;
export const TABLET_PORTRAIT_DIAL_SHRINK = 17;
export const TABLET_SPLIT_CHROME = 120;
export const HERO_CLOCK_BASE = 440;
export const HOUR_LABEL_OUTSET = 16;
export const HERO_SUN_SIZE = 30;
export const HERO_SUN_HALO_PAD = 4;
export const HERO_SUN_RIM_GAP = 7;
export const HERO_HOUR_LABEL_HALF = 14;
export const HERO_RING_STROKE = 2;
export const COMPACT_MAX_WIDTH = 600;
export const EXPANDED_MIN_WIDTH = 840;
export const CLOCK_SIDE_DEFAULT: ClockSide = 'right';
export const SUN_CLEARANCE_PX = 6;
export const EMPTY_SLICE_FILL = '#F4F6F7';
export const REST_SLICE_FILL = '#E8EEF2';

export type TodayLayoutMode = 'phone' | 'tabletStack' | 'tabletSplit';
export type FocusKind = 'now' | 'future' | 'past' | 'empty';
export type SnapDirection = 'up' | 'down';
export type DialLabelMode = 'icon' | 'full';

export type DialItem = {
  id: string;
  name: string;
  startMin: number;
  endMin: number;
  status: string;
  category?: string;
  startTime?: string;
  endTime?: string;
};

export type DaySlot =
  | { kind: 'item'; startMin: number; endMin: number; item: DialItem }
  | { kind: 'empty'; startMin: number; endMin: number; sleep?: boolean };

export type SnapBackState = {
  visible: boolean;
  direction: SnapDirection | null;
  label: string;
};

export type VerticalDialGeometry = {
  cx: number;
  cy: number;
  radius: number;
  innerRadius: number;
  focalX: number;
  focalY: number;
  labelSide: 'left' | 'right';
  focusAlign: 'left';
  pillSide: ClockSide;
  rotationDeg: number;
};

export function clampMinute(minute: number): number {
  if (!Number.isFinite(minute)) return 0;
  const wrapped = minute % MINUTES_PER_DAY;
  return wrapped < 0 ? wrapped + MINUTES_PER_DAY : wrapped;
}

export function nowMinutes(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function formatClock(minute: number): string {
  const m = Math.round(clampMinute(minute));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatHourTick(hour: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24;
  return `${h}시`;
}

export function formatRangeLabel(startMin: number, endMin: number): string {
  return `${formatClock(startMin)} ~ ${formatClock(endMin)}`;
}

/** Clockwise degrees from 12:00 at the top. Noon is 0°, midnight is 180°. */
export function minuteToAngleDeg(minute: number): number {
  const m = clampMinute(minute);
  const angle = ((m - 12 * 60) / MINUTES_PER_DAY) * 360;
  if (angle === -180) return 180;
  if (angle < 0) return angle + 360;
  return angle;
}

export function angleDegToMinute(angle: number): number {
  const a = ((angle % 360) + 360) % 360;
  return Math.round((a / 360) * MINUTES_PER_DAY + 12 * 60) % MINUTES_PER_DAY;
}

export function minutesToDegrees(minutes: number): number {
  return minutes * (360 / MINUTES_PER_DAY);
}

export function dialRadiusForHeight(height: number, visibleHours = DIAL_VISIBLE_HOURS): number {
  const h = Number.isFinite(height) && height > 0 ? height : 1;
  const visibleDeg = visibleHours * 15;
  return h / (visibleDeg * Math.PI / 180);
}

export function layoutTodayMode(width: number, height: number): TodayLayoutMode {
  if (!Number.isFinite(width) || width < COMPACT_MAX_WIDTH) return 'phone';
  if (width >= EXPANDED_MIN_WIDTH && width > height) return 'tabletSplit';
  return 'tabletStack';
}

export function dialLabelMode(durationMin: number, focused: boolean): DialLabelMode {
  if (focused) return 'full';
  if (durationMin <= SHORT_ACTIVITY_MAX_MIN) return 'icon';
  return 'full';
}

export function sunClearancePx(): number {
  return SUN_CLEARANCE_PX;
}

export function remainingCopy(endMin: number, nowMin: number): string {
  const left = Math.max(0, Math.round(endMin - nowMin));
  const hours = Math.floor(left / 60);
  const mins = left % 60;
  if (hours > 0 && mins > 0) return `${hours}시간 ${mins}분 남음`;
  if (hours > 0) return `${hours}시간 남음`;
  return `${mins}분 남음`;
}

export function countdownCopy(startMin: number, nowMin: number): string {
  const wait = Math.max(0, Math.round(startMin - nowMin));
  const hours = Math.floor(wait / 60);
  const mins = wait % 60;
  if (hours > 0 && mins > 0) return `${hours}시간 ${mins}분 뒤 시작`;
  if (hours > 0) return `${hours}시간 뒤 시작`;
  return `${mins}분 뒤 시작`;
}

export function snapBackState(
  focusMin: number,
  nowMin: number,
  threshold = SNAP_NOW_THRESHOLD_MIN,
): SnapBackState {
  const focus = clampMinute(focusMin);
  const now = clampMinute(nowMin);
  let delta = focus - now;
  if (delta > MINUTES_PER_DAY / 2) delta -= MINUTES_PER_DAY;
  if (delta < -MINUTES_PER_DAY / 2) delta += MINUTES_PER_DAY;
  if (Math.abs(delta) <= threshold) {
    return { visible: false, direction: null, label: '' };
  }
  const clock = formatClock(now);
  if (delta > 0) return { visible: true, direction: 'up', label: `↑ 지금 ${clock}` };
  return { visible: true, direction: 'down', label: `↓ 지금 ${clock}` };
}

export function sortDialItems(items: readonly DialItem[]): DialItem[] {
  return [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
}

export function itemFromSchedule(item: {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
  activity?: { name?: string; category?: string } | null;
}): DialItem {
  return {
    id: item.id,
    name: item.activity?.name ?? '일정',
    startMin: toMinutes(item.startTime),
    endMin: toMinutes(item.endTime),
    status: item.status,
    category: item.activity?.category,
    startTime: item.startTime,
    endTime: item.endTime,
  };
}

export function buildDaySlots(items: readonly DialItem[]): DaySlot[] {
  const sorted = sortDialItems(items).filter(item => item.endMin > item.startMin);
  const slots: DaySlot[] = [];
  let cursor = 0;
  for (const item of sorted) {
    const start = Math.max(0, item.startMin);
    const end = Math.min(MINUTES_PER_DAY, item.endMin);
    if (start > cursor) slots.push({ kind: 'empty', startMin: cursor, endMin: start });
    if (end > start) slots.push({ kind: 'item', startMin: start, endMin: end, item });
    cursor = Math.max(cursor, end);
  }
  if (cursor < MINUTES_PER_DAY) slots.push({ kind: 'empty', startMin: cursor, endMin: MINUTES_PER_DAY });
  return slots;
}

export function slotAtMinute(items: readonly DialItem[], minute: number): DaySlot {
  const m = clampMinute(minute);
  const slots = buildDaySlots(items);
  return slots.find(slot => m >= slot.startMin && m < slot.endMin)
    ?? slots[slots.length - 1]
    ?? { kind: 'empty', startMin: 0, endMin: MINUTES_PER_DAY };
}

export function emptySlotAt(items: readonly DialItem[], minute: number): Extract<DaySlot, { kind: 'empty' }> | null {
  const slot = slotAtMinute(items, minute);
  return slot.kind === 'empty' ? slot : null;
}

export function focusKindForSlot(slot: DaySlot, nowMin: number, viewingToday: boolean): FocusKind {
  if (slot.kind === 'empty') return 'empty';
  if (!viewingToday) {
    return slot.item.status === 'completed' ? 'past' : 'future';
  }
  const now = clampMinute(nowMin);
  if (now >= slot.startMin && now < slot.endMin && slot.item.status !== 'completed') return 'now';
  if (slot.endMin <= now || slot.item.status === 'completed') return 'past';
  return 'future';
}

export function nextSlotAfter(items: readonly DialItem[], minute: number): DialItem | null {
  const m = clampMinute(minute);
  return sortDialItems(items).find(item => item.startMin >= m) ?? null;
}

export function currentDialItem(items: readonly DialItem[], nowMin: number): DialItem | null {
  const now = clampMinute(nowMin);
  return sortDialItems(items).find(item => now >= item.startMin && now < item.endMin && item.status !== 'completed') ?? null;
}

export function deskFocusCopy(items: readonly DialItem[], nowMin: number): {
  title: string;
  range: string;
  remaining: string;
  item: DialItem | null;
} {
  const current = currentDialItem(items, nowMin);
  if (current) {
    return {
      title: `지금 ${current.name}`,
      range: formatRangeLabel(current.startMin, current.endMin),
      remaining: remainingCopy(current.endMin, nowMin),
      item: current,
    };
  }
  const next = nextSlotAfter(items, nowMin);
  if (next) {
    return {
      title: next.name,
      range: formatRangeLabel(next.startMin, next.endMin),
      remaining: countdownCopy(next.startMin, nowMin),
      item: next,
    };
  }
  return { title: '빈 시간', range: formatRangeLabel(nowMin, MINUTES_PER_DAY), remaining: '', item: null };
}

export function dialHapticCrossed(prevMin: number, nextMin: number, items: readonly DialItem[]): boolean {
  const a = clampMinute(prevMin);
  const b = clampMinute(nextMin);
  if (a === b) return false;
  if (Math.floor(a / 30) !== Math.floor(b / 30)) return true;
  for (const item of items) {
    if ((a < item.startMin && b >= item.startMin) || (a >= item.startMin && b < item.startMin)) return true;
    if ((a < item.endMin && b >= item.endMin) || (a >= item.endMin && b < item.endMin)) return true;
  }
  return false;
}

export function verticalDialGeometry(input: {
  width: number;
  height: number;
  side: ClockSide;
  focusMin?: number;
}): VerticalDialGeometry {
  const width = Number.isFinite(input.width) ? input.width : 390;
  const height = Number.isFinite(input.height) ? input.height : 700;
  const radius = dialRadiusForHeight(height);
  const innerRadius = radius * 0.74;
  const focalY = height * FOCUS_LINE_RATIO;
  const side = input.side === 'left' ? 'left' : 'right';
  const popped = radius + FOCUS_POP_OUT_PX + 2;
  const tickLeft = side === 'right'
    ? width * PHONE_FOCUS_RATIO + 4
    : Math.max(4, width * PHONE_DIAL_RATIO - 4 - HOUR_TICK_WIDTH_PX);
  const poppedOuter = side === 'right'
    ? tickLeft + HOUR_TICK_WIDTH_PX + HOUR_TICK_CLEARANCE_PX
    : tickLeft - HOUR_TICK_CLEARANCE_PX;
  const cx = side === 'right' ? poppedOuter + popped : poppedOuter - popped;
  const focalX = side === 'right' ? cx - radius : cx + radius;
  const focusMin = input.focusMin ?? 12 * 60;
  const targetAngle = side === 'right' ? 270 : 90;
  const rotationDeg = targetAngle - verticalMinuteToAngleDeg(focusMin, side);
  return {
    cx,
    cy: focalY,
    radius,
    innerRadius,
    focalX,
    focalY,
    labelSide: side === 'right' ? 'left' : 'right',
    focusAlign: 'left',
    pillSide: side,
    rotationDeg,
  };
}

export function polarPoint(
  cx: number,
  cy: number,
  radius: number,
  angleFromTopClockwise: number,
): { x: number; y: number } {
  const rad = ((angleFromTopClockwise - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

export function donutSlicePath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number,
): string {
  let sweep = endAngle - startAngle;
  while (sweep <= 0) sweep += 360;
  const large = sweep > 180 ? 1 : 0;
  const o1 = polarPoint(cx, cy, rOuter, startAngle);
  const o2 = polarPoint(cx, cy, rOuter, startAngle + sweep);
  const i2 = polarPoint(cx, cy, rInner, startAngle + sweep);
  const i1 = polarPoint(cx, cy, rInner, startAngle);
  return [
    `M ${o1.x} ${o1.y}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${o2.x} ${o2.y}`,
    `L ${i2.x} ${i2.y}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${i1.x} ${i1.y}`,
    'Z',
  ].join(' ');
}

/** Right-mode vertical dial runs counter-clockwise so later minutes sit below the focal line. */
export function verticalMinuteToAngleDeg(minute: number, side: ClockSide): number {
  const clockwise = minuteToAngleDeg(minute);
  if (side !== 'right') return clockwise;
  return (360 - clockwise) % 360;
}

export function dialAngle(minute: number, rotationDeg: number, side: ClockSide = 'left'): number {
  return verticalMinuteToAngleDeg(minute, side) + rotationDeg;
}

export function minuteDelta(fromMin: number, toMin: number): number {
  let delta = clampMinute(toMin) - clampMinute(fromMin);
  if (delta > MINUTES_PER_DAY / 2) delta -= MINUTES_PER_DAY;
  if (delta < -MINUTES_PER_DAY / 2) delta += MINUTES_PER_DAY;
  return delta;
}

export function inVisibleDialWindow(
  minute: number,
  focusMin: number,
  halfWindow = DIAL_VISIBLE_HALF_MIN,
): boolean {
  return Math.abs(minuteDelta(focusMin, minute)) <= halfWindow;
}

export function clipSlotToVisibleWindow(
  startMin: number,
  endMin: number,
  focusMin: number,
  halfWindow = DIAL_VISIBLE_HALF_MIN,
): { startMin: number; endMin: number } | null {
  let start = startMin;
  let end = endMin;
  while (start - focusMin > MINUTES_PER_DAY / 2) start -= MINUTES_PER_DAY;
  while (focusMin - start > MINUTES_PER_DAY / 2) start += MINUTES_PER_DAY;
  while (end - focusMin > MINUTES_PER_DAY / 2) end -= MINUTES_PER_DAY;
  while (focusMin - end > MINUTES_PER_DAY / 2) end += MINUTES_PER_DAY;
  if (end < start) end += MINUTES_PER_DAY;
  const visStart = focusMin - halfWindow;
  const visEnd = focusMin + halfWindow;
  const clippedStart = Math.max(start, visStart);
  const clippedEnd = Math.min(end, visEnd);
  if (clippedEnd - clippedStart < 1) return null;
  return { startMin: clippedStart, endMin: clippedEnd };
}

export function verticalDialVisibleHours(
  focusMin: number,
  halfWindow = DIAL_VISIBLE_HALF_MIN,
): number[] {
  const hours: number[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    if (inVisibleDialWindow(hour * 60, focusMin, halfWindow)) hours.push(hour);
  }
  return hours;
}

export function verticalDialVisibleSlots(
  items: readonly DialItem[],
  focusMin: number,
  halfWindow = DIAL_VISIBLE_HALF_MIN,
): DaySlot[] {
  const visible: DaySlot[] = [];
  for (const slot of buildDaySlots(items)) {
    const clipped = clipSlotToVisibleWindow(slot.startMin, slot.endMin, focusMin, halfWindow);
    if (!clipped) continue;
    if (slot.kind === 'item') {
      visible.push({ kind: 'item', startMin: clipped.startMin, endMin: clipped.endMin, item: slot.item });
    } else {
      visible.push({ kind: 'empty', startMin: clipped.startMin, endMin: clipped.endMin });
    }
  }
  return visible;
}

export function verticalDialMinuteY(
  minute: number,
  geo: VerticalDialGeometry,
  side: ClockSide,
): number {
  return polarPoint(geo.cx, geo.cy, geo.radius, dialAngle(minute, geo.rotationDeg, side)).y;
}

export function verticalHourTickLeft(side: ClockSide, width: number, _geo?: VerticalDialGeometry): number {
  return side === 'right'
    ? width * PHONE_FOCUS_RATIO + 4
    : Math.max(4, width * PHONE_DIAL_RATIO - 4 - HOUR_TICK_WIDTH_PX);
}

export function poppedWedgeOuterX(geo: VerticalDialGeometry, side: ClockSide): number {
  const popped = geo.radius + FOCUS_POP_OUT_PX + 2;
  return side === 'right' ? geo.cx - popped : geo.cx + popped;
}

export function hourTickClearsPoppedWedge(
  side: ClockSide,
  width: number,
  geo: VerticalDialGeometry,
): boolean {
  const tickLeft = verticalHourTickLeft(side, width, geo);
  const tickRight = tickLeft + HOUR_TICK_WIDTH_PX;
  const outer = poppedWedgeOuterX(geo, side);
  if (side === 'right') return outer - tickRight >= HOUR_TICK_CLEARANCE_PX - 0.5;
  return tickLeft - outer >= HOUR_TICK_CLEARANCE_PX - 0.5;
}

export function dialLabelFitsInView(y: number, height: number, labelHeight: number, pad = 16): boolean {
  return y - labelHeight / 2 >= pad && y + labelHeight / 2 <= height - pad;
}

export function emptyDurationCopy(startMin: number, endMin: number): string {
  const span = Math.max(0, Math.round(endMin - startMin));
  const hours = Math.floor(span / 60);
  const mins = span % 60;
  if (hours > 0 && mins > 0) return `${hours}시간 ${mins}분 비어 있어요`;
  if (hours > 0) return `${hours}시간 비어 있어요`;
  return `${mins}분 비어 있어요`;
}

export function emptySlotFocusModel(slot: Extract<DaySlot, { kind: 'empty' }>): {
  status: string;
  title: string;
  range: string;
  detail: string;
} {
  return {
    status: '비어 있는 시간',
    title: '빈 시간',
    range: formatRangeLabel(slot.startMin, slot.endMin),
    detail: emptyDurationCopy(slot.startMin, slot.endMin),
  };
}

export function isSleepMinute(minute: number): boolean {
  const m = clampMinute(minute);
  return m >= SLEEP_START_MIN || m < SLEEP_END_MIN;
}

export function clockRenderSlots(items: readonly DialItem[]): DaySlot[] {
  const slots: DaySlot[] = [];
  for (const slot of buildDaySlots(items)) {
    if (slot.kind === 'item') {
      slots.push(slot);
      continue;
    }
    const cuts = [slot.startMin, slot.endMin];
    if (slot.startMin < SLEEP_END_MIN && slot.endMin > SLEEP_END_MIN) cuts.push(SLEEP_END_MIN);
    if (slot.startMin < SLEEP_START_MIN && slot.endMin > SLEEP_START_MIN) cuts.push(SLEEP_START_MIN);
    const points = [...new Set(cuts)].sort((a, b) => a - b);
    for (let i = 0; i < points.length - 1; i += 1) {
      const startMin = points[i];
      const endMin = points[i + 1];
      if (endMin <= startMin) continue;
      slots.push({
        kind: 'empty',
        startMin,
        endMin,
        sleep: isSleepMinute(startMin) && isSleepMinute(Math.max(startMin, endMin - 1)),
      });
    }
  }
  return slots;
}

export function overviewClockSize(mode: TodayLayoutMode, width: number): number {
  if (mode === 'tabletStack') {
    return tabletDialRenderDiameter('portrait', width, width);
  }
  return Math.min(PHONE_OVERVIEW_CLOCK, Math.max(310, width - 48));
}

export type TabletDialKind = 'split' | 'focus' | 'portrait';

/** Outer-ring diameter. Margins are 24pt to the edge plus 28pt for hour labels. */
export function dialDiameterFromAvailable(availW: number, availH: number): number {
  const inset = 2 * (DIAL_EDGE_MARGIN + DIAL_LABEL_BAND);
  const width = Number.isFinite(availW) ? availW : 0;
  const height = Number.isFinite(availH) ? availH : 0;
  return Math.max(0, Math.min(width - inset, height - inset));
}

export function tabletSplitClockWidth(screenWidth: number, diameter = 0): number {
  const width = Number.isFinite(screenWidth) ? screenWidth : 0;
  const preferredList = Math.max(TABLET_LIST_MIN_WIDTH, width * TABLET_LIST_RATIO);
  const preferredClock = Math.max(0, width - preferredList);
  if (!(diameter > 0)) return preferredClock;
  const leftNeed = diameter / 2 + DIAL_EDGE_MARGIN + HOUR_LABEL_OUTSET + HERO_HOUR_LABEL_HALF;
  const rightNeed = diameter / 2 + DIAL_DIVIDER_MARGIN + HOUR_LABEL_OUTSET + HERO_HOUR_LABEL_HALF;
  const maxClock = Math.max(preferredClock, width - TABLET_LIST_MIN_WIDTH);
  return Math.min(maxClock, Math.max(preferredClock, leftNeed + rightNeed));
}

export function tabletDialDiameter(kind: TabletDialKind, screenWidth: number, screenHeight: number): number {
  if (kind === 'portrait') return Math.max(0, screenWidth * 0.62 - TABLET_PORTRAIT_DIAL_SHRINK);
  if (kind === 'focus') {
    const raw = dialDiameterFromAvailable(screenWidth, screenHeight - TABLET_FOCUS_TOP - TABLET_FOCUS_BOTTOM);
    return Math.min(TABLET_FOCUS_DIAL_CAP, raw);
  }
  return dialDiameterFromAvailable(
    tabletSplitClockWidth(screenWidth),
    screenHeight - TABLET_SPLIT_CHROME,
  );
}

/** Shrink the ring only when hour labels would break the required margins. */
export function capDialDiameterForMargins(
  diameter: number,
  halfSpan: number,
  margin: number,
): number {
  const maxRadius = halfSpan - margin - HOUR_LABEL_OUTSET - HERO_HOUR_LABEL_HALF;
  return Math.max(0, Math.min(diameter, maxRadius * 2));
}

export function tabletDialRenderDiameter(kind: TabletDialKind, screenWidth: number, screenHeight: number): number {
  const raw = tabletDialDiameter(kind, screenWidth, screenHeight);
  if (kind === 'portrait') {
    return capDialDiameterForMargins(raw, screenWidth / 2, DIAL_EDGE_MARGIN);
  }
  if (kind === 'focus') {
    const split = tabletDialRenderDiameter('split', screenWidth, screenHeight);
    return Math.max(raw, split + TABLET_FOCUS_SPLIT_GAP);
  }
  const clockW = tabletSplitClockWidth(screenWidth, raw);
  const radius = raw / 2;
  const leftGap = clockW / 2 - (radius + HOUR_LABEL_OUTSET + HERO_HOUR_LABEL_HALF);
  const rightGap = clockW / 2 - (radius + HOUR_LABEL_OUTSET + HERO_HOUR_LABEL_HALF);
  const fitted = leftGap >= DIAL_EDGE_MARGIN && rightGap >= DIAL_DIVIDER_MARGIN
    ? raw
    : Math.min(
      capDialDiameterForMargins(raw, clockW / 2, DIAL_DIVIDER_MARGIN),
      capDialDiameterForMargins(raw, clockW / 2, DIAL_EDGE_MARGIN),
    );
  const focus = tabletDialDiameter('focus', screenWidth, screenHeight);
  return Math.min(fitted, focus - TABLET_FOCUS_SPLIT_GAP);
}

export function heroSunLayout(diameter: number, nowMin: number): {
  radius: number;
  centerRadius: number;
  haloRadius: number;
  angle: number;
} {
  const radius = diameter / 2;
  const haloRadius = HERO_SUN_SIZE / 2 + HERO_SUN_HALO_PAD;
  return {
    radius,
    haloRadius,
    centerRadius: radius + HERO_SUN_RIM_GAP + haloRadius,
    angle: minuteToAngleDeg(nowMin),
  };
}

export function heroSunClearsOuterStroke(diameter: number, nowMin: number): boolean {
  const sun = heroSunLayout(diameter, nowMin);
  const strokeOuter = sun.radius + HERO_RING_STROKE / 2;
  return sun.centerRadius - sun.haloRadius >= strokeOuter;
}

export function heroClockGeometry(diameter: number): { radius: number; inner: number; thickness: number } {
  const radius = diameter / 2;
  const thickness = diameter * 0.19;
  const inner = Math.max(diameter * 0.3, radius - thickness);
  return { radius, inner, thickness };
}

export function tabletClockType(diameter: number): {
  scale: number;
  title: number;
  remaining: number;
  icon: number;
  label: number;
  hour: number;
  sun: number;
  buttonHeight: number;
  buttonFont: number;
} {
  const scale = diameter / HERO_CLOCK_BASE;
  return {
    scale,
    title: Math.min(36, 28 * scale),
    remaining: Math.min(22, 17 * scale),
    icon: 24,
    label: 15,
    hour: 15,
    sun: HERO_SUN_SIZE,
    buttonHeight: 52,
    buttonFont: 17,
  };
}

export function wrapClockWedgeLabel(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return [];
  const space = trimmed.indexOf(' ');
  if (space <= 0) return [trimmed];
  return [trimmed.slice(0, space), trimmed.slice(space + 1)];
}

export function clockWedgeShowsLabel(durationMin: number): boolean {
  return durationMin >= 60;
}

export function wedgeArcLength(radius: number, durationMin: number): number {
  return Math.max(0, radius) * (Math.max(0, durationMin) / MINUTES_PER_DAY) * Math.PI * 2;
}

export function shortWedgeShowsIcon(durationMin: number, iconRadius: number, iconSize: number): boolean {
  if (durationMin >= 60) return true;
  return wedgeArcLength(iconRadius, durationMin) >= iconSize + 8;
}

export type ClockMarkLayout = {
  id: string;
  durationMin: number;
  completed: boolean;
  showCheck: boolean;
  showIcon: boolean;
  lines: string[];
  fontSize: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export function fitClockWedgeLabel(
  name: string,
  availableWidth: number,
  baseFont: number,
  minFont: number,
): { lines: string[]; fontSize: number } | null {
  const fits = (line: string, font: number) => line.length * font <= availableWidth;
  if (fits(name, baseFont)) return { lines: [name], fontSize: baseFont };
  const lines = wrapClockWedgeLabel(name);
  for (let font = baseFont; font >= minFont; font -= 1) {
    if (lines.length > 0 && lines.every(line => fits(line, font))) return { lines, fontSize: font };
  }
  return null;
}

function markGap(a: ClockMarkLayout, b: ClockMarkLayout): number {
  const dx = Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2);
  const dy = Math.max(0, Math.abs(a.y - b.y) - (a.height + b.height) / 2);
  if (dx === 0 && dy === 0) return 0;
  return Math.hypot(dx, dy);
}

function markVisible(mark: ClockMarkLayout): boolean {
  return mark.showCheck || mark.showIcon || mark.lines.length > 0;
}

function nudgeMarkAway(mark: ClockMarkLayout, other: ClockMarkLayout, minGap: number): void {
  const dx = mark.x - other.x;
  const dy = mark.y - other.y;
  const dist = Math.hypot(dx, dy) || 1;
  const need = (mark.width + other.width) / 2 + minGap;
  const push = Math.max(0, need - Math.abs(dx)) || minGap;
  mark.x += (dx / dist) * push;
  mark.y += (dy / dist) * push;
}

export function resolveClockMarkCollisions(marks: ClockMarkLayout[], minGap = 4): ClockMarkLayout[] {
  const next = marks.map(mark => ({ ...mark, lines: [...mark.lines] }));
  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      if (!markVisible(next[i]) || !markVisible(next[j])) continue;
      if (markGap(next[i], next[j]) >= minGap) continue;
      const short = next[i].durationMin < 60 ? next[i] : next[j].durationMin < 60 ? next[j] : null;
      if (short?.showIcon) {
        short.showIcon = false;
        if (!short.showCheck && short.lines.length === 0) {
          short.width = 0;
          short.height = 0;
        }
        continue;
      }
      const mover = next[i].durationMin <= next[j].durationMin ? next[i] : next[j];
      const other = mover === next[i] ? next[j] : next[i];
      if (mover.durationMin >= 60) nudgeMarkAway(mover, other, minGap);
    }
  }
  return next;
}

export function focusedLabelRadius(labelRadius: number, outerRadius: number, focused: boolean, pad = 4): number {
  if (!focused) return labelRadius;
  return Math.min(labelRadius - pad, outerRadius - pad - 12);
}

export function hourLabelRadiusForSun(radius: number, sunSize: number, hourAngle: number, sunAngle: number): number {
  const base = radius + HOUR_LABEL_OUTSET;
  let delta = Math.abs(hourAngle - sunAngle) % 360;
  if (delta > 180) delta = 360 - delta;
  if (delta > 18) return base;
  return radius + sunSize / 2 + 8 + 10;
}

export function slotArcAngles(
  startMin: number,
  endMin: number,
  rotationDeg: number,
  side: ClockSide,
): { start: number; sweep: number } {
  const startAngle = dialAngle(startMin, rotationDeg, side);
  const endAngle = dialAngle(endMin, rotationDeg, side);
  if (side === 'right') {
    let sweep = startAngle - endAngle;
    while (sweep <= 0) sweep += 360;
    return { start: endAngle, sweep };
  }
  let sweep = endAngle - startAngle;
  while (sweep <= 0) sweep += 360;
  return { start: startAngle, sweep };
}

export function verticalSunLayout(input: {
  geo: VerticalDialGeometry;
  nowMin: number;
  focusMin: number;
  side: ClockSide;
  width: number;
  height?: number;
}): { left: number; top: number; visible: boolean } {
  const { geo, nowMin, focusMin, side, width } = input;
  if (!inVisibleDialWindow(nowMin, focusMin)) {
    return { left: 0, top: 0, visible: false };
  }
  const rimRadius = geo.radius + FOCUS_POP_OUT_PX;
  const point = polarPoint(
    geo.cx,
    geo.cy,
    rimRadius,
    dialAngle(nowMin, geo.rotationDeg, side),
  );
  const half = SUN_SIZE_PX / 2;
  const left = point.x - half;
  const top = point.y - half;
  const height = input.height;
  if (height != null && (top < 0 || top + SUN_SIZE_PX > height)) {
    return { left, top, visible: false };
  }
  const tickLeft = verticalHourTickLeft(side, width, geo);
  const tickRight = tickLeft + HOUR_TICK_WIDTH_PX;
  const sunRight = left + SUN_SIZE_PX;
  if (left < 0 || left + SUN_SIZE_PX > width) {
    return { left, top, visible: false };
  }
  void tickLeft;
  void tickRight;
  void sunRight;
  return { left, top, visible: true };
}

function pointInsideWedge(
  geo: VerticalDialGeometry,
  outer: number,
  x: number,
  y: number,
): boolean {
  const dist = Math.hypot(x - geo.cx, y - geo.cy);
  return dist >= geo.innerRadius && dist <= outer;
}

export function wedgeLabelPlacement(input: {
  geo: VerticalDialGeometry;
  side: ClockSide;
  width: number;
  height: number;
  midMin: number;
  focused: boolean;
  labelHeight: number;
}): { x: number; y: number } | null {
  const { geo, side, width, height, midMin, focused, labelHeight } = input;
  const outer = geo.radius + (focused ? FOCUS_POP_OUT_PX : 0);
  const angle = dialAngle(midMin, geo.rotationDeg, side);
  const topSafeY = 16;
  const bottomSafeY = height - 16;
  const yMin = topSafeY + 24;
  const yMax = bottomSafeY - 24;
  const visible: { x: number; y: number }[] = [];
  for (let radius = geo.innerRadius + 4; radius <= outer - 4; radius += 2) {
    const point = polarPoint(geo.cx, geo.cy, radius, angle);
    if (point.y < yMin || point.y > yMax) continue;
    if (point.x < 0 || point.x > width) continue;
    visible.push(point);
  }
  // A mostly off-screen wedge has no on-screen fill left for a label.
  if (visible.length < 6) return null;
  const mid = visible[Math.floor(visible.length / 2)];
  const nudgedX = side === 'right' ? mid.x + 8 : mid.x - 8;
  let x = pointInsideWedge(geo, outer, nudgedX, mid.y) && nudgedX >= 0 && nudgedX <= width
    ? nudgedX
    : mid.x;
  const y = mid.y;
  // Keep the 72pt label box on screen when that point is still inside the wedge.
  const half = 36;
  const fittedX = side === 'right' ? Math.min(x, width - half) : Math.max(x, half);
  if (fittedX !== x && pointInsideWedge(geo, outer, fittedX, y)) x = fittedX;
  if (!pointInsideWedge(geo, outer, x, y)) return null;
  if (y < yMin || y > yMax) return null;
  if (x < 0 || x > width) return null;
  void labelHeight;
  return { x, y };
}

export function overnightSleepLabelMinute(slots: readonly DaySlot[]): number | null {
  const sleep = slots.filter((slot): slot is Extract<DaySlot, { kind: 'empty' }> => slot.kind === 'empty' && slot.sleep === true);
  if (sleep.length === 0) return null;
  const crossesMidnight = sleep.some(slot => slot.startMin >= SLEEP_START_MIN) && sleep.some(slot => slot.endMin <= SLEEP_END_MIN);
  if (crossesMidnight) return 3 * 60;
  const span = sleep[0];
  return (span.startMin + span.endMin) / 2;
}

export function sunClearsHourTicks(
  sunLeft: number,
  side: ClockSide,
  width: number,
  geo: VerticalDialGeometry,
): boolean {
  const tickLeft = verticalHourTickLeft(side, width, geo);
  const tickRight = tickLeft + HOUR_TICK_WIDTH_PX;
  const sunRight = sunLeft + SUN_SIZE_PX;
  return sunRight + 2 <= tickLeft || sunLeft >= tickRight + 2;
}

export function dayClockViewport(columnWidth: number, columnHeight: number): {
  size: number;
  radius: number;
  inner: number;
  labelRadius: number;
  pad: number;
} {
  const pad = DAY_CLOCK_LABEL_PAD;
  const width = Number.isFinite(columnWidth) ? columnWidth : 320;
  const height = Number.isFinite(columnHeight) ? columnHeight : 320;
  const size = Math.max(280, Math.min(width - pad * 2, height - pad * 2));
  const radius = size * 0.34;
  return {
    size,
    radius,
    inner: radius * 0.62,
    labelRadius: radius + 16,
    pad,
  };
}

export function dayClockCardinalLabelsFit(columnWidth: number, columnHeight: number): boolean {
  const view = dayClockViewport(columnWidth, columnHeight);
  const left = view.size / 2 - view.labelRadius - 18;
  const right = view.size / 2 + view.labelRadius + 18;
  return left >= 0 && right <= view.size && view.pad >= 24;
}

export function timelineGapFillSlots(items: readonly DialItem[]): { startMin: number; endMin: number }[] {
  return gapFillSlots(items)
    .map(gap => ({
      startMin: Math.max(gap.startMin, DAY_LIST_START_MIN),
      endMin: Math.min(gap.endMin, DAY_LIST_END_MIN),
    }))
    .filter(gap => gap.endMin - gap.startMin >= 10);
}

export function sliceFill(category: string | undefined, tile: string, restFill = REST_SLICE_FILL): string {
  if (category === 'rest') return restFill;
  return tile;
}

export function progressRatio(startMin: number, endMin: number, nowMin: number): number {
  const span = endMin - startMin;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(1, (nowMin - startMin) / span));
}

export function completionCountLabel(done: number, total: number): string {
  return `${done}/${total} 완료`;
}

export function dateHeaderLabel(date: Date): string {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const week = ['일', '월', '화', '수', '목', '금', '토'][date.getDay()] ?? '';
  return `${month}월 ${day}일 ${week}요일`;
}

export function gapFillSlots(items: readonly DialItem[]): { startMin: number; endMin: number }[] {
  return buildDaySlots(items)
    .filter((slot): slot is Extract<DaySlot, { kind: 'empty' }> => slot.kind === 'empty')
    .filter(slot => slot.endMin - slot.startMin >= 10)
    .map(slot => ({ startMin: slot.startMin, endMin: slot.endMin }));
}

export function focusMinuteForSlot(slot: DaySlot): number {
  return Math.round((slot.startMin + slot.endMin) / 2);
}
