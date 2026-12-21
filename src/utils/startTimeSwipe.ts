import { DAY_END_MIN, TIME_STEP_MIN } from './planList';

/** Horizontal drag distance that moves one 15-minute tick. */
export const SWIPE_PX_PER_TICK = 24;
export const SWIPE_TICK_MIN = 15;
/** Same bounds as moveStart in AddActivitySheet: 00:00 to 23:50. */
export const START_MIN_MAX = DAY_END_MIN - TIME_STEP_MIN;

export const clampStartMin = (min: number): number =>
  Math.max(0, Math.min(START_MIN_MAX, min));

/**
 * Start minute after dragging dx points from the value at gesture start.
 * Right (dx > 0) moves later. Each tick lands on the next 15-minute mark in
 * that direction, so 10:10 becomes 10:15, 10:30 ... to the right and
 * 10:00, 09:45 ... to the left. Returning to the start position restores
 * the original value, including off-grid values set with the 10-minute buttons.
 */
export function computeSwipedStartMin(originMin: number, dx: number): number {
  const origin = clampStartMin(originMin);
  const ticks = Math.trunc(dx / SWIPE_PX_PER_TICK);
  if (ticks === 0) return origin;
  if (ticks > 0) {
    const first = Math.floor(origin / SWIPE_TICK_MIN) * SWIPE_TICK_MIN + SWIPE_TICK_MIN;
    return clampStartMin(first + (ticks - 1) * SWIPE_TICK_MIN);
  }
  const first = Math.ceil(origin / SWIPE_TICK_MIN) * SWIPE_TICK_MIN - SWIPE_TICK_MIN;
  return clampStartMin(first + (ticks + 1) * SWIPE_TICK_MIN);
}

/** VoiceOver adjustable action: plus or minus 15 minutes from the current value. */
export function stepStartBy(currentMin: number, direction: 1 | -1): number {
  return clampStartMin(currentMin + direction * SWIPE_TICK_MIN);
}
