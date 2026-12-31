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
export const PHONE_RING_INNER_DIAMETER_MIN = 196;
export const PHONE_RING_THICKNESS_MIN = 36;
export const PHONE_CENTER_STACK_WIDTH = 128;
export const PHONE_CENTER_STACK_HEIGHT = 110;
export const PHONE_OVERVIEW_HEADER_HEIGHT = 78;
export const PHONE_CENTER_TITLE_SIZE = 22;
export const PHONE_CENTER_TITLE_MIN = 18;
export const PHONE_CENTER_REMAINING_SIZE = 17;
export const PHONE_CENTER_BUTTON_HEIGHT = 44;
export const PHONE_CENTER_BUTTON_MIN_WIDTH = 120;
export const PHONE_WEDGE_MIN_FONT = 11;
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
export const DAY_CLOCK_TICK_CLEARANCE = 24;
export const DAY_CLOCK_TICK_CLEARANCE_FIT = 26;
export const TODAY_HEADER_BUTTON_BOTTOM = 52;
export const TABLET_TAB_BAR_RESERVE = 88;
export const TABLET_BOARD_SAFE_TOP = 24;
export const HERO_TICK_LABEL_HALF = 10;
export const TODAY_PHONE_FAB_HEIGHT = 44;
export const TODAY_PHONE_SCROLL_BOTTOM_INSET = 16;
export const TODAY_PHONE_CLOCK_TOP_INSET = 24;
export const SHORT_WEDGE_ICON_MIN = 14;
export const SHORT_WEDGE_DOT = 6;
export const HERO_CLOCK_VIEW_PAD = 72;
export const TABLET_SPLIT_CLOCK_PAD_TOP = 40;
export const TABLET_SPLIT_CLOCK_PAD_BOTTOM = 12;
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
  const margin = 8;
  const band = width * PHONE_DIAL_RATIO;
  const radius = Math.min(dialRadiusForHeight(height), Math.max(48, (band - margin * 2) / 2));
  const innerRadius = radius * 0.74;
  const focalY = height * FOCUS_LINE_RATIO;
  const side = input.side === 'left' ? 'left' : 'right';
  const cx = side === 'right' ? width - margin - radius : margin + radius;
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

export function verticalHourTickLeft(side: ClockSide, width: number, geo?: VerticalDialGeometry): number {
  if (geo) {
    const rim = side === 'right' ? geo.cx - geo.radius : geo.cx + geo.radius;
    const left = side === 'right' ? rim + 4 : rim - 4 - HOUR_TICK_WIDTH_PX;
    return Math.min(Math.max(4, left), Math.max(4, width - 4 - HOUR_TICK_WIDTH_PX));
  }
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

export function phoneClockGeometry(size: number, fitWidth?: number): { radius: number; inner: number; thickness: number } {
  const minInner = PHONE_RING_INNER_DIAMETER_MIN / 2;
  const baseRadius = size * 0.38;
  let radius = baseRadius;
  if (radius - minInner < PHONE_RING_THICKNESS_MIN) {
    radius = minInner + PHONE_RING_THICKNESS_MIN;
  }
  while ((wedgeArcLength(radius - 10, 60) < 36 || radius - minInner < 56 || radius < 168) && radius < 190) radius += 1;
  if (fitWidth != null && fitWidth > 0) {
    const maxRadius = fitWidth / 2 - 30;
    radius = Math.max(minInner + PHONE_RING_THICKNESS_MIN, Math.min(radius, maxRadius));
  }
  const inner = minInner;
  const thickness = radius - inner;
  return { radius, inner, thickness };
}

export function phoneClockViewSize(size: number, fitWidth?: number): number {
  const { radius } = phoneClockGeometry(size, fitWidth);
  const tickNeed = 2 * (radius + 12 + 18);
  const sunNeed = 2 * (radius + SUN_CLEARANCE_PX + 10 + 16);
  const natural = Math.ceil(Math.max(size, tickNeed, sunNeed));
  if (fitWidth != null && fitWidth > 0) return Math.min(Math.max(natural, tickNeed), Math.floor(fitWidth));
  return natural;
}

export function phoneOverviewDoneClearance(
  screenHeight: number,
  tabBarOffset: number,
  clockSize: number,
): number {
  const viewSize = phoneClockViewSize(clockSize);
  const buttonBottom = PHONE_OVERVIEW_HEADER_HEIGHT
    + 8
    + viewSize / 2
    + PHONE_CENTER_STACK_HEIGHT / 2;
  return screenHeight - tabBarOffset - buttonBottom;
}

export function phoneOverviewNextClearance(
  screenHeight: number,
  tabBarOffset: number,
  clockSize: number,
): number {
  const viewSize = phoneClockViewSize(clockSize);
  const nextBottom = PHONE_OVERVIEW_HEADER_HEIGHT + 8 + viewSize + 44 + 20 + 28;
  return screenHeight - tabBarOffset - nextBottom;
}

export function phoneOverviewScaledNextClearance(
  screenHeight: number,
  tabBarOffset: number,
  clockSize: number,
  screenWidth: number,
): number {
  const viewSize = phoneClockViewSize(clockSize);
  const scale = Math.min(1, screenWidth / viewSize);
  const nextBottom = PHONE_OVERVIEW_HEADER_HEIGHT + 8 + viewSize * scale + 44 + 20 + 28;
  return screenHeight - tabBarOffset - nextBottom;
}

export function overviewClockSize(mode: TodayLayoutMode, width: number, height?: number): number {
  if (mode === 'tabletStack') {
    return tabletDialRenderDiameter('portrait', width, height ?? width);
  }
  const byWidth = Math.min(PHONE_OVERVIEW_CLOCK, Math.max(310, width - 48));
  if (!(height != null && height > 0)) return byWidth;
  const maxByHeight = height - TODAY_HEADER_BUTTON_BOTTOM - TABLET_TAB_BAR_RESERVE - 2 * DAY_CLOCK_TICK_CLEARANCE;
  return Math.max(280, Math.min(byWidth, maxByHeight));
}

export function heroClockViewSize(diameter: number): number {
  return diameter + HERO_CLOCK_VIEW_PAD;
}

export function maxHeroDiameterForTickClearance(
  screenHeight: number,
  headerButtonBottom: number,
  tabBarTop: number,
): number {
  const maxView = tabBarTop - headerButtonBottom - 2 * DAY_CLOCK_TICK_CLEARANCE;
  return Math.max(0, maxView - HERO_CLOCK_VIEW_PAD);
}

export function dayClockTickClearance(input: {
  screenHeight: number;
  headerButtonBottom: number;
  tabBarTop: number;
  viewSize: number;
  labelTopInView: number;
  labelBottomInView: number;
}): { top: number; bottom: number; clockTop: number } {
  const band = Math.max(0, input.tabBarTop - input.headerButtonBottom);
  const clockTop = input.headerButtonBottom + Math.max(0, (band - input.viewSize) / 2);
  const top = clockTop + input.labelTopInView - input.headerButtonBottom;
  const bottom = input.tabBarTop - (clockTop + input.labelBottomInView);
  return { top, bottom, clockTop };
}

export function phoneDayClockLabelBand(size: number): { top: number; bottom: number } {
  const viewSize = phoneClockViewSize(size);
  const radius = phoneClockGeometry(size).radius;
  const labelRadius = radius + 12;
  const cy = viewSize / 2;
  return {
    top: cy - labelRadius - 10,
    bottom: cy + labelRadius + 6,
  };
}

export function heroDayClockLabelBand(diameter: number, nowMin = 11 * 60 + 10): { top: number; bottom: number; viewSize: number } {
  const viewSize = heroClockViewSize(diameter);
  const radius = heroClockGeometry(diameter).radius;
  const sunAngle = minuteToAngleDeg(nowMin);
  const r12 = hourLabelRadiusForSun(radius, HERO_SUN_SIZE, minuteToAngleDeg(12 * 60), sunAngle);
  const r0 = hourLabelRadiusForSun(radius, HERO_SUN_SIZE, minuteToAngleDeg(0), sunAngle);
  const cy = viewSize / 2;
  return {
    viewSize,
    top: cy - r12 - HERO_TICK_LABEL_HALF,
    bottom: cy + r0 + HERO_TICK_LABEL_HALF,
  };
}

export function tabletBoardHeight(screenHeight: number): number {
  return Math.max(0, screenHeight - TABLET_BOARD_SAFE_TOP);
}

export function tabletTickClearanceGaps(
  kind: TabletDialKind,
  diameter: number,
  screenHeight: number,
  nowMin = 11 * 60 + 10,
): { top: number; bottom: number } {
  const band = heroDayClockLabelBand(diameter, nowMin);
  const boardHeight = tabletBoardHeight(screenHeight);
  if (kind === 'focus') {
    const headerButtonBottom = TABLET_FOCUS_TOP;
    const tabBarTop = boardHeight - TABLET_FOCUS_BOTTOM;
    const clockTop = headerButtonBottom + Math.max(0, (tabBarTop - headerButtonBottom - band.viewSize) / 2);
    return {
      top: clockTop + band.top - headerButtonBottom,
      bottom: tabBarTop - (clockTop + band.bottom),
    };
  }
  if (kind === 'portrait') {
    const headerButtonBottom = TODAY_HEADER_BUTTON_BOTTOM;
    const clockTop = headerButtonBottom + 32;
    return {
      top: clockTop + band.top - headerButtonBottom,
      bottom: boardHeight - TABLET_TAB_BAR_RESERVE - (clockTop + band.bottom),
    };
  }
  const headerButtonBottom = TODAY_HEADER_BUTTON_BOTTOM;
  const tabBarTop = boardHeight - TABLET_TAB_BAR_RESERVE;
  const innerTop = headerButtonBottom + TABLET_SPLIT_CLOCK_PAD_TOP;
  const innerBottom = tabBarTop - TABLET_SPLIT_CLOCK_PAD_BOTTOM;
  const clockTop = innerTop + Math.max(0, (innerBottom - innerTop - band.viewSize) / 2);
  return {
    top: clockTop + band.top - headerButtonBottom,
    bottom: tabBarTop - (clockTop + band.bottom),
  };
}

export function fitHeroDiameterForTickClearance(
  kind: TabletDialKind,
  diameter: number,
  screenHeight: number,
  minGap = DAY_CLOCK_TICK_CLEARANCE_FIT,
): number {
  let next = Math.max(0, diameter);
  while (next > 240) {
    const gaps = tabletTickClearanceGaps(kind, next, screenHeight);
    if (gaps.top >= minGap && (kind === 'portrait' || gaps.bottom >= minGap)) return next;
    next -= 1;
  }
  return next;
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
    const fitted = capDialDiameterForMargins(raw, screenWidth / 2, DIAL_EDGE_MARGIN);
    const gaps = tabletTickClearanceGaps('portrait', fitted, screenHeight);
    if (gaps.top >= DAY_CLOCK_TICK_CLEARANCE) return fitted;
    return fitHeroDiameterForTickClearance('portrait', fitted, screenHeight, DAY_CLOCK_TICK_CLEARANCE);
  }
  if (kind === 'focus') {
    const split = tabletDialRenderDiameter('split', screenWidth, screenHeight);
    return capTabletDiameterForTickClearance(
      'focus',
      Math.max(raw, split + TABLET_FOCUS_SPLIT_GAP),
      screenWidth,
      screenHeight,
    );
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
  const fittedFocusGap = Math.min(fitted, focus - TABLET_FOCUS_SPLIT_GAP);
  return capTabletDiameterForTickClearance(kind, fittedFocusGap, screenWidth, screenHeight);
}

function tabletTickChrome(kind: TabletDialKind, screenHeight: number): { headerButtonBottom: number; tabBarTop: number } {
  const boardHeight = tabletBoardHeight(screenHeight);
  if (kind === 'focus') {
    return {
      headerButtonBottom: TABLET_FOCUS_TOP,
      tabBarTop: boardHeight - TABLET_FOCUS_BOTTOM,
    };
  }
  return {
    headerButtonBottom: TODAY_HEADER_BUTTON_BOTTOM,
    tabBarTop: boardHeight - TABLET_TAB_BAR_RESERVE,
  };
}

function capTabletDiameterForTickClearance(
  kind: TabletDialKind,
  diameter: number,
  screenWidth: number,
  screenHeight: number,
): number {
  let next = fitHeroDiameterForTickClearance(kind, diameter, screenHeight);
  if (kind === 'focus') {
    const split = tabletDialRenderDiameter('split', screenWidth, screenHeight);
    next = fitHeroDiameterForTickClearance('focus', Math.max(next, split + TABLET_FOCUS_SPLIT_GAP), screenHeight);
  }
  if (kind === 'split') {
    const maxFocus = fitHeroDiameterForTickClearance(
      'focus',
      tabletDialDiameter('focus', screenWidth, screenHeight),
      screenHeight,
    );
    next = Math.min(next, Math.max(0, maxFocus - TABLET_FOCUS_SPLIT_GAP));
    next = fitHeroDiameterForTickClearance('split', next, screenHeight);
  }
  return next;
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
  if (space <= 0) {
    if (trimmed.length <= 4) return [trimmed];
    const mid = Math.ceil(trimmed.length / 2);
    return [trimmed.slice(0, mid), trimmed.slice(mid)];
  }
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
  showDot?: boolean;
  iconSize?: number;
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

export type PhoneClockBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  ox?: number;
  oy?: number;
};

export type PhoneClockMark = {
  id: string;
  startMin: number;
  endMin: number;
  showCheck: boolean;
  showIcon: boolean;
  showDot: boolean;
  iconSize: number;
  lines: string[];
  fontSize: number;
  x: number;
  y: number;
  checkBeside?: boolean;
  checkX?: number;
  checkY?: number;
  boxes: PhoneClockBox[];
};

export const PHONE_MARK_LABEL_HEIGHT = 12;
export const PHONE_MARK_LABEL_GAP = 4;

export function phoneRenderedLabelWidth(line: string, fontSize: number, boxWidth = 0): number {
  return Math.max(boxWidth, line.length * fontSize, 12);
}
export const PHONE_WEDGE_DOT = 14;
export const PHONE_HOUR_LABEL_WIDTH = 22;
export const PHONE_HOUR_LABEL_FONT = 13;
export const PHONE_HOUR_LABEL_HEIGHT = 16;

export function phoneHourTickGlyphWidth(label: string, fontSize = PHONE_HOUR_LABEL_FONT): number {
  let width = 0;
  for (const ch of label) width += ch === '시' ? fontSize : fontSize * 0.62;
  return Math.ceil(width);
}

export function phoneHourTickLabelLayout(
  hour: number,
  size: number,
  fitWidth?: number,
): PhoneClockBox & { aboveRing: boolean } {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const radius = phoneClockGeometry(size, fitWidth).radius;
  const width = phoneHourTickGlyphWidth(formatHourTick(hour));
  const height = PHONE_HOUR_LABEL_HEIGHT;
  const clear = radius + 2;
  let x = cx - width / 2;
  let y = cy - height / 2;
  if (hour === 12) y = cy - clear - height;
  else if (hour === 0) y = cy + clear;
  else if (hour === 18) {
    x = cx + clear;
    y = cy + 10;
  } else if (hour === 6) x = cx - clear - width;
  x = Math.min(Math.max(0, x), Math.max(0, viewSize - width));
  y = Math.min(Math.max(0, y), Math.max(0, viewSize - height));
  const corners: Array<[number, number]> = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]];
  const clearance = Math.min(...corners.map(([px, py]) => Math.hypot(px - cx, py - cy))) - radius;
  return { x, y, width, height, aboveRing: clearance < 2 };
}
export const PHONE_GLYPH_ANTIALIAS = 0.5;
export const PHONE_WEDGE_CLEARANCE = 2;
const PHONE_MARK_ANGLE_PAD = 0.4;

