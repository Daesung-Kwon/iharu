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

/**
 * `granted` and iOS `provisional` both count as a grant (provisional may
 * post quietly). `denied` with `canAskAgain` still true is Android 13+
 * before the first prompt, not a permanent block.
 */
export type PlanAheadOsStatus = 'granted' | 'provisional' | 'denied' | 'undetermined';

export interface OsNotificationPermission {
  status: PlanAheadOsStatus;
  /**
   * Android 13+ reports `denied` before the first prompt while this is still
   * true. A real block is `denied` with this false.
   */
  canAskAgain: boolean;
}

/** iOS authorization, already classified. Absent on Android. */
export type PlanAheadIosAuthorization = 'authorized' | 'provisional' | 'ephemeral' | 'denied' | 'undetermined';

export interface RawOsNotificationPermission {
  status?: string | null;
  granted?: boolean | null;
  canAskAgain?: boolean | null;
  ios?: PlanAheadIosAuthorization | null;
}

/**
 * Collapse the expo-notifications payload.
 * On iOS the `ios` status wins over the coarse `status` string: provisional
 * is its own value so callers can treat it as a grant without guessing.
 * Ephemeral (App Clip) is a real authorization, so it is `granted`.
 */
export function normalizeOsNotificationPermission(raw: RawOsNotificationPermission): OsNotificationPermission {
  const canAskAgain = raw.canAskAgain === true;
  if (raw.ios === 'provisional' || (raw.ios == null && raw.status === 'provisional')) {
    return { status: 'provisional', canAskAgain };
  }
  if (raw.ios === 'authorized' || raw.ios === 'ephemeral') {
    return { status: 'granted', canAskAgain };
  }
  if (raw.ios === 'denied') return { status: 'denied', canAskAgain };
  if (raw.ios === 'undetermined') return { status: 'undetermined', canAskAgain };
  if (raw.granted === true || raw.status === 'granted') return { status: 'granted', canAskAgain };
  if (raw.status === 'denied') return { status: 'denied', canAskAgain };
  return { status: 'undetermined', canAskAgain };
}

/** Full grant or iOS provisional. Both may schedule; neither should prompt. */
export function isPlanAheadOsGranted(permission: OsNotificationPermission): boolean {
  return permission.status === 'granted' || permission.status === 'provisional';
}

/**
 * Settings switch model.
 *
 * Stored preference (`@settings.planAheadNotification`, missing = on) is
 * intent and stays put when the OS says no, so a later grant can schedule
 * without the parent flipping the switch again.
 * The switch shows the effective state: intent AND an OS grant. It is off
 * until the OS has granted, including on a fresh install whose stored
 * intent is still the default. Foreground only re-reads; it never requests
 * and never rewrites the stored intent.
 */
export function effectivePlanAheadToggle(
  preference: boolean,
  permission: OsNotificationPermission,
): boolean {
  return preference && isPlanAheadOsGranted(permission);
}

/** One line under the switch. No middle dot: BMJUA has no glyph for it. */
export const PLAN_AHEAD_SETTINGS_COPY = {
  deniedLine: '휴대폰 설정에서 알림이 꺼져 있어요',
  openSettings: '설정 열기',
  /** Included in the switch accessibility label while this line is showing. */
  deniedA11y: '휴대폰 설정에서 꺼짐',
} as const;

/**
 * Wanted, and the OS will not show the dialog again. The switch stays off
 * and the stored wanted value stays. The parent opens phone settings from
 * this line. Same rule on iOS and Android: `denied` with `canAskAgain`
 * false (iOS denial, or Android "never ask again"). Undetermined, and a
 * not-yet-granted status that can still be asked, have no line.
 */
export function planAheadShowsSettingsLine(
  preference: boolean,
  permission: OsNotificationPermission,
): boolean {
  return preference && permission.status === 'denied' && permission.canAskAgain === false;
}

/** Switch label. The denied state names that phone settings turned notifications off. */
export function planAheadToggleAccessibilityLabel(
  preference: boolean,
  permission: OsNotificationPermission,
): string {
  if (planAheadShowsSettingsLine(preference, permission)) {
    return `내일 준비하기, ${PLAN_AHEAD_SETTINGS_COPY.deniedA11y}`;
  }
  return '내일 준비하기';
}

export type PlanAheadToggleTap = 'turn-on' | 'turn-off' | 'open-settings';

/**
 * Tap on a switch that is shown off because wanted is set and the OS denied:
 * open system settings, leave the stored value alone.
 * A switch that is actually on turns wanted off.
 * Any other on-tap is the parent asking for the reminder.
 */
