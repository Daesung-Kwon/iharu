/**
 * Android phones stay portrait, matching iPhone. Tablets keep rotation.
 *
 * The lock uses the full screen's shorter side (see androidShouldLockPortrait),
 * not the live window width, so a phone that is currently landscape still
 * locks. Layout tier keeps using the window width, so split view can change
 * columns without locking a tablet.
 *
 * expo-screen-orientation is loaded only when the effect runs, and only if
 * the native module is actually in the binary. A JS-only update on an older
 * build skips the lock instead of crashing at startup. app.json stays
 * "default", and this release does not rewrite the Android manifest.
 */

import { useEffect } from 'react';
import { Dimensions, Platform } from 'react-native';
import type * as ScreenOrientation from 'expo-screen-orientation';
import { androidShouldLockPortrait } from './layoutMetrics';

function loadScreenOrientation(): typeof ScreenOrientation | null {
  try {
    const core = require('expo-modules-core') as {
      requireOptionalNativeModule?: (name: string) => unknown;
    };
    if (core.requireOptionalNativeModule?.('ExpoScreenOrientation') == null) return null;
    return require('expo-screen-orientation') as typeof ScreenOrientation;
  } catch {
    return null;
  }
}

export function useAndroidOrientationLock(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const api = loadScreenOrientation();
    if (!api) return undefined;
    let cancelled = false;
    const apply = () => {
      if (cancelled) return;
      const screen = Dimensions.get('screen');
      const lock = androidShouldLockPortrait(screen.width, screen.height);
      const task = lock
        ? api.lockAsync(api.OrientationLock.PORTRAIT)
        : api.unlockAsync();
      task.catch(() => {});
    };
    apply();
    const subscription = Dimensions.addEventListener('change', apply);
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);
}