/** ActivityIcon / IhIcon snap sizes up, so a 12pt or 14pt request paints at 16pt. */
export function phoneRenderedIconSize(size: number): number {
  if (size <= 16) return 16;
  if (size <= 20) return 20;
  if (size <= 28) return 24;
  return 32;
}

export function phoneInflateBox(box: PhoneClockBox, pad: number): PhoneClockBox {
  return {
    ...box,
    x: box.x - pad,
    y: box.y - pad,
    width: box.width + pad * 2,
    height: box.height + pad * 2,
  };
}

export function phoneWedgeShowsDot(mark: Pick<PhoneClockMark, 'showDot' | 'showCheck'>): boolean {
  return mark.showDot && !mark.showCheck;
}

export function phoneWedgeShowsIcon(mark: Pick<PhoneClockMark, 'showIcon' | 'showDot' | 'showCheck'>): boolean {
  return mark.showIcon && !mark.showDot && !mark.showCheck;
}

function angleFromTopClockwise(cx: number, cy: number, x: number, y: number): number {
  const deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90;
  return (deg + 360) % 360;
}

function angleInSweep(angle: number, start: number, sweep: number): boolean {
  const delta = (angle - start + 360) % 360;
  return delta >= PHONE_MARK_ANGLE_PAD && delta <= sweep - PHONE_MARK_ANGLE_PAD;
}

function phoneClockBoxCorners(box: PhoneClockBox): Array<[number, number]> {
  const corners: Array<[number, number]> = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ];
  if (!box.rotation || box.ox == null || box.oy == null) return corners;
  const rad = (box.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return corners.map(([x, y]) => {
    const dx = x - box.ox!;
    const dy = y - box.oy!;
    return [box.ox! + dx * cos - dy * sin, box.oy! + dx * sin + dy * cos];
  });
}

