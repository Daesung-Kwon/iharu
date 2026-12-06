/**
 * Daily 20:30 local reminder to plan tomorrow ("내일 준비하기").
 *
 * One date trigger per evening, for the next PLAN_AHEAD_HORIZON_DAYS evenings
 * that are still in the future. The evening of D asks the child to plan D+1.
 * If D+1 is already sealed, that evening is skipped and any OS reminder for
 * it is cancelled. Missing setting means on.
 *
 * Decisions are pure. services/planAheadNotification talks to the OS.
 */
import { parseLocalDateString, toLocalDateString } from './dateUtils';

export const PLAN_AHEAD_NOTIFICATION_PREFIX = 'plan-ahead:';
export const PLAN_AHEAD_NOTIFY_HOUR = 20;
export const PLAN_AHEAD_NOTIFY_MINUTE = 30;
/** How many upcoming evenings to put on the OS so a killed app still reminds. */
export const PLAN_AHEAD_HORIZON_DAYS = 7;

export const PLAN_AHEAD_COPY = {
  title: '내일 준비하기',
  body: '내일 뭐 할래? 1분이면 돼요',
} as const;

export interface ScheduledPlanAheadNotification {
  id: string;
  /** Local YYYY-MM-DD the reminder fires (20:30 that evening). */
  eveningDate: string;
  /** Local YYYY-MM-DD the reminder asks the child to plan. */
  targetDate: string;
  fireAt: Date;
  title: string;
  body: string;
}

export interface PlanAheadNotificationPlan {
  schedule: ScheduledPlanAheadNotification[];
}

/** Missing or unrecognized values stay on. Only the string 'false' turns it off. */
export function parsePlanAheadNotificationEnabled(stored: string | null | undefined): boolean {
  return stored !== 'false';
}

export interface OsNotificationPermission {
  status: 'granted' | 'denied' | 'undetermined';
  /**
   * Android 13+ reports `denied` before the first prompt while this is still
   * true. A real block is `denied` with this false.
   */
  canAskAgain: boolean;
}

/** `sync` is a schedule pass. `enable` is the user turning the switch on. */
export type PlanAheadPermissionIntent = 'sync' | 'enable';

export type PlanAheadPermissionAction = 'schedule' | 'request' | 'skip';

/**
 * Whether this pass may show the OS permission dialog.
 *
 * Granted always schedules and never asks. A permanent denial
 * (`denied` and `canAskAgain` false) never asks. An askable denial
 * (Android before the first prompt) asks from a schedule pass only once,
 * so a default-on switch does not prompt on every launch. Turning the
 * switch on asks again while the OS still allows it.
 */
export function decidePlanAheadPermission(
  permission: OsNotificationPermission,
  intent: PlanAheadPermissionIntent,
  promptedFromSync: boolean,
): { action: PlanAheadPermissionAction; markPrompted: boolean } {
  if (permission.status === 'granted') return { action: 'schedule', markPrompted: false };
  const askable = permission.status === 'undetermined' || permission.canAskAgain === true;
  if (!askable) return { action: 'skip', markPrompted: false };
  if (intent === 'enable') return { action: 'request', markPrompted: false };
  if (promptedFromSync) return { action: 'skip', markPrompted: false };
  return { action: 'request', markPrompted: true };
}

export function planAheadNotificationId(eveningDate: string): string {
  return `${PLAN_AHEAD_NOTIFICATION_PREFIX}${eveningDate}`;
}

/** 20:30 local on `eveningDate` (YYYY-MM-DD). */
export function planAheadFireAt(eveningDate: string): Date {
  const [year, month, day] = eveningDate.split('-').map(Number);
  return new Date(year, month - 1, day, PLAN_AHEAD_NOTIFY_HOUR, PLAN_AHEAD_NOTIFY_MINUTE, 0, 0);
}

function addDays(date: string, days: number): string {
  const next = parseLocalDateString(date);
  next.setDate(next.getDate() + days);
  return toLocalDateString(next);
}

/**
 * Evenings to schedule. A sealed target date drops that evening only —
 * later evenings stay. Disabled returns nothing (the service cancels leftovers).
 */
export function planPlanAheadNotification(input: {
  enabled: boolean;
  sealedDates: readonly string[];
  now: Date;
  horizonDays?: number;
}): PlanAheadNotificationPlan {
  if (!input.enabled) return { schedule: [] };
  const sealed = new Set(input.sealedDates);
  const horizon = input.horizonDays ?? PLAN_AHEAD_HORIZON_DAYS;
  let evening = toLocalDateString(input.now);
  if (planAheadFireAt(evening).getTime() <= input.now.getTime()) evening = addDays(evening, 1);
  const schedule: ScheduledPlanAheadNotification[] = [];
  for (let i = 0; i < horizon; i++) {
    const eveningDate = addDays(evening, i);
    const targetDate = addDays(eveningDate, 1);
    if (sealed.has(targetDate)) continue;
    schedule.push({
      id: planAheadNotificationId(eveningDate),
      eveningDate,
      targetDate,
      fireAt: planAheadFireAt(eveningDate),
      title: PLAN_AHEAD_COPY.title,
      body: PLAN_AHEAD_COPY.body,
    });
  }
  return { schedule };
}

/** Plan-ahead ids currently on the OS that this plan no longer wants. Other prefixes stay. */
export function planAheadIdsToCancel(scheduledIds: readonly string[], keepIds: readonly string[]): string[] {
  const keep = new Set(keepIds);
  return scheduledIds.filter(id => id.startsWith(PLAN_AHEAD_NOTIFICATION_PREFIX) && !keep.has(id));
}
