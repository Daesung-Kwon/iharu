/**
 * Widget tap → tomorrow sheet.
 *
 * `iharu://tomorrow` selects Today and opens the sheet. It works on a cold
 * start (the URL is queued until navigation is ready) and when the settings
 * PIN is on: the lock is a step, then the sheet. Cancel lands on Today.
 * The settings gate is not the destination, so the link cannot dead-end there.
 */

export const TOMORROW_SHEET_LINK = 'iharu://tomorrow';

let queued = false;
const listeners = new Set<() => void>();

export function queueTomorrowSheet(): void {
  queued = true;
  for (const listener of listeners) listener();
}

export function peekTomorrowSheet(): boolean {
  return queued;
}

export function consumeTomorrowSheet(): boolean {
  const pending = queued;
  queued = false;
  return pending;
}

export function subscribeTomorrowSheet(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test hook. Production never calls this. */
export function resetTomorrowSheetForTests(): void {
  queued = false;
  listeners.clear();
}

function pathSegments(url: string): string[] {
  const schemeSep = url.indexOf('://');
  if (schemeSep < 0) return [];
  const rest = url.slice(schemeSep + 3).split(/[?#]/, 1)[0];
  return rest.split('/').map(part => part.trim().toLowerCase()).filter(part => part.length > 0);
}

/** `iharu://tomorrow`, `iharu://today/tomorrow`, or the same path on the app scheme. */
export function isTomorrowSheetUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const schemeSep = url.indexOf('://');
  if (schemeSep < 0) return false;
  const scheme = url.slice(0, schemeSep).toLowerCase();
  if (scheme === 'http' || scheme === 'https') return false;
  const parts = pathSegments(url);
  return parts.some(part => part === 'tomorrow' || part === 'tomorrow-prep');
}

/** `simctl launch <app> -openSheet tomorrow`. Does not select Settings. */
export function isTomorrowSheetLaunchValue(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const token = value.trim().toLowerCase().replace(/-/g, '');
  return token === 'tomorrow' || token === 'tomorrowprep';
}

export type TomorrowLinkStep = 'lock' | 'sheet';

/**
 * PIN on: unlock, then the sheet. PIN off: the sheet immediately.
 * The last step is always the sheet, so the lock is not a destination.
 */
export function tomorrowDeepLinkPath(hasPin: boolean): readonly TomorrowLinkStep[] {
  return hasPin ? ['lock', 'sheet'] : ['sheet'];
}

export type TomorrowLinkResult = 'pending' | 'unlocked' | 'cancelled';
export type TomorrowLinkLanding = 'lock' | 'sheet' | 'today';

/**
 * `pending` is the lock step while a PIN is set. Unlock continues to the
 * sheet. Cancel leaves Today, which is a real screen. There is no landing
 * that is only the lock with nowhere to go.
 */
export function tomorrowDeepLinkLanding(input: {
  hasPin: boolean;
  result: TomorrowLinkResult;
}): TomorrowLinkLanding {
  if (!input.hasPin) return 'sheet';
  if (input.result === 'unlocked') return 'sheet';
  if (input.result === 'cancelled') return 'today';
  return 'lock';
}

export function tomorrowDeepLinkDeadEnd(input: {
  hasPin: boolean;
  result: TomorrowLinkResult;
}): boolean {
  const landing = tomorrowDeepLinkLanding(input);
  if (landing === 'sheet' || landing === 'today') return false;
  return tomorrowDeepLinkPath(input.hasPin).at(-1) !== 'sheet';
}