function phoneBoxAabb(box: PhoneClockBox): PhoneClockBox {
  const corners = phoneClockBoxCorners(box);
  const xs = corners.map(point => point[0]);
  const ys = corners.map(point => point[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function closestBoxDistance(cx: number, cy: number, box: PhoneClockBox): number {
  const bounds = phoneBoxAabb(box);
  const x = Math.max(bounds.x, Math.min(cx, bounds.x + bounds.width));
  const y = Math.max(bounds.y, Math.min(cy, bounds.y + bounds.height));
  return Math.hypot(x - cx, y - cy);
}

export function phoneClockMarkStackHeight(mark: Pick<PhoneClockMark, 'showCheck' | 'showIcon' | 'showDot' | 'iconSize' | 'lines' | 'checkBeside' | 'checkX'>): number {
  const glyph = mark.showCheck || mark.showIcon || mark.showDot ? mark.iconSize : 0;
  const labels = mark.lines.length * PHONE_MARK_LABEL_HEIGHT;
  const gap = glyph > 0 && mark.lines.length > 0 ? PHONE_MARK_LABEL_GAP : 0;
  return glyph + gap + labels;
}

export function phoneBoxBoundaryGap(
  box: PhoneClockBox,
  cx: number,
  cy: number,
  startMin: number,
  endMin: number,
): number {
  const start = minuteToAngleDeg(startMin);
  const sweep = ((endMin - startMin) / MINUTES_PER_DAY) * 360;
  let minGap = Infinity;
  for (const [x, y] of phoneClockBoxCorners(box)) {
    const angle = angleFromTopClockwise(cx, cy, x, y);
    const radius = Math.hypot(x - cx, y - cy);
    const delta = (angle - start + 360) % 360;
    const gap = delta <= sweep
      ? Math.min(radius * delta, radius * (sweep - delta)) * Math.PI / 180
      : -Math.min(radius * (delta - sweep), radius * (360 - delta)) * Math.PI / 180;
    minGap = Math.min(minGap, gap);
  }
  return minGap;
}

function phoneMarkHasGlyph(mark: Pick<PhoneClockMark, 'showCheck' | 'showIcon' | 'showDot'>): boolean {
  return mark.showCheck || mark.showIcon || mark.showDot;
}

function phoneMeasuredBox(box: PhoneClockBox, index: number, hasGlyph: boolean, icon = false): PhoneClockBox {
  // Icons paint to the snapped outer box; include a half-point anti-alias fringe.
  // The 14pt dot and the check are Views, so their layout box is the rendered edge.
  return hasGlyph && index === 0 && icon ? phoneInflateBox(box, PHONE_GLYPH_ANTIALIAS) : box;
}

function phoneBoxesKeepBoundaryClear(
  boxes: PhoneClockBox[],
  cx: number,
  cy: number,
  startMin: number,
  endMin: number,
  hasGlyph: boolean,
  icon = false,
): boolean {
  return boxes.every((box, index) => (
    phoneBoxBoundaryGap(phoneMeasuredBox(box, index, hasGlyph, icon), cx, cy, startMin, endMin) >= PHONE_WEDGE_CLEARANCE
  ));
}

export function phoneClockBoxInsideWedge(
  box: PhoneClockBox,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startMin: number,
  endMin: number,
): boolean {
  if (cx >= box.x && cx <= box.x + box.width && cy >= box.y && cy <= box.y + box.height) return false;
  if (closestBoxDistance(cx, cy, box) < inner + 1) return false;
  const start = minuteToAngleDeg(startMin);
  const sweep = ((endMin - startMin) / MINUTES_PER_DAY) * 360;
  return phoneClockBoxCorners(box).every(([x, y]) => {
    const radius = Math.hypot(x - cx, y - cy);
    if (radius > outer - 2) return false;
    return angleInSweep(angleFromTopClockwise(cx, cy, x, y), start, sweep);
  });
}

function boxesOverlap(a: PhoneClockBox, b: PhoneClockBox): boolean {
  const left = phoneBoxAabb(a);
  const right = phoneBoxAabb(b);
  return left.x < right.x + right.width && left.x + left.width > right.x && left.y < right.y + right.height && left.y + left.height > right.y;
}

function phoneMarkBoxes(mark: Omit<PhoneClockMark, 'boxes'>): PhoneClockBox[] {
  const boxes: PhoneClockBox[] = [];
  const splitCheck = mark.showCheck && mark.checkX != null && mark.checkY != null;
  const glyph = splitCheck ? 0 : mark.showCheck || mark.showIcon || mark.showDot ? mark.iconSize : 0;
  const lineWidth = (line: string) => phoneRenderedLabelWidth(line, mark.fontSize);
  const mid = minuteToAngleDeg((mark.startMin + mark.endMin) / 2);
  const rad = (mid * Math.PI) / 180;
  const ox = Math.sin(rad);
  const oy = -Math.cos(rad);
  const parts: Array<{ width: number; height: number }> = [];
  if (glyph > 0) parts.push({ width: glyph, height: glyph });
  for (const line of mark.lines) parts.push({ width: lineWidth(line), height: PHONE_MARK_LABEL_HEIGHT });
  const half = (part: { width: number; height: number }) => Math.abs(ox) * part.width / 2 + Math.abs(oy) * part.height / 2;
  const span = parts.reduce((sum, part) => sum + half(part) * 2, 0) + Math.max(0, parts.length - 1) * PHONE_MARK_LABEL_GAP;
  let cursor = -span / 2;
  for (const part of parts) {
    const dist = cursor + half(part);
    boxes.push({
      x: mark.x + ox * dist - part.width / 2,
      y: mark.y + oy * dist - part.height / 2,
      width: part.width,
      height: part.height,
    });
    cursor += half(part) * 2 + PHONE_MARK_LABEL_GAP;
  }
  if (splitCheck) {
    boxes.unshift({
      x: mark.checkX! - mark.iconSize / 2,
      y: mark.checkY! - mark.iconSize / 2,
      width: mark.iconSize,
      height: mark.iconSize,
    });
  }
  return boxes;
}

export function phoneMarkLineBoxesInReadingOrder(mark: Pick<PhoneClockMark, 'boxes' | 'showCheck' | 'showIcon' | 'showDot' | 'lines'>): PhoneClockBox[] {
  const glyph = mark.showCheck || mark.showIcon || mark.showDot ? 1 : 0;
  return mark.boxes.slice(glyph, glyph + mark.lines.length).slice().sort((a, b) => a.y - b.y || a.x - b.x);
}

function phoneClockSearchRadii(baseRadius: number, inner: number, outer: number): number[] {
  const minRadius = inner + 8;
  const maxRadius = outer - 6;
  const radii: number[] = [];
  for (let delta = 0; delta <= 36; delta += 1) {
    const outward = baseRadius + delta;
    const inward = baseRadius - delta;
    if (outward <= maxRadius) radii.push(outward);
    if (delta > 0 && inward >= minRadius) radii.push(inward);
  }
  return radii;
}

export function phoneDayClockObstacles(size: number, nowMin: number, fitWidth?: number): PhoneClockBox[] {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const radius = phoneClockGeometry(size, fitWidth).radius;
  const sun = polarPoint(cx, cy, radius + sunClearancePx() + 10, minuteToAngleDeg(nowMin));
  const boxes: PhoneClockBox[] = [{ x: sun.x - 16, y: sun.y - 16, width: 32, height: 32 }];
  for (const hour of [0, 6, 12, 18]) {
    const label = phoneHourTickLabelLayout(hour, size, fitWidth);
    boxes.push({ x: label.x, y: label.y, width: label.width, height: label.height });
  }
  return boxes;
}

export function layoutPhoneDayClockMarks(
  size: number,
  items: readonly DialItem[],
  focusId: string | null | undefined,
  nowMin = 0,
  fitWidth?: number,
): PhoneClockMark[] {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const { radius, inner } = phoneClockGeometry(size, fitWidth);
  const obstacles = phoneDayClockObstacles(size, nowMin, fitWidth);
  const marks: PhoneClockMark[] = [];
  for (const slot of clockRenderSlots(items)) {
    if (slot.kind !== 'item') continue;
    const duration = slot.endMin - slot.startMin;
    const mid = (slot.startMin + slot.endMin) / 2;
    const focused = slot.item.id === focusId;
    const baseRadius = focusedLabelRadius((radius + inner) / 2 + (size <= 330 ? 4 : 0), radius, focused);
    const completed = slot.item.status === 'completed';
    let iconSize = duration >= 60 ? 16 : SHORT_WEDGE_ICON_MIN;
    let lines: string[] = [];
    let fontSize = size <= 330 ? 12 : 13;
    if (duration >= 60) {
      const arcWidth = Math.max(28, wedgeArcLength((radius + inner) / 2, duration) - 2);
      const fitted = fitClockWedgeLabel(slot.item.name, arcWidth, fontSize, 11);
      lines = fitted?.lines ?? wrapClockWedgeLabel(slot.item.name);
      fontSize = fitted?.fontSize ?? 11;
    }
    const tryPlace = (
      nextLines: string[],
      nextIcon: number,
      nextFont: number,
      showIcon: boolean,
      showDot: boolean,
      strict: boolean,
      checkBeside = false,
    ): PhoneClockMark | null => {
      const radii = phoneClockSearchRadii(baseRadius, inner, radius).sort((a, b) => b - a);
      for (const radiusTry of radii) {
        for (const angleNudge of [0, -0.5, 0.5, -1, 1, -1.5, 1.5, -2, 2]) {
        const point = polarPoint(cx, cy, radiusTry, minuteToAngleDeg(mid) + angleNudge);
        const draft = {
          id: slot.item.id,
          startMin: slot.startMin,
          endMin: slot.endMin,
          showCheck: completed,
          showIcon: showIcon && !completed,
          showDot: showDot && !completed && !showIcon,
          iconSize: nextIcon,
          lines: nextLines,
          fontSize: nextFont,
          x: point.x,
          y: point.y,
          checkBeside,
        };
        const boxes = phoneMarkBoxes(draft);
        const hasGlyph = phoneMarkHasGlyph(draft);
        const inside = !strict || boxes.every(box => phoneClockBoxInsideWedge(box, cx, cy, inner, radius, slot.startMin, slot.endMin));
        const radial = boxes.every(box => phoneClockBoxCorners(box).every(([x, y]) => {
          const dist = Math.hypot(x - cx, y - cy);
          return dist >= inner + 2 && dist <= radius - 2;
        }));
        const clear = boxes.every(box => obstacles.every(obstacle => !boxesOverlap(box, obstacle)));
        if (inside && radial && clear && phoneBoxesKeepBoundaryClear(boxes, cx, cy, slot.startMin, slot.endMin, hasGlyph, draft.showIcon)) {
          return { ...draft, boxes };
        }
        }
      }
      return null;
    };
    let placed: PhoneClockMark | null = null;
    if (duration >= 60 || completed) {
      placed = tryPlace(lines, iconSize, fontSize, !completed, false, true);
      if (!placed) placed = tryPlace(lines, 16, fontSize, !completed, false, true);
      if (!placed) placed = tryPlace(lines, 16, fontSize, false, false, true);
      if (!placed) placed = tryPlace(lines, 14, 11, false, false, true, false);
      if (!placed && completed) placed = tryPlace(lines, 12, 11, false, false, true, false);
      if (!placed) placed = tryPlace(lines, 12, 11, false, false, true, false);
      if (!placed && completed) {
        for (let labelRadius = inner + 16; labelRadius <= radius - 16 && !placed; labelRadius += 1) {
          for (const angleNudge of [0, -0.25, 0.25, -0.5, 0.5, -1, 1]) {
            const point = polarPoint(cx, cy, labelRadius, minuteToAngleDeg(mid) + angleNudge);
            const nameDraft = {
              id: slot.item.id,
              startMin: slot.startMin,
              endMin: slot.endMin,
              showCheck: false,
              showIcon: false,
              showDot: false,
              iconSize: 12,
              lines,
              fontSize: PHONE_WEDGE_MIN_FONT,
              x: point.x,
              y: point.y,
            };
            const nameBoxes = phoneMarkBoxes(nameDraft);
            const namesFit = nameBoxes.every(box => (
              phoneClockBoxInsideWedge(box, cx, cy, inner, radius, slot.startMin, slot.endMin)
              && phoneBoxBoundaryGap(box, cx, cy, slot.startMin, slot.endMin) >= PHONE_WEDGE_CLEARANCE
            ));
            if (!namesFit) continue;
            for (const checkSize of [12, 10]) {
              for (let checkRadius = inner + 10; checkRadius <= radius - 10 && !placed; checkRadius += 1) {
                for (let checkAngle = minuteToAngleDeg(slot.startMin) + 2; checkAngle <= minuteToAngleDeg(slot.endMin) - 2 && !placed; checkAngle += 0.5) {
                  const checkPoint = polarPoint(cx, cy, checkRadius, checkAngle);
                  const draft = { ...nameDraft, showCheck: true, iconSize: checkSize, checkX: checkPoint.x, checkY: checkPoint.y };
                  const boxes = phoneMarkBoxes(draft);
                  const inside = boxes.every(box => phoneClockBoxInsideWedge(box, cx, cy, inner, radius, slot.startMin, slot.endMin));
                  const clear = boxes.every(box => obstacles.every(obstacle => !boxesOverlap(box, obstacle)));
                  const gap = phoneBoxesKeepBoundaryClear(boxes, cx, cy, slot.startMin, slot.endMin, true);
                  const separated = boxes.slice(1).every(box => {
                    const glyph = boxes[0];
                    const vertical = glyph.y >= box.y + box.height
                      ? glyph.y - (box.y + box.height)
                      : box.y >= glyph.y + glyph.height
                        ? box.y - (glyph.y + glyph.height)
                        : -1;
                    return vertical >= 4 && !boxesOverlap(glyph, box);
                  });
                  if (inside && clear && gap && separated) placed = { ...draft, boxes };
                }
              }
            }
          }
        }
      }
    } else {
      placed = tryPlace([], phoneRenderedIconSize(SHORT_WEDGE_ICON_MIN), fontSize, true, false, true);
      if (!placed) placed = tryPlace([], PHONE_WEDGE_DOT, fontSize, false, true, true);
      if (!placed) placed = placePhoneShortWedgeDot(slot.item.id, slot.startMin, slot.endMin, cx, cy, inner, radius, obstacles, fontSize);
      if (!placed) placed = tryPlace([], PHONE_WEDGE_DOT, fontSize, false, true, false);
    }
    if (!placed) {
      for (const radiusTry of phoneClockSearchRadii((radius + inner) / 2, inner, radius).sort((a, b) => b - a)) {
        for (const angleNudge of [0, -0.25, 0.25, -0.5, 0.5, -1, 1]) {
          const point = polarPoint(cx, cy, radiusTry, minuteToAngleDeg(mid) + angleNudge);
          const draft = {
            id: slot.item.id,
            startMin: slot.startMin,
            endMin: slot.endMin,
            showCheck: completed,
            showIcon: false,
            showDot: !completed && duration < 60,
            iconSize: duration >= 60 ? 12 : PHONE_WEDGE_DOT,
            lines,
            fontSize: duration >= 60 ? PHONE_WEDGE_MIN_FONT : fontSize,
            x: point.x,
            y: point.y,
          };
          const boxes = phoneMarkBoxes(draft);
          if (
            boxes.every(box => phoneClockBoxInsideWedge(box, cx, cy, inner, radius, slot.startMin, slot.endMin))
            && phoneBoxesKeepBoundaryClear(boxes, cx, cy, slot.startMin, slot.endMin, draft.showCheck || draft.showDot, false)
          ) {
            placed = { ...draft, boxes };
            break;
          }
        }
        if (placed) break;
      }
    }
    if (!placed) {
      const point = polarPoint(cx, cy, (radius + inner) / 2, minuteToAngleDeg(mid));
      const draft = {
        id: slot.item.id,
        startMin: slot.startMin,
        endMin: slot.endMin,
        showCheck: completed,
        showIcon: false,
        showDot: !completed && duration < 60,
        iconSize: duration >= 60 ? 12 : PHONE_WEDGE_DOT,
        lines,
        fontSize: duration >= 60 ? 11 : fontSize,
        x: point.x,
        y: point.y,
        checkBeside: false,
      };
      placed = { ...draft, boxes: phoneMarkBoxes(draft) };
    }
    marks.push(placed);
  }
  const laidOut = resolvePhoneNeighborOverlaps(marks)
    .map(mark => separatePhoneMarkGlyph(settlePhoneMark(mark, size, fitWidth), size, fitWidth))
    .map(mark => enforcePhoneRenderedGlyph(mark, size, fitWidth, nowMin))
    .map(mark => repairPhoneGlyphAnnulus(mark, size, fitWidth, nowMin))
    .map(mark => placePhoneCheckLabelGroup(mark, size, fitWidth, nowMin));
  return solvePhoneDayClockMarks(laidOut, size, fitWidth, nowMin);
}

type PhonePlacedRect = PhoneClockBox & { kind: 'mark' | 'text' };

function phoneRectsGap(a: PhoneClockBox, b: PhoneClockBox): number {
  if (boxesOverlap(a, b)) return 0;
  return phoneBoxGap(a, b);
}

function phonePairClear(a: PhonePlacedRect, b: PhonePlacedRect): boolean {
  const need = a.kind === 'mark' || b.kind === 'mark' ? PHONE_MARK_LABEL_GAP : 2;
  if (a.kind === 'text' && b.kind === 'text') return !boxesOverlap(a, b) && phoneRectsGap(a, b) >= 2;
  return !boxesOverlap(a, b) && phoneRectsGap(a, b) >= need;
}

function phoneRectFitsWedge(
  box: PhoneClockBox,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startMin: number,
  endMin: number,
): boolean {
  return phoneGlyphFitsAnnulus(box, cx, cy, inner, outer, startMin, endMin);
}

function phoneCandidateFits(
  rects: PhonePlacedRect[],
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startMin: number,
  endMin: number,
  occupied: PhonePlacedRect[],
): boolean {
  if (!rects.every(rect => phoneRectFitsWedge(rect, cx, cy, inner, outer, startMin, endMin))) return false;
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      if (!phonePairClear(rects[i], rects[j])) return false;
    }
    if (!occupied.every(other => phonePairClear(rects[i], other))) return false;
  }
  return true;
}

function phoneStackBoxes(
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  parts: Array<{ width: number; height: number; kind: 'mark' | 'text' }>,
  reverse: boolean,
): PhonePlacedRect[] {
  const point = polarPoint(cx, cy, radius, angle);
  const rad = (angle * Math.PI) / 180;
  const ox = Math.sin(rad);
  const oy = -Math.cos(rad);
  const ordered = reverse ? [...parts].reverse() : parts;
  const half = (part: { width: number; height: number }) => Math.abs(ox) * part.width / 2 + Math.abs(oy) * part.height / 2;
  const span = ordered.reduce((sum, part) => sum + half(part) * 2, 0) + Math.max(0, ordered.length - 1) * PHONE_MARK_LABEL_GAP;
  let cursor = -span / 2;
  return ordered.map(part => {
    const dist = cursor + half(part);
    const box = {
      x: point.x + ox * dist - part.width / 2,
      y: point.y + oy * dist - part.height / 2,
      width: part.width,
      height: part.height,
      kind: part.kind,
    };
    cursor += half(part) * 2 + PHONE_MARK_LABEL_GAP;
    return box;
  });
}

function phoneMarkFromRects(mark: PhoneClockMark, rects: PhonePlacedRect[], fontSize: number, checkSize: number, asDot: boolean): PhoneClockMark {
  const glyph = rects.find(rect => rect.kind === 'mark');
  const labels = rects.filter(rect => rect.kind === 'text').sort((a, b) => a.y - b.y || a.x - b.x);
  const boxes = [...(glyph ? [glyph] : []), ...labels];
  return {
    ...mark,
    fontSize,
    iconSize: glyph ? glyph.width : mark.iconSize,
    showCheck: mark.showCheck && !asDot,
    showDot: asDot || mark.showDot,
    showIcon: asDot ? false : mark.showIcon,
    checkX: glyph ? glyph.x + glyph.width / 2 : undefined,
    checkY: glyph ? glyph.y + glyph.height / 2 : undefined,
    x: glyph ? glyph.x + glyph.width / 2 : mark.x,
    y: glyph ? glyph.y + glyph.height / 2 : mark.y,
    boxes,
  };
}

function solvePhoneDayClockMarks(marks: PhoneClockMark[], size: number, fitWidth: number | undefined, nowMin: number): PhoneClockMark[] {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const { radius, inner } = phoneClockGeometry(size, fitWidth);
  const occupied: PhonePlacedRect[] = phoneDayClockObstacles(size, nowMin, fitWidth).map(box => ({ ...box, kind: 'text' as const }));
  const solved: PhoneClockMark[] = [];
  for (const mark of [...marks].sort((a, b) => a.startMin - b.startMin)) {
    const chosen = placePhoneWedgeCandidate(mark, cx, cy, inner, radius, occupied);
    solved.push(chosen.mark);
    occupied.push(...chosen.rects);
  }
  return solved;
}

function phoneLabelPlacements(
  mark: PhoneClockMark,
  fontSize: number,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  occupied: PhonePlacedRect[],
): PhonePlacedRect[][] {
  const widths = mark.lines.map(line => phoneRenderedLabelWidth(line, fontSize));
  if (widths.length === 0) return [[]];
  const mid = minuteToAngleDeg((mark.startMin + mark.endMin) / 2);
  const anchor = polarPoint(cx, cy, (inner + outer) / 2, mid);
  const collect = (width: number): PhonePlacedRect[] => {
    const boxes: PhonePlacedRect[] = [];
    for (let y = cy - outer; y <= cy + outer - PHONE_MARK_LABEL_HEIGHT; y += 2) {
      for (let x = cx - outer; x <= cx + outer - width; x += 2) {
        const box: PhonePlacedRect = { x, y, width, height: PHONE_MARK_LABEL_HEIGHT, kind: 'text' };
        if (!phoneCandidateFits([box], cx, cy, inner, outer, mark.startMin, mark.endMin, occupied)) continue;
        boxes.push(box);
      }
    }
    boxes.sort((a, b) => Math.hypot(a.x + a.width / 2 - anchor.x, a.y + a.height / 2 - anchor.y) - Math.hypot(b.x + b.width / 2 - anchor.x, b.y + b.height / 2 - anchor.y));
    if (boxes.length <= 80) return boxes;
    const picked: PhonePlacedRect[] = [];
    const stride = Math.ceil(boxes.length / 80);
    for (let index = 0; index < boxes.length; index += stride) picked.push(boxes[index]);
    return picked;
  };
  const firsts = collect(widths[0]);
  if (widths.length === 1) return firsts.map(box => [box]);
  const seconds = collect(widths[1]);
  const found: PhonePlacedRect[][] = [];
  for (const first of firsts) {
    for (const second of seconds) {
      if (second.y < first.y + first.height + 2) continue;
      if (!phoneCandidateFits([first, second], cx, cy, inner, outer, mark.startMin, mark.endMin, occupied)) continue;
      found.push([first, second]);
      if (found.length >= 80) return found;
    }
  }
  return found;
}

function phoneGlyphSpots(
  size: number,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startMin: number,
  endMin: number,
): PhoneClockBox[] {
  const spots: PhoneClockBox[] = [];
  const mid = minuteToAngleDeg((startMin + endMin) / 2);
  for (let radius = outer - size / 2 - 2; radius >= inner + size / 2 + 2; radius -= 2) {
    for (let delta = -6; delta <= 6; delta += 1) {
      const point = polarPoint(cx, cy, radius, mid + delta);
      spots.push({ x: point.x - size / 2, y: point.y - size / 2, width: size, height: size });
    }
  }
  return spots;
}

function placePhoneWedgeCandidate(
  mark: PhoneClockMark,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  occupied: PhonePlacedRect[],
): { mark: PhoneClockMark; rects: PhonePlacedRect[] } {
  const baseFont = Math.max(11, mark.fontSize);
  const baseCheck = mark.showCheck ? Math.max(10, Math.min(mark.iconSize || 12, 12)) : (mark.showDot ? PHONE_WEDGE_DOT : mark.iconSize);
  const attempts: Array<{ font: number; check: number; mode: 'above' | 'below' | 'beside' | 'dot' | 'labels' }> = [];
  if (mark.showCheck && mark.lines.length > 0) {
    attempts.push({ font: baseFont, check: baseCheck, mode: 'above' });
    attempts.push({ font: baseFont, check: baseCheck, mode: 'below' });
    attempts.push({ font: baseFont, check: baseCheck, mode: 'beside' });
    if (baseFont > 11) {
      attempts.push({ font: 11, check: baseCheck, mode: 'above' });
      attempts.push({ font: 11, check: baseCheck, mode: 'below' });
      attempts.push({ font: 11, check: baseCheck, mode: 'beside' });
    }
    if (baseCheck > 10) {
      attempts.push({ font: 11, check: 10, mode: 'above' });
      attempts.push({ font: 11, check: 10, mode: 'below' });
      attempts.push({ font: 11, check: 10, mode: 'beside' });
    }
    attempts.push({ font: 11, check: 6, mode: 'dot' });
  } else {
    attempts.push({ font: baseFont, check: baseCheck, mode: 'labels' });
    if (baseFont > 11) attempts.push({ font: 11, check: baseCheck, mode: 'labels' });
  }
  for (const attempt of attempts) {
    const labelSets = mark.lines.length > 0
      ? phoneLabelPlacements(mark, attempt.font, cx, cy, inner, outer, occupied)
      : [[]];
    for (const labels of labelSets) {
      const glyphSize = attempt.mode === 'dot' ? 6 : attempt.check;
      const wantsGlyph = mark.showCheck || mark.showIcon || mark.showDot || attempt.mode === 'dot';
      if (!wantsGlyph || glyphSize <= 0) {
        if (labels.length === 0) continue;
        return { mark: phoneMarkFromRects(mark, labels, attempt.font, glyphSize, false), rects: labels };
      }
      const last = labels[labels.length - 1];
      const checks: PhoneClockBox[] = [];
      if ((attempt.mode === 'beside' || attempt.mode === 'dot') && last) {
        checks.push({ x: last.x + last.width + PHONE_MARK_LABEL_GAP, y: last.y + last.height / 2 - glyphSize / 2, width: glyphSize, height: glyphSize });
        checks.push({ x: last.x - PHONE_MARK_LABEL_GAP - glyphSize, y: last.y + last.height / 2 - glyphSize / 2, width: glyphSize, height: glyphSize });
      }
      if (attempt.mode === 'above' && labels[0]) {
        checks.push({ x: labels[0].x + labels[0].width / 2 - glyphSize / 2, y: labels[0].y - PHONE_MARK_LABEL_GAP - glyphSize, width: glyphSize, height: glyphSize });
      }
      if (attempt.mode === 'below' && last) {
        checks.push({ x: last.x + last.width / 2 - glyphSize / 2, y: last.y + last.height + PHONE_MARK_LABEL_GAP, width: glyphSize, height: glyphSize });
      }
      checks.push(...phoneGlyphSpots(glyphSize, cx, cy, inner, outer, mark.startMin, mark.endMin));
      for (const check of checks) {
        const glyph: PhonePlacedRect = { ...check, kind: 'mark' };
        const rects = [glyph, ...labels];
        if (!phoneCandidateFits(rects, cx, cy, inner, outer, mark.startMin, mark.endMin, occupied)) continue;
        return {
          mark: phoneMarkFromRects(mark, rects, attempt.font, glyphSize, attempt.mode === 'dot'),
          rects,
        };
      }
    }
  }
  const inside = phoneBestInsideLabels(mark, 11, cx, cy, inner, outer, occupied);
  if (inside) {
    const glyphSizes = mark.showCheck ? [12, 10, 6] : [mark.showDot ? PHONE_WEDGE_DOT : mark.iconSize];
    const wantsGlyph = mark.showCheck || mark.showIcon || mark.showDot;
    if (wantsGlyph) {
      for (const glyphSize of glyphSizes) {
        for (const check of phoneGlyphSpots(glyphSize, cx, cy, inner, outer, mark.startMin, mark.endMin)) {
          const glyph: PhonePlacedRect = { ...check, kind: 'mark' };
          const rects = [glyph, ...inside];
          const labelsInside = inside.every(label => {
            const gaps = phoneBoxAnnulusGaps(label, cx, cy, inner, outer, mark.startMin, mark.endMin);
            return gaps.inner >= 0 && gaps.outer >= 0 && gaps.boundary >= 0;
          });
          const glyphFits = phoneGlyphFitsAnnulus(glyph, cx, cy, inner, outer, mark.startMin, mark.endMin);
          const clear = rects.every((rect, index) => rects.slice(index + 1).every(other => phonePairClear(rect, other)) && occupied.every(other => phonePairClear(rect, other)));
          if (!labelsInside || !glyphFits || !clear) continue;
          return { mark: phoneMarkFromRects(mark, rects, 11, glyphSize, mark.showCheck && glyphSize === 6), rects };
        }
      }
    } else {
      return { mark: phoneMarkFromRects(mark, inside, 11, mark.iconSize, false), rects: inside };
    }
  }
  const fallbackRects: PhonePlacedRect[] = mark.boxes.map((box, index) => ({
    ...box,
    kind: index === 0 && (mark.showCheck || mark.showIcon || mark.showDot) ? 'mark' : 'text',
  }));
  return { mark, rects: fallbackRects };
}

function phoneBestInsideLabels(
  mark: PhoneClockMark,
  fontSize: number,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  occupied: PhonePlacedRect[],
): PhonePlacedRect[] | null {
  if (mark.lines.length === 0) return null;
  const widths = mark.lines.map(line => phoneRenderedLabelWidth(line, fontSize));
  const fitsInside = (box: PhoneClockBox) => {
    const gaps = phoneBoxAnnulusGaps(box, cx, cy, inner, outer, mark.startMin, mark.endMin);
    return gaps.inner >= 0 && gaps.outer >= 0 && gaps.boundary >= 0
      && occupied.every(other => !boxesOverlap(box, other));
  };
  let best: { score: number; labels: PhonePlacedRect[] } | null = null;
  const mid = minuteToAngleDeg((mark.startMin + mark.endMin) / 2);
  const anchor = polarPoint(cx, cy, (inner + outer) / 2, mid);
  const x0 = Math.max(cx - outer, anchor.x - 48);
  const x1 = Math.min(cx + outer, anchor.x + 48);
  const y0 = Math.max(cy - outer, anchor.y - 48);
  const y1 = Math.min(cy + outer, anchor.y + 48);
  for (let y = y0; y <= y1 - PHONE_MARK_LABEL_HEIGHT; y += 1) {
    for (let x = x0; x <= x1 - widths[0]; x += 1) {
      const first: PhonePlacedRect = { x, y, width: widths[0], height: PHONE_MARK_LABEL_HEIGHT, kind: 'text' };
      if (!fitsInside(first)) continue;
      if (widths.length === 1) {
        const gaps = phoneBoxAnnulusGaps(first, cx, cy, inner, outer, mark.startMin, mark.endMin);
        const score = Math.min(gaps.inner, gaps.outer, gaps.boundary);
        if (!best || score > best.score) best = { score, labels: [first] };
        continue;
      }
      for (let y2 = y + PHONE_MARK_LABEL_HEIGHT + 2; y2 <= y1 - PHONE_MARK_LABEL_HEIGHT; y2 += 1) {
        for (let x2 = x0; x2 <= x1 - widths[1]; x2 += 1) {
          const second: PhonePlacedRect = { x: x2, y: y2, width: widths[1], height: PHONE_MARK_LABEL_HEIGHT, kind: 'text' };
          if (!fitsInside(second) || boxesOverlap(first, second)) continue;
          const g1 = phoneBoxAnnulusGaps(first, cx, cy, inner, outer, mark.startMin, mark.endMin);
          const g2 = phoneBoxAnnulusGaps(second, cx, cy, inner, outer, mark.startMin, mark.endMin);
          const score = Math.min(g1.inner, g1.outer, g1.boundary, g2.inner, g2.outer, g2.boundary);
          if (!best || score > best.score) best = { score, labels: [first, second] };
        }
      }
    }
  }
  return best?.labels ?? null;
}

function phoneBoxGap(a: PhoneClockBox, b: PhoneClockBox): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height)));
  if (dx === 0 && dy === 0) return boxesOverlap(a, b) ? 0 : 0;
  return Math.hypot(dx, dy);
}