export function planPlanAheadToggleTap(
  nextOn: boolean,
  preference: boolean,
  permission: OsNotificationPermission,
): PlanAheadToggleTap {
  if (!nextOn) return 'turn-off';
  if (planAheadShowsSettingsLine(preference, permission)) return 'open-settings';
  return 'turn-on';
}

export type PlanAheadPreferenceWrite = 'on' | 'off' | 'keep';

export interface PlanAheadSwitchPlan {
  /** Show the OS dialog. Never set on a foreground recheck. */
  request: boolean;
  /** Effective switch position. */
  show: boolean;
  /** `keep` leaves the stored intent untouched. */
  preferenceWrite: PlanAheadPreferenceWrite;
  notifications: 'schedule' | 'cancel' | 'unchanged';
}

/**
 * `sync` is app start or foreground: never asks.
 * `plan` is the first seal of a future day: asks once.
 * `enable` is the user turning the switch on: asks while the OS still allows it.
 */
export type PlanAheadPermissionIntent = 'sync' | 'plan' | 'enable';

export type PlanAheadPermissionAction = 'schedule' | 'request' | 'skip';

/**
 * Whether this pass may show the OS permission dialog.
 *
 * A grant (including iOS provisional) always schedules and never asks.
 * A schedule pass never asks, even when the OS would still show a dialog.
 * The first seal of a future day asks once. Turning the switch on asks
 * again while the status is undetermined or `canAskAgain` is true.
 * A permanent denial never asks.
 */
export function decidePlanAheadPermission(
  permission: OsNotificationPermission,
  intent: PlanAheadPermissionIntent,
  alreadyAsked: boolean,
): { action: PlanAheadPermissionAction; markPrompted: boolean } {
  if (isPlanAheadOsGranted(permission)) return { action: 'schedule', markPrompted: false };
  if (intent === 'sync') return { action: 'skip', markPrompted: false };
  const askable = permission.status === 'undetermined' || permission.canAskAgain === true;
  if (!askable) return { action: 'skip', markPrompted: false };
  if (intent === 'enable') return { action: 'request', markPrompted: false };
  if (alreadyAsked) return { action: 'skip', markPrompted: false };
  return { action: 'request', markPrompted: true };
}

/**
 * Parent turns the switch on.
 * Granted (or provisional): store intent and schedule.
 * Undetermined, or denied while `canAskAgain`: ask. Intent is stored only
 * after the dialog returns (`planPlanAheadToggleOnAfterAsk`).
 * Permanently denied: store wanted, keep the switch off. The settings line
 * is the way to the OS. Do not ask and do not show an alert.
 */
export function planPlanAheadToggleOn(permission: OsNotificationPermission): PlanAheadSwitchPlan {
  if (isPlanAheadOsGranted(permission)) {
    return {
      request: false,
      show: true,
      preferenceWrite: 'on',
      notifications: 'schedule',
    };
  }
  if (permission.status === 'undetermined' || permission.canAskAgain === true) {
    return {
      request: true,
      show: false,
      preferenceWrite: 'keep',
      notifications: 'unchanged',
    };
  }
  return {
    request: false,
    show: false,
    preferenceWrite: 'on',
    notifications: 'cancel',
  };
}

/**
 * After the OS dialog from a switch-on. A grant schedules. A denial shows
 * off and cancels, but still stores intent so a later Settings grant can
 * turn the reminder on. The settings line replaces any alert.
 */
export function planPlanAheadToggleOnAfterAsk(permission: OsNotificationPermission): PlanAheadSwitchPlan {
  if (isPlanAheadOsGranted(permission)) {
    return {
      request: false,
      show: true,
      preferenceWrite: 'on',
      notifications: 'schedule',
    };
  }
  return {
    request: false,
    show: false,
    preferenceWrite: 'on',
    notifications: 'cancel',
  };
}

/** Parent turns the switch off. Drops intent and cancels the 20:30 reminder. */
export function planPlanAheadToggleOff(): PlanAheadSwitchPlan {
  return {
    request: false,
    show: false,
    preferenceWrite: 'off',
    notifications: 'cancel',
  };
}

/**
 * App became active. Re-read only: never requests, never rewrites intent.
 * Grant (or provisional) plus stored intent schedules. Anything else —
 * a revoke, or intent already off — cancels plan-ahead reminders.
 */
export function planPlanAheadForeground(
  preference: boolean,
  permission: OsNotificationPermission,
): PlanAheadSwitchPlan {
  const show = effectivePlanAheadToggle(preference, permission);
  return {
    request: false,
    show,
    preferenceWrite: 'keep',
    notifications: show ? 'schedule' : 'cancel',
  };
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
