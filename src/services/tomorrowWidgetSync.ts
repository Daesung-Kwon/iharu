/**
 * Writes the tomorrow-prep snapshot and asks the widget to reload.
 * Decisions live in utils/tomorrowWidget. This only reads storage and the bridge.
 * A dev launch arg (`-widgetPreview`, or `?preview=` on the widget URL) holds
 * the widget on that state until the next process, and only when __DEV__ is set.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { parsePlanAheadNotificationEnabled } from '../utils/planAheadNotification';
import { parsePlanSealed } from '../utils/planAhead';
import { KEYS } from './storageKeys';
import { writeTomorrowWidgetSnapshot } from '../../modules/tomorrow-widget';
import {
  buildTomorrowWidgetSnapshot,
  devWidgetClockFromLaunch,
  devWidgetPreviewFromLaunch,
  planTomorrowWidgetMirror,
  previewTomorrowWidgetSnapshot,
  serializeTomorrowWidgetSnapshot,
  type DevWidgetPreview,
  type TomorrowWidgetSnapshot,
} from '../utils/tomorrowWidget';

let queue: Promise<void> = Promise.resolve();
let last: TomorrowWidgetSnapshot | null = null;
let urlHold: TomorrowWidgetSnapshot | null = null;

async function readSnapshot(): Promise<TomorrowWidgetSnapshot> {
  const [sealsRaw, reminderRaw] = await Promise.all([
    AsyncStorage.getItem(KEYS.PLAN_SEALED),
    AsyncStorage.getItem(KEYS.PLAN_AHEAD_NOTIFICATION),
  ]);
  return buildTomorrowWidgetSnapshot({
    seals: parsePlanSealed(sealsRaw),
    reminderEnabled: parsePlanAheadNotificationEnabled(reminderRaw),
  });
}

function iosLaunchPreview(): TomorrowWidgetSnapshot | null {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return null;
  try {
    const { Platform, Settings } = require('react-native') as typeof import('react-native');
    if (Platform.OS !== 'ios') return null;
    const kind = devWidgetPreviewFromLaunch(Settings.get('widgetPreview'));
    if (!kind) return null;
    const clock = devWidgetClockFromLaunch(Settings.get('widgetTime'));
    return previewTomorrowWidgetSnapshot(kind, new Date(), clock);
  } catch {
    return null;
  }
}

async function writeSnapshot(snapshot: TomorrowWidgetSnapshot): Promise<void> {
  await writeTomorrowWidgetSnapshot(serializeTomorrowWidgetSnapshot(snapshot));
}

async function run(flags?: { restored?: boolean; reset?: boolean }): Promise<void> {
  const held = (typeof __DEV__ !== 'undefined' && __DEV__) ? (urlHold ?? iosLaunchPreview()) : null;
  if (held) {
    last = held;
    await writeSnapshot(held);
    return;
  }
  const next = await readSnapshot();
  const plan = planTomorrowWidgetMirror({
    previous: last,
    next,
    restored: flags?.restored,
    reset: flags?.reset,
  });
  if (!plan.write) return;
  last = next;
  await writeSnapshot(next);
}

/** Read seals and the reminder, then reload the widget when the line can change. */
export function syncTomorrowWidget(flags?: { restored?: boolean; reset?: boolean }): Promise<void> {
  const job = queue.then(() => run(flags));
  queue = job.catch(error => {
    console.error('내일 준비 위젯 동기화 실패:', error);
  });
  return job;
}

/** Dev-only. Holds the widget on one of the four states for this process. */
export async function applyDevWidgetPreview(
  kind: DevWidgetPreview,
  clock?: { hour: number; minute: number } | null,
): Promise<void> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  const snapshot = previewTomorrowWidgetSnapshot(kind, new Date(), clock);
  urlHold = snapshot;
  last = snapshot;
  await writeSnapshot(snapshot);
}
