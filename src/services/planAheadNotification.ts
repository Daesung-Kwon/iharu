/**
 * Schedules the daily 20:30 "내일 준비하기" reminder (expo-notifications).
 * Decisions live in utils/planAheadNotification; this only talks to the OS.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  decidePlanAheadPermission,
  isPlanAheadOsGranted,
  normalizeOsNotificationPermission,
  OsNotificationPermission,
  PlanAheadIosAuthorization,
  PlanAheadSwitchPlan,
  parsePlanAheadNotificationEnabled,
  planAheadIdsToCancel,
  planPlanAheadForeground,
  planPlanAheadNotification,
  planPlanAheadToggleOff,
  planPlanAheadToggleOn,
  planPlanAheadToggleOnAfterAsk,
  ScheduledPlanAheadNotification,
} from '../utils/planAheadNotification';
import { loadPlanSealed, sealedDateKeys } from '../utils/planAhead';
import { KEYS } from './storageKeys';

const ANDROID_CHANNEL_ID = 'plan_ahead';

let queue: Promise<void> = Promise.resolve();

export async function loadPlanAheadNotificationEnabled(): Promise<boolean> {
  try {
    const stored = await AsyncStorage.getItem(KEYS.PLAN_AHEAD_NOTIFICATION);
    return parsePlanAheadNotificationEnabled(stored);
  } catch (error) {
    console.error('내일 준비 알림 설정 로드 실패:', error);
    return true;
  }
}

export async function savePlanAheadNotificationEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.PLAN_AHEAD_NOTIFICATION, enabled ? 'true' : 'false');
}

/** Reconcile the OS reminders with seals and the settings toggle. */
export function syncPlanAheadNotifications(now = new Date()): Promise<void> {
  const job = queue.then(() => runSync(now));
  queue = job.catch(error => {
    console.error('내일 준비 알림 동기화 실패:', error);
  });
  return job;
}

async function runSync(now: Date): Promise<void> {
  try {
    const [enabled, sealed] = await Promise.all([
      loadPlanAheadNotificationEnabled(),
      loadPlanSealed(),
    ]);
    const plan = planPlanAheadNotification({
      enabled,
      sealedDates: sealedDateKeys(sealed),
      now,
    });
    if (!enabled || plan.schedule.length === 0) {
      await cancelPlanAhead();
      return;
    }
    if (!await ensurePermission('sync')) {
      await cancelPlanAhead();
      return;
    }
    await ensureAndroidChannel();
    // Replace the whole set so a newly sealed tomorrow drops that evening,
    // and the same identifier is not left as a duplicate.
    await cancelPlanAhead();
    for (const item of plan.schedule) {
      try {
        await scheduleOne(item);
        console.log(`내일 준비 알림 예약: ${item.id} ${item.fireAt.toISOString()}`);
      } catch (error) {
        console.error('내일 준비 알림 예약 실패:', item.id, error);
      }
    }
  } finally {
    // Toggle, clock, and launch all pass through here. A widget failure
    // must not fail the notification sync.
    try {
      const { syncTomorrowWidget } = await import('./tomorrowWidgetSync');
      await syncTomorrowWidget();
    } catch (error) {
      console.error('내일 준비 위젯 동기화 실패:', error);
    }
  }
}