function phoneMarkGroupFits(
  boxes: PhoneClockBox[],
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startMin: number,
  endMin: number,
  obstacles: PhoneClockBox[],
): boolean {
  if (!boxes.every(box => phoneGlyphFitsAnnulus(box, cx, cy, inner, outer, startMin, endMin))) return false;
  if (!boxes.every(box => obstacles.every(obstacle => !boxesOverlap(box, obstacle)))) return false;
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (boxesOverlap(boxes[i], boxes[j]) || phoneBoxGap(boxes[i], boxes[j]) < PHONE_MARK_LABEL_GAP) return false;
    }
  }
  return true;
}

function phoneStackedCheckLabels(
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  checkSize: number,
  lines: string[],
  fontSize: number,
): { check: PhoneClockBox; labels: PhoneClockBox[]; x: number; y: number } {
  const point = polarPoint(cx, cy, radius, angle);
  const rad = (angle * Math.PI) / 180;
  const ox = Math.sin(rad);
  const oy = -Math.cos(rad);
  const topIsOutward = oy <= 0;
  const dir = topIsOutward ? -1 : 1;
  const parts = [
    { width: checkSize, height: checkSize },
    ...lines.map(line => ({ width: phoneRenderedLabelWidth(line, fontSize), height: PHONE_MARK_LABEL_HEIGHT })),
  ];
  const half = (part: { width: number; height: number }) => Math.abs(ox) * part.width / 2 + Math.abs(oy) * part.height / 2;
  const span = parts.reduce((sum, part) => sum + half(part) * 2, 0) + Math.max(0, parts.length - 1) * PHONE_MARK_LABEL_GAP;
  let cursor = -span / 2;
  const boxes: PhoneClockBox[] = [];
  const ordered = dir < 0 ? parts : [...parts].reverse();
  for (const part of ordered) {
    const dist = cursor + half(part);
    boxes.push({
      x: point.x + ox * dist - part.width / 2,
      y: point.y + oy * dist - part.height / 2,
      width: part.width,
      height: part.height,
    });
    cursor += half(part) * 2 + PHONE_MARK_LABEL_GAP;
  }
  const checkIndex = dir < 0 ? 0 : boxes.length - 1;
  const check = boxes[checkIndex];
  const labels = boxes.filter((_, index) => index !== checkIndex);
  labels.sort((a, b) => a.y - b.y || a.x - b.x);
  return { check, labels, x: point.x, y: point.y };
}

