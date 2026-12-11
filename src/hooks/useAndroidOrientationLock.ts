/**
 * Android phones stay portrait, matching iPhone. Tablets keep rotation.
 *
 * The lock uses the full screen's shorter side (see androidShouldLockPortrait),
 * not the live window width, so a phone that is currently landscape still
 * locks. Layout tier keeps using the window width, so split view can change
 * columns without locking a tablet.
 *
 * expo-screen-orientation is a runtime lock. app.json stays "default", and
 * this release does not rewrite the Android manifest. The lock applies once
 * JS starts; the next native build autolinks the module.
 */

import { useEffect } from 'react';
import { Dimensions, Platform } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { androidShouldLockPortrait } from './layoutMetrics';

export function useAndroidOrientationLock(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    let cancelled = false;
    const apply = () => {
      if (cancelled) return;
      const screen = Dimensions.get('screen');
      const lock = androidShouldLockPortrait(screen.width, screen.height);
      const task = lock
        ? ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT)
        : ScreenOrientation.unlockAsync();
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
