import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getBottomChrome, getScrollEndPadding } from './safeArea';
import { getTabBarChrome } from '../hooks/layoutMetrics';

describe('Settings scroll end clears the floating tab bar', () => {
  it('ends the Settings list above the tab bar on Android and iOS', () => {
    for (const os of ['android', 'ios'] as const) {
      for (const inset of [0, 24, 34, 48]) {
        for (const tier of ['phoneSmall', 'phoneRegular', 'tablet'] as const) {
          const bar = getTabBarChrome(tier, inset, os);
          const end = getScrollEndPadding(getBottomChrome(bar.offset, 0));
          // The last row's bottom edge sits at least 16 above the bar's top.
          assert.ok(end - bar.offset >= 16, os + ' ' + inset + ' ' + tier);
          assert.ok(bar.offset >= bar.barHeight, os + ' ' + inset + ' ' + tier);
        }
      }
    }
    const profile = readFileSync(join(process.cwd(), 'src/screens/ProfileScreen.tsx'), 'utf8');
    assert.ok(profile.includes('paddingBottom: scrollEndPadding'));
  });
});