function placePhoneCheckLabelGroup(mark: PhoneClockMark, size: number, fitWidth: number | undefined, nowMin: number): PhoneClockMark {
  if (!mark.showCheck || mark.lines.length === 0) return mark;
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const { radius, inner } = phoneClockGeometry(size, fitWidth);
  const obstacles = phoneDayClockObstacles(size, nowMin, fitWidth);
  const currentLabels = phoneMarkLineBoxesInReadingOrder(mark).map((box, index) => {
    const line = mark.lines[index] ?? '';
    const width = phoneRenderedLabelWidth(line, mark.fontSize);
    return { ...box, x: box.x + box.width / 2 - width / 2, width };
  });
  const currentCheck = mark.boxes[0];
  const markFits = (check: PhoneClockBox, labels: PhoneClockBox[]) => (
    phoneGlyphFitsAnnulus(check, cx, cy, inner, radius, mark.startMin, mark.endMin)
    && obstacles.every(obstacle => !boxesOverlap(check, obstacle))
    && labels.every(label => !boxesOverlap(check, label) && phoneBoxGap(check, label) >= PHONE_MARK_LABEL_GAP)
  );
  if (currentCheck && markFits(currentCheck, currentLabels)) return mark;
  const mid = (mark.startMin + mark.endMin) / 2;
  const angle = minuteToAngleDeg(mid);
  for (const checkSize of [12, 10]) {
    for (let groupRadius = radius - 8; groupRadius >= inner + 8; groupRadius -= 1) {
      const stacked = phoneStackedCheckLabels(cx, cy, groupRadius, angle, checkSize, mark.lines, mark.fontSize);
      const boxes = [stacked.check, ...stacked.labels];
      if (!boxes.every(box => phoneGlyphFitsAnnulus(box, cx, cy, inner, radius, mark.startMin, mark.endMin))) continue;
      if (!markFits(stacked.check, stacked.labels)) continue;
      if (!stacked.labels.every(label => obstacles.every(obstacle => !boxesOverlap(label, obstacle)))) continue;
      return {
        ...mark,
        iconSize: checkSize,
        x: stacked.x,
        y: stacked.y,
        checkX: stacked.check.x + checkSize / 2,
        checkY: stacked.check.y + checkSize / 2,
        checkBeside: false,
        boxes,
      };
    }
  }
  for (const checkSize of [12, 10]) {
    for (let labelRadius = radius - 10; labelRadius >= inner + 10; labelRadius -= 1) {
      const point = polarPoint(cx, cy, labelRadius, angle);
      const nameDraft = { ...mark, showCheck: false, checkX: undefined, checkY: undefined, x: point.x, y: point.y, iconSize: checkSize };
      const labels = phoneMarkBoxes(nameDraft).map((box, index) => {
        const line = mark.lines[index] ?? '';
        const width = phoneRenderedLabelWidth(line, mark.fontSize);
        return { ...box, x: box.x + box.width / 2 - width / 2, width, height: PHONE_MARK_LABEL_HEIGHT };
      }).sort((a, b) => a.y - b.y || a.x - b.x);
      const last = labels[labels.length - 1];
      if (!last) continue;
      const candidates: PhoneClockBox[] = [];
      for (const side of [1, -1]) {
        candidates.push({
          x: side > 0 ? last.x + last.width + PHONE_MARK_LABEL_GAP : last.x - PHONE_MARK_LABEL_GAP - checkSize,
          y: last.y + last.height / 2 - checkSize / 2,
          width: checkSize,
          height: checkSize,
        });
      }
      for (let checkRadius = radius - checkSize; checkRadius >= inner + checkSize; checkRadius -= 2) {
        for (let checkAngle = minuteToAngleDeg(mark.startMin) + 1; checkAngle <= minuteToAngleDeg(mark.endMin) - 1; checkAngle += 1) {
          const checkPoint = polarPoint(cx, cy, checkRadius, checkAngle);
          candidates.push({
            x: checkPoint.x - checkSize / 2,
            y: checkPoint.y - checkSize / 2,
            width: checkSize,
            height: checkSize,
          });
        }
      }
      for (const check of candidates) {
        if (!markFits(check, labels)) continue;
        return {
          ...mark,
          iconSize: checkSize,
          x: point.x,
          y: point.y,
          checkX: check.x + checkSize / 2,
          checkY: check.y + checkSize / 2,
          checkBeside: true,
          boxes: [check, ...labels],
        };
      }
    }
  }
  if (currentCheck && currentLabels.every(label => !boxesOverlap(currentCheck, label) && phoneBoxGap(currentCheck, label) >= PHONE_MARK_LABEL_GAP)) {
    return mark;
  }
  return mark;
}

