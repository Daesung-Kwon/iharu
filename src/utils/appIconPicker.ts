/**
 * Settings app-icon picker helpers. Pure so node tests can cover tap
 * planning without loading React Native.
 */

import {
  APP_ICON_OPTIONS,
  type AppIconChangeResult,
  type AppIconId,
} from '../services/appIconService';

export const APP_ICON_PREVIEW_SIZE = 72;
export const APP_ICON_ACTIVE_BORDER = '#0F1419';

export function planAppIconTap(current: AppIconId, tapped: AppIconId): 'noop' | 'switch' {
  return current === tapped ? 'noop' : 'switch';
}

export function appIconOption(id: AppIconId) {
  return APP_ICON_OPTIONS.find(option => option.id === id) ?? APP_ICON_OPTIONS[0];
}

export function appIconPickerMessage(result: AppIconChangeResult): string | null {
  if (result.ok) return null;
  return result.message;
}

export function nextAppIconAfterTap(current: AppIconId, result: AppIconChangeResult): AppIconId {
  return result.ok ? result.id : current;
}
