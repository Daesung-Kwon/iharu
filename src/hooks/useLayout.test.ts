import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  androidShouldLockPortrait,
  computeTabBarOffset,
  contentColumnStyle,
  CONTENT_COLUMN_MAX_WIDTH,
  getClayShadow,
  getLayoutMetrics,
  getLayoutTier,
  getTabBarChrome,
  isTabletWindow,
  MIN_TOUCH_TARGET,
  tabBarMaxWidth,
  TAB_BAR_HEIGHT,
  TAB_BAR_HEIGHT_SMALL,
  TAB_BAR_HIT_SLOP,
  TAB_BAR_MAX_WIDTH,
  TAB_ICON_PILL,
  TABLET_MIN_WINDOW_WIDTH,
  TOAST_CHROME_GAP,
} from './layoutMetrics';

describe('getLayoutTier', () => {
  it('iPhone SE 375x667 portrait is phoneSmall', () => {
    assert.equal(getLayoutTier(375, 667), 'phoneSmall');
  });

  it('SE landscape width is a tablet window (phones are portrait-locked)', () => {
    assert.equal(getLayoutTier(667, 375), 'tablet');
  });

  it('iPhone 13 mini 375x812 is phoneRegular despite SE width', () => {
    assert.equal(getLayoutTier(375, 812), 'phoneRegular');
  });

  it('iPhone 17 402x874 portrait is phoneRegular', () => {
    assert.equal(getLayoutTier(402, 874), 'phoneRegular');
  });

  it('iPad Air 11 820x1180 is tablet in both orientations', () => {
    assert.equal(getLayoutTier(820, 1180), 'tablet');
    assert.equal(getLayoutTier(1180, 820), 'tablet');
  });

  it('classifies by window width, including mini, split view, and ~740dp tablets', () => {
    assert.equal(TABLET_MIN_WINDOW_WIDTH, 560);
    assert.equal(isTabletWindow(559), false);
    assert.equal(isTabletWindow(560), true);
    // iPad mini landscape half-pane (~567) and iPad Air 11 half (~590).
    assert.equal(getLayoutTier(567, 744), 'tablet');
    assert.equal(getLayoutTier(590, 820), 'tablet');
    // iPad mini portrait. The old 768 short-side rule called this a phone.
    assert.equal(getLayoutTier(744, 1133), 'tablet');
    assert.equal(getLayoutTier(743, 1133), 'tablet');
    // Small Android tablet window (~740dp), including the landscape case
    // whose height is 740 and whose width is still wide.
    assert.equal(getLayoutTier(740, 1200), 'tablet');
    assert.equal(getLayoutTier(1280, 740), 'tablet');
    // A 1/3 pane stays a phone column.
    assert.equal(getLayoutTier(414, 820), 'phoneRegular');
    assert.equal(getLayoutTier(559, 1024), 'phoneRegular');
    assert.equal(getLayoutTier(TABLET_MIN_WINDOW_WIDTH, 900), 'tablet');
  });
});

describe('android portrait lock', () => {
  it('locks a phone even when the current window is landscape', () => {
    assert.equal(androidShouldLockPortrait(412, 915), true);
    assert.equal(androidShouldLockPortrait(915, 412), true);
    assert.equal(androidShouldLockPortrait(360, 800), true);
  });

  it('leaves a tablet free, including a ~740dp window', () => {
    assert.equal(androidShouldLockPortrait(800, 1280), false);
    assert.equal(androidShouldLockPortrait(1280, 800), false);
    assert.equal(androidShouldLockPortrait(740, 1200), false);
    assert.equal(androidShouldLockPortrait(1280, 740), false);
  });

  it('treats a non-numeric size as a phone', () => {
    assert.equal(androidShouldLockPortrait(Number.NaN, 800), true);
  });
});