export function phoneBoxAnnulusGaps(
  box: PhoneClockBox,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startMin: number,
  endMin: number,
): { inner: number; outer: number; boundary: number } {
  const outerGap = Math.min(...phoneClockBoxCorners(box).map(([x, y]) => outer - Math.hypot(x - cx, y - cy)));
  return {
    inner: phoneBoxInnerClearance(box, cx, cy) - inner,
    outer: outerGap,
    boundary: phoneBoxBoundaryGap(box, cx, cy, startMin, endMin),
  };
}

function phoneGlyphFitsAnnulus(
  box: PhoneClockBox,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  startMin: number,
  endMin: number,
): boolean {
  const gaps = phoneBoxAnnulusGaps(box, cx, cy, inner, outer, startMin, endMin);
  return gaps.inner >= PHONE_WEDGE_CLEARANCE && gaps.outer >= PHONE_WEDGE_CLEARANCE && gaps.boundary >= PHONE_WEDGE_CLEARANCE;
}

function phoneCheckClearOfLabels(check: PhoneClockBox, labels: PhoneClockBox[]): boolean {
  return labels.every(label => {
    const vertical = check.y >= label.y + label.height
      ? check.y - (label.y + label.height)
      : label.y >= check.y + check.height
        ? label.y - (check.y + check.height)
        : -1;
    return vertical >= 4 && !boxesOverlap(check, label);
  });
}

