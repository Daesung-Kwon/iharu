/**
 * Remaining-time ring for the Today card's `current` state.
 *
 * The fraction is the part of the start→end window still left, measured in
 * local clock minutes (seconds are ignored — the ring steps once a minute).
 * It is clamped to 0..1 and never negative.
 *
 * Boundaries:
 * - before start → 1 (clamped). The card is not `current`, so the ring is not drawn.
 * - exactly at start → 1 (full ring)
 * - last minute of a longer window → 1 / span, still above 0
 * - a one-minute window is both "at start" and "the last minute", so it stays full
 *   until the end minute, then drops to 0
 * - at or after end → 0 (empty arc). The card then leaves `current` on the
 *   existing minute clock in TodayScreen.
 *
 * Zero-length (start === end), reversed (end < start), and unreadable times
 * return null. The ring is not drawn. A full ring would read as "all the time
 * is still left" on a window that can never be current.
 */

import { BrandAccent, SoftPopColors } from '../constants/theme';

/** Coral used for progress on large surfaces (`theme.ts`). */
export const REMAINING_RING_PROGRESS = SoftPopColors.primary;

/** Muted coral wash. The track under the remaining arc. */
export const REMAINING_RING_TRACK = BrandAccent.soft;

/** Stroke sits inside the existing leading-icon box. */
export const REMAINING_RING_STROKE = 4;

/** Gap between the icon tile and the inner edge of the stroke, each side. */
export const REMAINING_RING_ICON_INSET = 3;

/** Smooth step between minute values. Not used when Reduce Motion is on. */
export const REMAINING_RING_MOTION_MS = 450;

export const MINUTE_MS = 60_000;

/** Invalid window: draw no ring. */
export const INVALID_WINDOW_RING = 'none' as const;

export type ScheduleCardStatus =
  | 'upcoming'
  | 'current'
  | 'completed'
  | 'missed'
  | 'future';

/**
 * Leading activity-icon box already used by TodayScheduleItem.
 * Compact (iPhone SE, shortest side < 768) is 40; regular is 48.
 * The ring is drawn inside this box so the card does not grow.
 */
export function scheduleLeadingIconSize(isCompact: boolean): number {
  return isCompact ? 40 : 48;
}

/** Local clock minutes from midnight. Seconds and ms are dropped. */
export function clockMinutes(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** `H:MM` or `HH:MM`. Anything else (including `09:60`) is null. */
export function parseClockMinutes(value: string): number | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Remaining fraction of [start, end], in minutes from local midnight.
 * Null when the window is zero-length, reversed, or not finite (`INVALID_WINDOW_RING`).
 */
export function remainingRingFraction(
  now: number,
  start: number,
  end: number,
): number | null {
  if (!Number.isFinite(now) || !Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }
  const span = end - start;
  if (!(span > 0)) return null;
  const raw = (end - now) / span;
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;
  return raw;
}

export function remainingRingFractionFromClock(
  now: Date,
  startTime: string,
  endTime: string,
): number | null {
  const start = parseClockMinutes(startTime);
  const end = parseClockMinutes(endTime);
  if (start == null || end == null) return null;
  if (Number.isNaN(now.getTime())) return null;
  return remainingRingFraction(clockMinutes(now), start, end);
}

export interface RingGeometry {
  box: number;
  stroke: number;
  radius: number;
  circumference: number;
  iconSize: number;
}

export function remainingRingGeometry(box: number): RingGeometry {
  const stroke = REMAINING_RING_STROKE;
  const radius = (box - stroke) / 2;
  const iconSize = Math.max(
    0,
    Math.floor(box - stroke * 2 - REMAINING_RING_ICON_INSET * 2),
  );
  return {
    box,
    stroke,
    radius,
    circumference: 2 * Math.PI * radius,
    iconSize,
  };
}

/** `strokeDashoffset` for a remaining arc. 0 is full, `circumference` is empty. */
export function ringDashOffset(circumference: number, fraction: number): number {
  const clamped = Math.min(1, Math.max(0, fraction));
  return circumference * (1 - clamped);
}

/**
 * Farthest point of the activity tile from its center.
 * Radius matches IconTile: max(6, round(size * 0.32)).
 */
export function iconTileExtent(size: number): number {
  const half = size / 2;
  const cornerRadius = Math.max(6, Math.round(size * 0.32));
  return Math.hypot(half, Math.max(0, half - cornerRadius));
}

export interface RemainingRingInput {
  itemStatus: ScheduleCardStatus;
  now: Date;
  startTime: string;
  endTime: string;
  reduceMotion: boolean;
  isCompact: boolean;
}

export type RemainingRingViewModel =
  | { visible: false }
  | {
    visible: true;
    fraction: number;
    animate: boolean;
    box: number;
    stroke: number;
    radius: number;
    circumference: number;
    dashOffset: number;
    iconSize: number;
    progressColor: string;
    trackColor: string;
    accessibilityElementsHidden: true;
    importantForAccessibility: 'no-hide-descendants';
  };

/**
 * What the current card should draw. Non-current states, and current states
 * with an invalid window, are `visible: false` (the plain icon, unchanged).
 * Reduce Motion keeps the same fraction and turns animation off.
 */
export function remainingRingViewModel(input: RemainingRingInput): RemainingRingViewModel {
  if (input.itemStatus !== 'current') return { visible: false };
  const fraction = remainingRingFractionFromClock(input.now, input.startTime, input.endTime);
  if (fraction == null) return { visible: false };
  const geometry = remainingRingGeometry(scheduleLeadingIconSize(input.isCompact));
  return {
    visible: true,
    fraction,
    animate: !input.reduceMotion,
    box: geometry.box,
    stroke: geometry.stroke,
    radius: geometry.radius,
    circumference: geometry.circumference,
    dashOffset: ringDashOffset(geometry.circumference, fraction),
    iconSize: geometry.iconSize,
    progressColor: REMAINING_RING_PROGRESS,
    trackColor: REMAINING_RING_TRACK,
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  };
}

export interface MinuteClockTimers {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
}

const defaultTimers: MinuteClockTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => {
    clearTimeout(id as ReturnType<typeof setTimeout>);
  },
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => {
    clearInterval(id as ReturnType<typeof setInterval>);
  },
};

/**
 * Notify once immediately, then on the next minute boundary, then every 60s.
 * The returned function clears whichever handles have been scheduled.
 */
export function bindMinuteClock(
  notify: (now: Date) => void,
  now: Date = new Date(),
  timers: MinuteClockTimers = defaultTimers,
): () => void {
  notify(now);
  let intervalId: unknown;
  const timeoutId = timers.setTimeout(() => {
    notify(new Date());
    intervalId = timers.setInterval(() => {
      notify(new Date());
    }, MINUTE_MS);
  }, msUntilNextMinute(now));
  return () => {
    timers.clearTimeout(timeoutId);
    if (intervalId !== undefined) timers.clearInterval(intervalId);
  };
}

/** Milliseconds until the next local minute. Exactly on the boundary waits a full minute. */
export function msUntilNextMinute(now: Date): number {
  const into = now.getSeconds() * 1000 + now.getMilliseconds();
  if (into <= 0) return MINUTE_MS;
  return MINUTE_MS - into;
}