describe('wide-screen column and tab bar', () => {
  it('keeps phone rows full width and centers a tablet column', () => {
    assert.equal(contentColumnStyle(402), null);
    assert.equal(contentColumnStyle(559), null);
    const column = contentColumnStyle(1180);
    assert.deepEqual(column, {
      maxWidth: CONTENT_COLUMN_MAX_WIDTH,
      width: '100%',
      alignSelf: 'center',
    });
    assert.equal(CONTENT_COLUMN_MAX_WIDTH, 720);
  });

  it('caps the tablet tab bar and leaves phones full width', () => {
    assert.equal(tabBarMaxWidth('phoneSmall'), undefined);
    assert.equal(tabBarMaxWidth('phoneRegular'), undefined);
    assert.equal(tabBarMaxWidth('tablet'), TAB_BAR_MAX_WIDTH);
    assert.equal(TAB_BAR_MAX_WIDTH, 560);
  });
});

describe('getLayoutMetrics', () => {
  it('iPhone SE 375x667: tightest tokens, two activity columns, single date UI', () => {
    const layout = getLayoutMetrics(375, 667);
    assert.equal(layout.tier, 'phoneSmall');
    assert.equal(layout.isPhone, true);
    assert.equal(layout.isSmallPhone, true);
    assert.equal(layout.showDatePicker, false);
    assert.equal(layout.isCompact, true);
    assert.equal(layout.isLandscape, false);
    assert.equal(layout.space, 12);
    assert.equal(layout.titleSize, 20);
    assert.equal(layout.cardPad, 12);
    assert.equal(layout.cardRadius, 16);
    assert.equal(layout.tabBarHeight, TAB_BAR_HEIGHT_SMALL);
    assert.equal(layout.activityColumns, 2);
  });

  it('iPhone 13 mini 375x812 keeps regular phone tokens', () => {
    const layout = getLayoutMetrics(375, 812);
    assert.equal(layout.tier, 'phoneRegular');
    assert.equal(layout.isSmallPhone, false);
    assert.equal(layout.showDatePicker, false);
    assert.equal(layout.space, 16);
    assert.equal(layout.titleSize, 22);
    assert.equal(layout.cardPad, 14);
    assert.equal(layout.cardRadius, 18);
    assert.equal(layout.tabBarHeight, TAB_BAR_HEIGHT);
    assert.equal(layout.dateCardWidth, 64);
    assert.equal(layout.activityColumns, 2);
  });

  it('iPhone 17 402x874 matches mini tokens', () => {
    const layout = getLayoutMetrics(402, 874);
    assert.equal(layout.tier, 'phoneRegular');
    assert.equal(layout.space, 16);
    assert.equal(layout.titleSize, 22);
    assert.equal(layout.activityColumns, 2);
  });

  it('iPad Air 11 820x1180 keeps tablet tokens and the date picker', () => {
    const layout = getLayoutMetrics(820, 1180);
    assert.equal(layout.tier, 'tablet');
    assert.equal(layout.isPhone, false);
    assert.equal(layout.showDatePicker, true);
    assert.equal(layout.isCompact, false);
    assert.equal(layout.space, 32);
    assert.equal(layout.titleSize, 28);
    assert.equal(layout.cardPad, 24);
    assert.equal(layout.cardRadius, 24);
    assert.equal(layout.dateCardWidth, 80);
    assert.equal(layout.tabBarHeight, TAB_BAR_HEIGHT);
    assert.equal(layout.activityColumns, 4);
  });

  it('iPad Air 11 landscape 1180x820 uses six activity columns', () => {
    const layout = getLayoutMetrics(1180, 820);
    assert.equal(layout.tier, 'tablet');
    assert.equal(layout.isLandscape, true);
    assert.equal(layout.activityColumns, 6);
  });

  it('a 667pt-wide window is tablet (phones are not left in landscape)', () => {
    const layout = getLayoutMetrics(667, 375);
    assert.equal(layout.tier, 'tablet');
    assert.equal(layout.isLandscape, true);
    assert.equal(layout.isCompact, false);
  });

  it('keeps a 560pt-wide window on the tablet tokens', () => {
    const layout = getLayoutMetrics(TABLET_MIN_WINDOW_WIDTH, 900);
    assert.equal(layout.tier, 'tablet');
    assert.equal(layout.isCompact, false);
    assert.equal(layout.space, 32);
    assert.equal(layout.showDatePicker, true);
  });

  it('uses six activity columns on regular landscape', () => {
    const layout = getLayoutMetrics(1024, 768);
    assert.equal(layout.isCompact, false);
    assert.equal(layout.isLandscape, true);
    assert.equal(layout.activityColumns, 6);
  });

  it('treats a 559pt window as a phone and 560pt as a tablet', () => {
    const phone = getLayoutMetrics(559, 1024);
    const tablet = getLayoutMetrics(560, 1024);
    assert.equal(phone.isCompact, true);
    assert.equal(phone.tier, 'phoneRegular');
    assert.equal(phone.activityColumns, 2);
    assert.equal(tablet.isCompact, false);
    assert.equal(tablet.tier, 'tablet');
    // 560pt fits three 140pt cards, not four. iPad mini portrait still fits four.
    assert.equal(tablet.activityColumns, 3);
    assert.equal(getLayoutMetrics(744, 1133).activityColumns, 4);
  });

  it('a wide short window uses tablet tokens (width, not the short side)', () => {
    const layout = getLayoutMetrics(844, 390);
    assert.equal(layout.isCompact, false);
    assert.equal(layout.tier, 'tablet');
    assert.equal(layout.isLandscape, true);
    assert.equal(layout.space, 32);
    assert.equal(layout.showDatePicker, true);
  });

  it('does not claim six columns when 140px cards cannot fit', () => {
    const layout = getLayoutMetrics(800, 768);
    assert.equal(layout.isCompact, false);
    assert.equal(layout.isLandscape, true);
    assert.equal(layout.activityColumns, 4);
  });

  it('uses a quieter clay shadow on compact layouts', () => {
    const compact = getClayShadow(true);
    const regular = getClayShadow(false);
    assert.equal(compact.shadowOpacity, 0.08);
    assert.equal(compact.elevation, 3);
    assert.equal(regular.shadowOpacity, 0.15);
    assert.equal(regular.elevation, 5);
  });
});