function repairPhoneGlyphAnnulus(mark: PhoneClockMark, size: number, fitWidth: number | undefined, nowMin: number): PhoneClockMark {
  if (!(mark.showCheck || mark.showIcon || mark.showDot) || !mark.boxes[0]) return mark;
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const { radius, inner } = phoneClockGeometry(size, fitWidth);
  if (phoneGlyphFitsAnnulus(mark.boxes[0], cx, cy, inner, radius, mark.startMin, mark.endMin)) return mark;
  if (!mark.showCheck) return mark;
  const labels = mark.boxes.slice(mark.showCheck || mark.showIcon || mark.showDot ? 1 : 0);
  const obstacles = phoneDayClockObstacles(size, nowMin, fitWidth);
  let fallback: PhoneClockMark | null = null;
  const midAngle = minuteToAngleDeg((mark.startMin + mark.endMin) / 2);
  const sweep = ((mark.endMin - mark.startMin) / MINUTES_PER_DAY) * 360;
  for (const checkSize of [Math.min(mark.iconSize, 12), 12, 10]) {
    for (let checkRadius = radius - checkSize / 2 - PHONE_WEDGE_CLEARANCE; checkRadius >= inner + checkSize / 2 + PHONE_WEDGE_CLEARANCE; checkRadius -= 1) {
      for (let step = 0; step <= sweep; step += 0.5) {
        for (const checkAngle of step === 0 ? [midAngle] : [midAngle - step, midAngle + step]) {
          const point = polarPoint(cx, cy, checkRadius, checkAngle);
          const check = { x: point.x - checkSize / 2, y: point.y - checkSize / 2, width: checkSize, height: checkSize };
          if (!phoneGlyphFitsAnnulus(check, cx, cy, inner, radius, mark.startMin, mark.endMin)) continue;
          if (!obstacles.every(obstacle => !boxesOverlap(check, obstacle))) continue;
          const next = {
            ...mark,
            iconSize: checkSize,
            checkX: point.x,
            checkY: point.y,
            boxes: [check, ...labels],
          };
          if (phoneCheckClearOfLabels(check, labels)) return next;
          if (!fallback) fallback = next;
        }
      }
    }
  }
  return fallback ?? mark;
}

function phoneGlyphOuterClearance(mark: PhoneClockMark, size: number, fitWidth?: number): number {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const glyph = mark.boxes[0];
  if (!glyph || !phoneMarkHasGlyph(mark)) return Infinity;
  const measured = mark.showIcon ? phoneInflateBox(glyph, PHONE_GLYPH_ANTIALIAS) : glyph;
  return phoneBoxBoundaryGap(
    measured,
    viewSize / 2,
    viewSize / 2,
    mark.startMin,
    mark.endMin,
  );
}

function placePhoneShortWedgeDot(
  id: string,
  startMin: number,
  endMin: number,
  cx: number,
  cy: number,
  inner: number,
  radius: number,
  obstacles: PhoneClockBox[],
  fontSize: number,
): PhoneClockMark | null {
  const mid = (startMin + endMin) / 2;
  let best: PhoneClockMark | null = null;
  let bestGap = -1;
  for (let radiusTry = radius - 6; radiusTry >= inner + 8; radiusTry -= 0.25) {
    for (const angleNudge of [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -1, 1]) {
      const point = polarPoint(cx, cy, radiusTry, minuteToAngleDeg(mid) + angleNudge);
      const draft: Omit<PhoneClockMark, 'boxes'> = {
        id,
        startMin,
        endMin,
        showCheck: false,
        showIcon: false,
        showDot: true,
        iconSize: PHONE_WEDGE_DOT,
        lines: [],
        fontSize,
        x: point.x,
        y: point.y,
      };
      const boxes = phoneMarkBoxes(draft);
      const inside = boxes.every(box => phoneClockBoxInsideWedge(box, cx, cy, inner, radius, startMin, endMin));
      const clear = boxes.every(box => obstacles.every(obstacle => !boxesOverlap(box, obstacle)));
      if (!inside || !clear) continue;
      const gap = phoneBoxBoundaryGap(boxes[0], cx, cy, startMin, endMin);
      if (gap >= PHONE_WEDGE_CLEARANCE && gap > bestGap) {
        bestGap = gap;
        best = { ...draft, boxes };
      }
    }
  }
  return best;
}

function enforcePhoneRenderedGlyph(mark: PhoneClockMark, size: number, fitWidth: number | undefined, nowMin: number): PhoneClockMark {
  let next = mark;
  if (next.showIcon) {
    const rendered = phoneRenderedIconSize(next.iconSize);
    if (rendered !== next.iconSize) {
      next = { ...next, iconSize: rendered, boxes: phoneMarkBoxes({ ...next, iconSize: rendered }) };
    }
    if (phoneGlyphOuterClearance(next, size, fitWidth) < PHONE_WEDGE_CLEARANCE) {
      next = hidePhoneMarkIcon(next);
      next = settlePhoneMark(next, size, fitWidth);
    }
  }
  if (next.showDot && phoneGlyphOuterClearance(next, size, fitWidth) < PHONE_WEDGE_CLEARANCE) {
    const viewSize = phoneClockViewSize(size, fitWidth);
    const { radius, inner } = phoneClockGeometry(size, fitWidth);
    const replaced = placePhoneShortWedgeDot(
      next.id,
      next.startMin,
      next.endMin,
      viewSize / 2,
      viewSize / 2,
      inner,
      radius,
      phoneDayClockObstacles(size, nowMin, fitWidth),
      next.fontSize,
    );
    if (replaced) next = replaced;
  }
  if ((next.showDot || next.showCheck) && phoneGlyphOuterClearance(next, size, fitWidth) < PHONE_WEDGE_CLEARANCE) {
    next = settlePhoneMark(next, size, fitWidth);
  }
  return next;
}

function separatePhoneMarkGlyph(mark: PhoneClockMark, size: number, fitWidth?: number): PhoneClockMark {
  if (!(mark.showCheck || mark.showIcon) || mark.lines.length === 0) return mark;
  const glyph = mark.boxes[0];
  const labels = phoneMarkLineBoxesInReadingOrder(mark);
  if (!glyph || labels.length === 0) return mark;
  const top = Math.min(...labels.map(box => box.y));
  const bottom = Math.max(...labels.map(box => box.y + box.height));
  let dy = 0;
  if (glyph.y >= top) {
    const gap = glyph.y - bottom;
    if (gap < 4) dy = 4 - gap;
  } else {
    const gap = top - (glyph.y + glyph.height);
    if (gap < 4) dy = -(4 - gap);
  }
  if (dy === 0) return mark;
  const shift = dy / 2;
  const next = {
    ...mark,
    checkY: mark.checkY != null ? mark.checkY + shift : mark.checkY,
    boxes: mark.boxes.map((box, index) => ({
      ...box,
      y: box.y + (index === 0 ? shift : -shift),
    })),
  };
  if (phoneMarkBoundaryClearance(next, size, fitWidth) < PHONE_WEDGE_CLEARANCE) return mark;
  return next;
}

function phoneBoxInnerClearance(box: PhoneClockBox, cx: number, cy: number): number {
  const x = Math.max(box.x, Math.min(cx, box.x + box.width));
  const y = Math.max(box.y, Math.min(cy, box.y + box.height));
  return Math.hypot(x - cx, y - cy);
}

function phoneDotBoundaryGap(mark: PhoneClockMark, size: number, fitWidth?: number): number {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const box = mark.boxes[0];
  if (!box) return 0;
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ];
  const start = minuteToAngleDeg(mark.startMin);
  const end = minuteToAngleDeg(mark.endMin);
  let minGap = Infinity;
  for (const [x, y] of corners) {
    const angle = angleFromTopClockwise(cx, cy, x, y);
    const radius = Math.hypot(x - cx, y - cy);
    const toStart = Math.min((angle - start + 360) % 360, (start - angle + 360) % 360);
    const toEnd = Math.min((angle - end + 360) % 360, (end - angle + 360) % 360);
    minGap = Math.min(minGap, radius * toStart * Math.PI / 180, radius * toEnd * Math.PI / 180);
  }
  return minGap;
}

