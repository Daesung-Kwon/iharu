/**
 * Forwards tab URLs and proof launch args into the same queue.
 * `-initialTab`, `-openSheet`, and `-suppressWeeklyResult` are already in
 * NSUserDefaults' argument domain; React Native's SettingsManager (in the
 * installed binary) publishes that dictionary to JS. Absent args do nothing.
 */

import { Linking, Platform, Settings } from 'react-native';
import {
  devPreviewFromUrl,
  devWidgetClockFromLaunch,
  devWidgetPreviewFromLaunch,
} from '../utils/tomorrowWidget';
import {
  isTomorrowSheetLaunchValue,
  isTomorrowSheetUrl,
  queueTomorrowSheet,
} from './tomorrowLink';
import {
  flushQueuedTab,
  INITIAL_TAB_SETTING,
  OPEN_SHEET_SETTING,
  queueTabFromLaunchValue,
  queueTabFromUrl,
  sheetFromLaunchValue,
  SUPPRESS_WEEKLY_RESULT_SETTING,
  suppressWeeklyResultFromLaunchValue,
  tabFromLaunchValue,
  type ProofSheet,
  type TabLinkNavigation,
  type TabTarget,
} from './tabLink';

function readLaunchSetting(key: string): unknown {
  if (Platform.OS !== 'ios') return null;
  try {
    return Settings.get(key);
  } catch {
    return null;
  }
}

/** Tab requested by `-initialTab`. Null when the arg is absent (Today stays the default). */
export function readLaunchTab(): TabTarget | null {
  return tabFromLaunchValue(readLaunchSetting(INITIAL_TAB_SETTING));
}

/** Sheet requested by `-openSheet`. Null when the arg is absent. */
export function readLaunchSheet(): ProofSheet | null {
  return sheetFromLaunchValue(readLaunchSetting(OPEN_SHEET_SETTING));
}

/**
 * True only for this process when `-suppressWeeklyResult 1` was passed.
 * Does not mark results seen and does not change the next launch.
 */
export function readSuppressWeeklyResult(): boolean {
  return suppressWeeklyResultFromLaunchValue(readLaunchSetting(SUPPRESS_WEEKLY_RESULT_SETTING));
}

function noteDevWidgetPreview(kind: string, clock: { hour: number; minute: number } | null): void {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  void import('../services/tomorrowWidgetSync')
    .then(mod => mod.applyDevWidgetPreview(kind as 'sealed' | 'reminder' | 'off' | 'empty', clock))
    .catch(() => {});
}

export function bindTabDeepLinks(navigation: TabLinkNavigation): () => void {
  const handle = (url: string | null) => {
    if (isTomorrowSheetUrl(url)) {
      queueTomorrowSheet();
      queueTabFromLaunchValue('today');
      if (__DEV__) {
        const preview = devPreviewFromUrl(url);
        if (preview) noteDevWidgetPreview(preview.kind, preview.clock);
      }
    } else {
      queueTabFromUrl(url);
    }
    flushQueuedTab(navigation);
  };

  // A settings sheet selects Settings. The tomorrow sheet selects Today,
  // including a cold start from the widget (`iharu://tomorrow` or `-openSheet tomorrow`).
  const openSheet = readLaunchSetting(OPEN_SHEET_SETTING);
  if (isTomorrowSheetLaunchValue(openSheet)) {
    queueTomorrowSheet();
    queueTabFromLaunchValue('today');
  } else {
    const sheet = sheetFromLaunchValue(openSheet);
    queueTabFromLaunchValue(sheet ? 'settings' : readLaunchSetting(INITIAL_TAB_SETTING));
  }
  if (__DEV__) {
    const preview = devWidgetPreviewFromLaunch(readLaunchSetting('widgetPreview'));
    if (preview) noteDevWidgetPreview(preview, devWidgetClockFromLaunch(readLaunchSetting('widgetTime')));
  }
  flushQueuedTab(navigation);

  Linking.getInitialURL().then(handle).catch(() => {});
  const sub = Linking.addEventListener('url', ({ url }) => handle(url));
  return () => sub.remove();
}

export { flushQueuedTab };
