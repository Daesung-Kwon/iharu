/**
 * Date-change toast. The sheet closes, then this copy replaces
 * 「지금은 끝낼 수 없어요」. Feature's real-clock guard calls
 * requestPlanDateChangedToast(); this module does not decide the clock.
 */

import { DATE_ROLLED_TOAST } from './prepSheet';
import { PLAN_DATE_CHANGED_TOAST_MS } from './tomorrowPlan';

/** One copy. The clock guard and the toast hook share this sentence. */
export const PLAN_DATE_CHANGED_TOAST = DATE_ROLLED_TOAST;
export { PLAN_DATE_CHANGED_TOAST_MS };

export type PlanDateToastPhase = 'close' | 'show';

type Listener = (phase: PlanDateToastPhase) => boolean;

const listeners = new Set<Listener>();
let suppressSealNote = false;
let lastRequest = 0;
let lastShown = 0;

/** One toast even if two screens both noticed the close. */
export function claimDateToastShow(): boolean {
  const now = Date.now();
  if (now - lastShown < 1000) return false;
  lastShown = now;
  return true;
}

/** True after a date-change toast was requested, until the toast is shown. */
export function sealFailureSuppressedByDateChange(): boolean {
  return suppressSealNote;
}

export function clearSealFailureSuppression(): void {
  suppressSealNote = false;
}

/**
 * Subscribe while a screen can close its sheet or show the toast.
 * Return true from the `close` phase when this screen had the sheet open.
 * The `show` phase runs only when nobody claimed the close.
 */
export function subscribePlanDateChangedToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * Feature's guard, and the sheet's stale-date close, call this.
 * A second call inside 800ms does not stack another toast.
 */
export function requestPlanDateChangedToast(): void {
  suppressSealNote = true;
  const now = Date.now();
  if (now - lastRequest < 800) return;
  lastRequest = now;
  let claimed = false;
  for (const listener of listeners) {
    if (listener('close')) claimed = true;
  }
  if (claimed) return;
  const first = listeners.values().next().value;
  first?.('show');
}

/**
 * How long to wait after the sheet starts closing before the effect shows
 * the toast. Matches the host Modal close (slide ~300ms, fade a bit less)
 * so Android, which never receives Modal.onDismiss, still waits for the
 * sheet to leave. iOS onDismiss usually wins and consumes this delivery.
 */
export const DATE_TOAST_CLOSE_DELAY_MS = 360;

export type DateToastPlatform = 'ios' | 'android';

export interface DateToastDelivery {
  pending: boolean;
  consumed: boolean;
}

export function beginDateToastDelivery(): DateToastDelivery {
  return { pending: true, consumed: false };
}

/** True when the sheet just went from open to closed with a toast waiting. */
export function dateToastEffectShouldArm(input: {
  wasOpen: boolean;
  isOpen: boolean;
  pending: boolean;
}): boolean {
  return input.wasOpen && !input.isOpen && input.pending;
}

/**
 * Sheet opened again before the close delay elapsed.
 * Drop the pending toast so a later close does not show it out of context.
 */
export function dateToastShouldDropOnReopen(input: {
  wasOpen: boolean;
  isOpen: boolean;
  pending: boolean;
}): boolean {
  return !input.wasOpen && input.isOpen && input.pending;
}

/** Neither the effect timer nor iOS onDismiss can show this delivery. */
export function cancelDateToastDelivery(): DateToastDelivery {
  return { pending: false, consumed: true };
}

/**
 * Events that may show the toast for one close.
 * Android has no Modal.onDismiss, so only the effect runs.
 * iOS runs onDismiss and the effect; the first consume wins.
 */
export function dateToastCloseEvents(platform: DateToastPlatform): Array<'dismiss' | 'effect'> {
  return platform === 'ios' ? ['dismiss', 'effect'] : ['effect'];
}

/** First caller shows. Later callers for the same close do not. */
export function deliverDateToast(
  delivery: DateToastDelivery,
): { delivery: DateToastDelivery; show: boolean } {
  if (!delivery.pending || delivery.consumed) return { delivery, show: false };
  return { delivery: { pending: false, consumed: true }, show: true };
}

/**
 * Play one close. `order` is the arrival order of the platform's events.
 * Returns how many times the toast would show (always 0 or 1).
 */
export function playDateToastClose(
  platform: DateToastPlatform,
  order: Array<'dismiss' | 'effect'> = dateToastCloseEvents(platform),
): number {
  let delivery = beginDateToastDelivery();
  let shows = 0;
  for (const event of order) {
    if (!dateToastCloseEvents(platform).includes(event)) continue;
    const next = deliverDateToast(delivery);
    delivery = next.delivery;
    if (next.show) shows += 1;
  }
  return shows;
}

/** Test helper. Production never resets the clock gate. */
export function resetPlanDateToastForTests(): void {
  listeners.clear();
  suppressSealNote = false;
  lastRequest = 0;
  lastShown = 0;
}