async function cancelPlanAhead(): Promise<void> {
  let scheduledIds: string[] = [];
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    scheduledIds = scheduled.map(req => req.identifier);
  } catch (error) {
    console.error('예약된 알림 조회 실패:', error);
  }
  const cancel = planAheadIdsToCancel(scheduledIds, []);
  if (cancel.length > 0) console.log(`내일 준비 알림 취소: ${cancel.join(', ')}`);
  await Promise.all(cancel.map(id => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}

async function scheduleOne(item: ScheduledPlanAheadNotification): Promise<void> {
  const when = item.fireAt.getTime() <= Date.now() ? new Date(Date.now() + 1000) : item.fireAt;
  await Notifications.scheduleNotificationAsync({
    identifier: item.id,
    content: {
      title: item.title,
      body: item.body,
      sound: true,
      data: { kind: 'plan-ahead', eveningDate: item.eveningDate, targetDate: item.targetDate },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: when,
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
    },
  });
}

function classifyIos(
  status: Notifications.IosAuthorizationStatus | undefined,
): PlanAheadIosAuthorization | undefined {
  switch (status) {
    case Notifications.IosAuthorizationStatus.PROVISIONAL:
      return 'provisional';
    case Notifications.IosAuthorizationStatus.AUTHORIZED:
      return 'authorized';
    case Notifications.IosAuthorizationStatus.EPHEMERAL:
      return 'ephemeral';
    case Notifications.IosAuthorizationStatus.DENIED:
      return 'denied';
    case Notifications.IosAuthorizationStatus.NOT_DETERMINED:
      return 'undetermined';
    default:
      return undefined;
  }
}

function fromExpo(current: Notifications.NotificationPermissionsStatus): OsNotificationPermission {
  return normalizeOsNotificationPermission({
    status: current.status,
    granted: current.granted,
    canAskAgain: current.canAskAgain,
    ios: classifyIos(current.ios?.status),
  });
}

/** Read only. Never shows the system permission dialog. */
async function readOsPermission(): Promise<OsNotificationPermission> {
  try {
    return fromExpo(await Notifications.getPermissionsAsync());
  } catch (error) {
    console.error('내일 준비 알림 권한 확인 실패:', error);
    return { status: 'denied', canAskAgain: false };
  }
}

/** Shows the system dialog. Provisional counts as granted. */
async function requestOsPermission(): Promise<OsNotificationPermission> {
  return fromExpo(await Notifications.requestPermissionsAsync());
}

export interface PlanAheadToggleState {
  /** Stored intent. Not the switch position. */
  preference: boolean;
  permission: OsNotificationPermission;
  /** Switch position: preference AND an OS grant (provisional counts). */
  show: boolean;
}

/**
 * Effective switch state. Reads the stored intent and the OS permission.
 * Does not request permission and does not schedule.
 */
export async function loadPlanAheadToggleState(): Promise<PlanAheadToggleState> {
  const [preference, permission] = await Promise.all([
    loadPlanAheadNotificationEnabled(),
    readOsPermission(),
  ]);
  return {
    preference,
    permission,
    show: planPlanAheadForeground(preference, permission).show,
  };
}

async function applySwitchPlan(plan: PlanAheadSwitchPlan): Promise<{ show: boolean }> {
  if (plan.preferenceWrite === 'on') await savePlanAheadNotificationEnabled(true);
  else if (plan.preferenceWrite === 'off') await savePlanAheadNotificationEnabled(false);
  // `sync` schedules only when intent is on and the OS has granted.
  // Otherwise it cancels plan-ahead reminders. It never prompts.
  if (plan.notifications !== 'unchanged') await syncPlanAheadNotifications();
  return { show: plan.show };
}

/**
 * Settings switch turned on from "not wanted".
 * Asks when the OS can still show a dialog, including a fresh install that
 * has never been asked. A grant stores wanted and turns the switch on.
 * A denial stores wanted and leaves the switch off. The settings line is
 * only the permanent denial. Already-blocked plus wanted does not come
 * through here: that tap opens settings and does not write the stored value.
 */
export async function turnPlanAheadOn(): Promise<{ show: boolean }> {
  const plan = planPlanAheadToggleOn(await readOsPermission());
  if (!plan.request) return applySwitchPlan(plan);
  let after: OsNotificationPermission;
  try {
    after = await requestOsPermission();
  } catch (error) {
    console.error('내일 준비 알림 권한 요청 실패:', error);
    return { show: false };
  }
  return applySwitchPlan(planPlanAheadToggleOnAfterAsk(after));
}

/** Settings switch turned off. Stores intent off and cancels the reminder. */
export async function turnPlanAheadOff(): Promise<void> {
  await applySwitchPlan(planPlanAheadToggleOff());
}

async function loadPromptedFromSync(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEYS.PLAN_AHEAD_PERMISSION_ASKED)) === 'true';
  } catch {
    return false;
  }
}

async function markPromptedFromSync(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.PLAN_AHEAD_PERMISSION_ASKED, 'true');
  } catch (error) {
    console.error('내일 준비 권한 요청 기록 실패:', error);
  }
}

/**
 * First seal of a future day. Asks once, then the caller schedules.
 * App start and foreground use `sync` and never ask.
 */
export async function promptPlanAheadForPlanning(): Promise<boolean> {
  return ensurePermission('plan');
}

async function ensurePermission(intent: 'sync' | 'plan'): Promise<boolean> {
  const permission = await readOsPermission();
  const alreadyAsked = intent === 'plan' ? await loadPromptedFromSync() : false;
  const decision = decidePlanAheadPermission(permission, intent, alreadyAsked);
  if (decision.action === 'schedule') return true;
  if (decision.action === 'skip') return false;
  // Record the ask only after the dialog returns. A kill while it is
  // showing leaves the flag unset, so the next seal can ask again.
  // A grant or a denial both count as answered. `sync` never reaches here.
  try {
    const granted = isPlanAheadOsGranted(await requestOsPermission());
    if (decision.markPrompted) await markPromptedFromSync();
    return granted;
  } catch (error) {
    console.error('내일 준비 알림 권한 요청 실패:', error);
    return false;
  }
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: '내일 준비',
      description: '내일 일정을 미리 정하라고 저녁에 알려 드려요',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
    });
  } catch (error) {
    console.warn('내일 준비 알림 채널 설정 실패:', error);
  }
}