describe('getTabBarChrome', () => {
  it('SE (home button, inset 0): 60pt bar, 8pt floor, 48pt buttons', () => {
    const chrome = getTabBarChrome('phoneSmall', 0, 'ios');
    assert.equal(chrome.barHeight, TAB_BAR_HEIGHT_SMALL);
    assert.equal(chrome.paddingBottom, 8);
    assert.equal(chrome.pillMarginBottom, 8);
    assert.equal(chrome.pillMarginHorizontal, 8);
    assert.equal(chrome.buttonMinHeight, 48);
    assert.equal(chrome.buttonMinWidth, MIN_TOUCH_TARGET);
    assert.equal(chrome.offset, TAB_BAR_HEIGHT_SMALL + 8);
    // Items sit in the same band as the pill.
    assert.equal(chrome.barHeight - chrome.paddingBottom, chrome.barHeight - chrome.pillMarginBottom);
    assert.ok(chrome.buttonMinHeight >= 44);
    assert.ok(chrome.buttonMinHeight <= chrome.barHeight - chrome.paddingBottom);
  });

  it('regular home-button iPhone (e.g. 8 Plus) also uses the 8pt floor', () => {
    const chrome = getTabBarChrome('phoneRegular', 0, 'ios');
    assert.equal(chrome.barHeight, TAB_BAR_HEIGHT);
    assert.equal(chrome.offset, TAB_BAR_HEIGHT + 8);
  });

  it('notched phones (mini / 17) keep the previous geometry', () => {
    const chrome = getTabBarChrome('phoneRegular', 34, 'ios');
    assert.equal(chrome.barHeight, TAB_BAR_HEIGHT + 26);
    assert.equal(chrome.paddingBottom, 34);
    assert.equal(chrome.pillMarginBottom, 34);
    assert.equal(chrome.buttonMinHeight, 56);
    assert.equal(chrome.offset, TAB_BAR_HEIGHT + 34);
  });

  it('iPad keeps wider pill margins and its home-indicator inset', () => {
    const chrome = getTabBarChrome('tablet', 20, 'ios');
    assert.equal(chrome.pillMarginHorizontal, 16);
    assert.equal(chrome.offset, TAB_BAR_HEIGHT + 20);
  });

  it('Android keeps its 16pt floor plus 8', () => {
    assert.equal(getTabBarChrome('phoneRegular', 0, 'android').offset, TAB_BAR_HEIGHT + 16 + 8);
    assert.equal(getTabBarChrome('phoneSmall', 0, 'android').offset, TAB_BAR_HEIGHT_SMALL + 16 + 8);
  });

  it('computeTabBarOffset delegates to the chrome (default tier phoneRegular)', () => {
    assert.equal(computeTabBarOffset(34, 'ios'), TAB_BAR_HEIGHT + 34);
    assert.equal(computeTabBarOffset(0, 'ios', 'phoneSmall'), TAB_BAR_HEIGHT_SMALL + 8);
  });

  it('320pt SE: each tab pressable is at least 44×44 and 2-glyph labels fit', () => {
    const chrome = getTabBarChrome('phoneSmall', 0, 'ios');
    const slot = 320 / 4;
    // UIKit icon column is 31pt; the button floor must lift that to 44.
    const pressableWidth = Math.max(31, chrome.buttonMinWidth);
    const pressableHeight = chrome.buttonMinHeight;
    assert.ok(pressableWidth >= MIN_TOUCH_TARGET);
    assert.ok(pressableHeight >= MIN_TOUCH_TARGET);
    assert.ok(pressableWidth <= slot);

    const touchWidth = pressableWidth + TAB_BAR_HIT_SLOP.left + TAB_BAR_HIT_SLOP.right;
    const touchHeight = pressableHeight + TAB_BAR_HIT_SLOP.top + TAB_BAR_HIT_SLOP.bottom;
    assert.ok(touchWidth >= TAB_ICON_PILL.width);
    assert.ok(touchWidth <= slot, `touch width ${touchWidth} crosses the ${slot}pt slot`);
    assert.ok(touchHeight >= MIN_TOUCH_TARGET);

    // Two Korean glyphs. 11pt labels are inside this 12pt (about 16pt each) budget.
    const labelWidth = 16 * 2;
    assert.ok(labelWidth <= pressableWidth);
    assert.ok(labelWidth <= slot);
    assert.ok(TAB_ICON_PILL.width <= slot);

    // Icon slot 28 + label margin 4 + ~16pt line, inside the 60 − 8 content band.
    const contentHeight = chrome.barHeight - chrome.paddingBottom;
    assert.ok(28 + 4 + 16 <= contentHeight);
    assert.ok(TAB_ICON_PILL.height <= contentHeight);
  });
});

describe('WeekStrip day touch targets (phones)', () => {
  // Phone WeekStrip lives in the Today header card: screen width minus the
  // screen padding (space) and the card padding (cardPad) on both sides,
  // split into 7 day columns. Each column must stay >= 44pt wide.
  const dayColumnWidth = (width: number, height: number) => {
    const { space, cardPad } = getLayoutMetrics(width, height);
    return (width - 2 * space - 2 * cardPad) / 7;
  };

  it('uses the HIG 44pt minimum', () => {
    assert.equal(MIN_TOUCH_TARGET, 44);
  });

  for (const [label, w, h] of [
    ['iPhone SE 375x667', 375, 667],
    ['iPhone 13 mini 375x812', 375, 812],
    ['iPhone 17 402x874', 402, 874],
    ['small Android 360x640', 360, 640],
  ] as const) {
    it(`${label} day columns are at least 44pt wide`, () => {
      assert.ok(
        dayColumnWidth(w, h) >= MIN_TOUCH_TARGET,
        `${dayColumnWidth(w, h).toFixed(1)}pt < ${MIN_TOUCH_TARGET}pt`,
      );
    });
  }
});
