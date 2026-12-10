/**
 * Dev-only ways to reach 1.2.1 UI states without moving the clock.
 *
 * iOS simulator (dev client), same argument domain as `-initialTab`:
 *   xcrun simctl launch booted com.dailyschedule.app -iharuSurface link
 *   xcrun simctl launch booted com.dailyschedule.app -iharuSurface card
 *   xcrun simctl launch booted com.dailyschedule.app -iharuSurface line
 *   xcrun simctl launch booted com.dailyschedule.app -iharuLedger empty
 *   xcrun simctl launch booted com.dailyschedule.app -iharuLedger zero
 *   xcrun simctl launch booted com.dailyschedule.app -iharuSheet empty -iharuOpen 1
 *   xcrun simctl launch booted com.dailyschedule.app -iharuSheet over-cap -iharuOpen 1
 *   xcrun simctl launch booted com.dailyschedule.app -iharuSheet sealed-read -iharuOpen 1
 *   xcrun simctl launch booted com.dailyschedule.app -iharuSheet time
 *   xcrun simctl launch booted com.dailyschedule.app -iharuToast 1
 *
 * URL, iOS and Android:
 *   iharu://ui?surface=link
 *   iharu://ui?sheet=over-cap&open=1
 *   iharu://ui?sheet=time
 *   iharu://ui?toast=1
 *
 * Debugger, either platform:
 *   __iharuUi.setSurface('link' | 'card' | 'line' | 'live')
 *   __iharuUi.setLedger('empty' | 'zero' | 'live')
 *   __iharuUi.setSheet('empty' | 'over-cap' | 'sealed-read' | 'live')
 *   __iharuUi.openTomorrow()
 *   __iharuUi.openTimeMode()
 *   __iharuUi.showDateToast()
 */
import { Linking, Platform, Settings } from 'react-native';
import { requestPlanDateChangedToast } from '../utils/planDateToast';
import {
  applyUiPreviewPatch,
  emitUiEvent,
  parseUiPreviewParams,
  requestPreviewTimeMode,
  setUiPreview,
  type UiLedgerPreview,
  type UiSheetPreview,
  type UiSurfacePreview,
} from '../utils/uiPreview';

function readLaunchSetting(key: string): string | undefined {
  if (Platform.OS !== 'ios') return undefined;
  try {
    const value = Settings.get(key);
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

function applyUrl(url: string | null): void {
  if (!url || !url.startsWith('iharu://ui')) return;
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
  const params: Record<string, string | undefined> = {};
  for (const part of query.split('&')) {
    if (!part) continue;
    const [key, value = ''] = part.split('=');
    params[decodeURIComponent(key)] = decodeURIComponent(value);
  }
  const patch = parseUiPreviewParams(params);
  applyUiPreviewPatch(patch);
  if (patch.toast) requestPlanDateChangedToast();
}

export type IharuDevHooks = {
  setSurface: (surface: UiSurfacePreview) => void;
  setLedger: (ledger: UiLedgerPreview) => void;
  setSheet: (sheet: UiSheetPreview) => void;
  openTomorrow: () => void;
  openTimeMode: () => void;
  showDateToast: () => void;
};

export function bindUiPreview(): () => void {
  if (!__DEV__) return () => {};
  const hooks: IharuDevHooks = {
    setSurface: surface => setUiPreview({ surface }),
    setLedger: ledger => setUiPreview({ ledger }),
    setSheet: sheet => setUiPreview({ sheet }),
    openTomorrow: () => emitUiEvent('open-tomorrow'),
    openTimeMode: () => requestPreviewTimeMode(),
    showDateToast: () => requestPlanDateChangedToast(),
  };
  (globalThis as { __iharuUi?: IharuDevHooks }).__iharuUi = hooks;

  applyUiPreviewPatch(parseUiPreviewParams({
    surface: readLaunchSetting('iharuSurface'),
    ledger: readLaunchSetting('iharuLedger'),
    sheet: readLaunchSetting('iharuSheet'),
    open: readLaunchSetting('iharuOpen'),
    time: readLaunchSetting('iharuTime'),
    toast: readLaunchSetting('iharuToast'),
  }));
  if (readLaunchSetting('iharuToast') === '1') requestPlanDateChangedToast();

  Linking.getInitialURL().then(applyUrl).catch(() => {});
  const sub = Linking.addEventListener('url', ({ url }) => applyUrl(url));
  return () => sub.remove();
}