export function settlePhoneMark(mark: PhoneClockMark, size: number, fitWidth?: number): PhoneClockMark {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const { radius, inner } = phoneClockGeometry(size, fitWidth);
  let next = { ...mark, lines: [...mark.lines], boxes: [...mark.boxes] };
  if (next.checkX != null) {
    const check = next.boxes[0];
    if (check && !phoneGlyphFitsAnnulus(check, cx, cy, inner, radius, next.startMin, next.endMin)) {
      return repairPhoneGlyphAnnulus(next, size, fitWidth, 0);
    }
    return next;
  }
  for (let step = 0; step < 16; step += 1) {
    const labelBoxes = next.boxes.filter(box => box.height === PHONE_MARK_LABEL_HEIGHT);
    const tight = labelBoxes.some(box => phoneBoxInnerClearance(box, cx, cy) < inner + 2);
    if (!tight) break;
    const angle = minuteToAngleDeg((next.startMin + next.endMin) / 2);
    const current = Math.hypot(next.x - cx, next.y - cy);
    const point = polarPoint(cx, cy, Math.min(radius - 8, current + 1), angle);
    const moved = { ...next, x: point.x, y: point.y };
    const boxed = { ...moved, boxes: phoneMarkBoxes(moved) };
    if (!boxed.boxes.every(box => phoneClockBoxInsideWedge(box, cx, cy, inner, radius, boxed.startMin, boxed.endMin))) break;
    next = boxed;
  }
  for (let step = 0; step < 24; step += 1) {
    const inside = next.boxes.every(box => phoneClockBoxInsideWedge(box, cx, cy, inner, radius, next.startMin, next.endMin));
    if (inside) break;
    const angle = minuteToAngleDeg((next.startMin + next.endMin) / 2);
    const current = Math.hypot(next.x - cx, next.y - cy);
    if (current + 1 > radius - 8) break;
    const point = polarPoint(cx, cy, current + 1, angle);
    const moved = { ...next, x: point.x, y: point.y, boxes: phoneMarkBoxes({ ...next, x: point.x, y: point.y }) };
    const escapes = moved.boxes.some(box => phoneClockBoxCorners(box).some(([x, y]) => Math.hypot(x - cx, y - cy) > radius - 2));
    if (escapes) break;
    next = moved;
  }
  if (next.showDot) {
    for (let step = 0; step < 12 && phoneGlyphOuterClearance(next, size, fitWidth) < PHONE_WEDGE_CLEARANCE; step += 1) {
      const angle = minuteToAngleDeg((next.startMin + next.endMin) / 2);
      const current = Math.hypot(next.x - cx, next.y - cy);
      const point = polarPoint(cx, cy, Math.min(radius - 6, current + 1), angle);
      const moved = { ...next, x: point.x, y: point.y, boxes: phoneMarkBoxes({ ...next, x: point.x, y: point.y }) };
      if (!moved.boxes.every(box => phoneClockBoxInsideWedge(box, cx, cy, inner, radius, moved.startMin, moved.endMin))) break;
      next = moved;
    }
  }
  return next;
}

export function phoneMarkLabelInnerClearance(mark: PhoneClockMark, size: number, fitWidth?: number): number {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const inner = phoneClockGeometry(size, fitWidth).inner;
  const labels = mark.boxes.filter(box => box.height === PHONE_MARK_LABEL_HEIGHT);
  if (labels.length === 0) return Infinity;
  return Math.min(...labels.map(box => phoneBoxInnerClearance(box, cx, cy) - inner));
}

export function phoneShortWedgeDotGap(mark: PhoneClockMark, size: number, fitWidth?: number): number {
  return phoneDotBoundaryGap(mark, size, fitWidth);
}

export function phoneMarkBoundaryClearance(mark: PhoneClockMark, size: number, fitWidth?: number): number {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  if (mark.boxes.length === 0) return 0;
  const hasGlyph = phoneMarkHasGlyph(mark);
  return Math.min(...mark.boxes.map((box, index) => (
    phoneBoxBoundaryGap(phoneMeasuredBox(box, index, hasGlyph, mark.showIcon), cx, cy, mark.startMin, mark.endMin)
  )));
}

function phoneBoxesGap(a: PhoneClockBox, b: PhoneClockBox): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height)));
  if (dx === 0 && dy === 0) return 0;
  return Math.hypot(dx, dy);
}

function phoneMarksConflict(a: PhoneClockMark, b: PhoneClockMark, minGap = 4): boolean {
  return a.boxes.some(boxA => b.boxes.some(boxB => phoneBoxesGap(boxA, boxB) < minGap));
}

function hidePhoneMarkIcon(mark: PhoneClockMark): PhoneClockMark {
  const short = mark.endMin - mark.startMin < 60;
  const next = {
    ...mark,
    showIcon: false,
    showDot: short && !mark.showCheck,
    iconSize: short ? PHONE_WEDGE_DOT : mark.iconSize,
    lines: [...mark.lines],
  };
  return { ...next, boxes: phoneMarkBoxes(next) };
}

export function resolvePhoneNeighborOverlaps(marks: PhoneClockMark[], minGap = 4): PhoneClockMark[] {
  const next = marks.map(mark => ({ ...mark, lines: [...mark.lines], boxes: [...mark.boxes] }));
  let guard = 0;
  while (guard < 12) {
    guard += 1;
    let changed = false;
    for (let i = 0; i < next.length; i += 1) {
      for (let j = i + 1; j < next.length; j += 1) {
        if (!phoneMarksConflict(next[i], next[j], minGap)) continue;
        const short = (next[i].endMin - next[i].startMin) < 60
          ? next[i]
          : (next[j].endMin - next[j].startMin) < 60
            ? next[j]
            : null;
        if (short?.showIcon) {
          const hidden = hidePhoneMarkIcon(short);
          next[next.indexOf(short)] = hidden;
          changed = true;
          continue;
        }
        if (short && !short.showCheck && short.lines.length === 0 && !short.showDot) {
          next[next.indexOf(short)] = hidePhoneMarkIcon(short);
          changed = true;
          continue;
        }
        const longer = short === next[i] ? next[j] : next[i];
        if (!short && next[i].showIcon) {
          next[i] = { ...next[i], showIcon: false, boxes: phoneMarkBoxes({ ...next[i], showIcon: false }) };
          changed = true;
        } else if (!short && next[j].showIcon) {
          next[j] = { ...next[j], showIcon: false, boxes: phoneMarkBoxes({ ...next[j], showIcon: false }) };
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  return next.filter(mark => mark.showCheck || mark.showIcon || mark.showDot || mark.lines.length > 0);
}

export function phoneDayClockMarksContained(
  size: number,
  items: readonly DialItem[],
  nowMin: number,
  focusId: string | null | undefined,
  fitWidth?: number,
): boolean {
  const viewSize = phoneClockViewSize(size, fitWidth);
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const { radius, inner } = phoneClockGeometry(size, fitWidth);
  const obstacles = phoneDayClockObstacles(size, nowMin, fitWidth);
  const marks = layoutPhoneDayClockMarks(size, items, focusId, nowMin, fitWidth);
  const byId = new Map(marks.map(mark => [mark.id, mark]));
  for (const item of items) {
    const mark = byId.get(item.id);
    if (item.status === 'completed' && !mark?.showCheck) return false;
    if (item.endMin - item.startMin >= 60 && !(mark?.lines.length)) return false;
    if (item.status !== 'completed' && item.endMin - item.startMin < 60 && !(mark?.showIcon || mark?.showDot)) return false;
  }
  for (let i = 0; i < marks.length; i += 1) {
    for (let j = i + 1; j < marks.length; j += 1) {
      if (phoneMarksConflict(marks[i], marks[j], 4)) return false;
    }
  }
  return marks.every(mark => (
    mark.boxes.every(box => obstacles.every(obstacle => !boxesOverlap(box, obstacle)))
    && (!items.find(item => item.id === mark.id && item.status === 'completed') || mark.showCheck)
    && (mark.endMin - mark.startMin < 60 || mark.lines.length > 0)
  ));
}

export function timelineCurrentItemId(
  items: readonly DialItem[],
  nowMin: number,
  viewingToday: boolean,
): string | null {
  if (!viewingToday) return null;
  const current = [...items]
    .sort((a, b) => a.startMin - b.startMin)
    .find(item => nowMin >= item.startMin && nowMin < item.endMin && item.status !== 'completed');
  return current?.id ?? null;
}

export function timelineScrollOffsetForCurrent(rowY: number): number {
  return Math.max(0, rowY);
}

export function timelineRowsFromCurrent<T>(rows: readonly T[], currentIndex: number): T[] {
  if (currentIndex <= 0) return [...rows];
  return rows.slice(currentIndex);
}

export function timelineCompletedBeforeCurrent(
  items: readonly DialItem[],
  nowMin: number,
  viewingToday: boolean,
): DialItem[] {
  const currentId = timelineCurrentItemId(items, nowMin, viewingToday);
  if (!currentId) return [];
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin);
  const index = sorted.findIndex(item => item.id === currentId);
  return sorted.slice(0, Math.max(0, index)).filter(item => item.status === 'completed');
}

export function phoneOverviewScrollBottomInset(tabBarOffset: number): number {
  return Math.max(TODAY_PHONE_SCROLL_BOTTOM_INSET, tabBarOffset + 16);
}

export function heroShortWedgeGlyph(durationMin: number, iconRadius: number): { iconSize: number; showDot: boolean } {
  if (durationMin >= 60) return { iconSize: 24, showDot: false };
  if (wedgeArcLength(iconRadius, durationMin) >= 24 + 4) return { iconSize: 24, showDot: false };
  if (wedgeArcLength(iconRadius, durationMin) >= SHORT_WEDGE_ICON_MIN) return { iconSize: SHORT_WEDGE_ICON_MIN, showDot: false };
  return { iconSize: SHORT_WEDGE_DOT, showDot: true };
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
  if (visible.length < 3) return null;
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
