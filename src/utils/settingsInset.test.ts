import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getBottomChrome, getScrollEndPadding } from './safeArea';
import { getTabBarChrome } from '../hooks/layoutMetrics';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('Settings scroll end clears the floating tab bar', () => {
  it('Settings scroll padding clears the tab bar top the navigator actually draws', () => {
    // Wiring: Settings scroll content ends with useLayout().scrollEndPadding ...
    const profile = read('src/screens/ProfileScreen.tsx');
    assert.match(
      profile,
      /contentContainerStyle=\{\[\s*styles\.content,\s*\{ padding: space, paddingBottom: scrollEndPadding \},\s*contentColumnStyle\(width\),?\s*\]\}/,
    );
    // ... which is bottomChrome + SCROLL_END_GAP with no ad above the bar.
    const layout = read('src/hooks/useLayout.ts');
    assert.ok(layout.includes('const adHeight = 0;'));
    assert.ok(layout.includes('const bottomChrome = getBottomChrome(tabBarChrome.offset, adHeight);'));
    assert.ok(layout.includes('const scrollEndPadding = getScrollEndPadding(bottomChrome);'));

    // The tab bar floats: its wrapper is pinned to the screen bottom and the bar
    // is tabBarChrome.barHeight tall, so the bar's top edge sits barHeight above
    // the screen bottom. Its background fills the bar (absoluteFill) with only a
    // bottom margin, so the visible pill does not rise above barHeight.
    const nav = read('src/navigation/MainTabNavigator.tsx');
    assert.match(nav, /bottomStack: \{\s*position: 'absolute',\s*left: 0,\s*right: 0,\s*bottom: 0,/);
    assert.ok(nav.includes('height: tabBarChrome.barHeight'));
    // v1.3 docked bar: same pinned wrapper; on tablets it also carries the bar colour.
    assert.match(nav, /style=\{\[tabBarStyles\.bottomStack[^\]]*\]\}\s*pointerEvents="box-none"/);
    assert.ok(profile.includes('columnMaxWidth={contentColumnStyle(width)?.maxWidth}'));

    for (const os of ['android', 'ios'] as const) {
      for (const inset of [0, 24, 34, 48]) {
        for (const tier of ['phoneSmall', 'phoneRegular', 'tablet'] as const) {
          const bar = getTabBarChrome(tier, inset, os);
          const settingsPaddingBottom = getScrollEndPadding(getBottomChrome(bar.offset, 0));
          const tabBarTop = bar.barHeight;
          const gap = settingsPaddingBottom - tabBarTop;
          assert.ok(gap >= 16, os + ' inset ' + inset + ' ' + tier + ': gap ' + gap);
        }
      }
    }
  });
});
