/**
 * Pure layout tokens so phone vs tablet math can be tested without RN.
 */

export const TAB_BAR_HEIGHT = 68;
/** Shorter floating tab bar for SE-class phones (667pt tall). */
export const TAB_BAR_HEIGHT_SMALL = 60;
/**
 * Phones whose long side is below this are "phoneSmall" (iPhone SE 2/3: 667pt).
 * Long side, not current height, so SE landscape stays in the same tier.
 */
export const SMALL_PHONE_MAX_LONG_SIDE = 700;
export const AD_BANNER_HEIGHT = 60;
/** Gap between the toast and whatever bottom chrome (ad / tab bar) is showing. */
export const TOAST_CHROME_GAP = 12;
export const ACTIVITY_CARD_MIN_WIDTH = 140;
/** Apple HIG minimum touch target (pt). */
export const MIN_TOUCH_TARGET = 44;
/**
 * Visual capsule behind the selected tab icon.
 * Wider than react-navigation's 31×28 UIKit icon slot; the slot does not
 * contribute that width to the pressable, so the button sets its own minimum.
 * 52pt is the soft pill and still fits a 320pt bar (four tabs × 80pt).
 */
export const TAB_ICON_PILL = { width: 52, height: 30 } as const;
/**
 * Touch padding around each tab. Horizontal slop covers the visual pill
 * when the pressable is only the 44pt minimum: (52 - 44) / 2 = 4.
 * 44 + 6 + 6 = 56, which is still inside an 80pt slot on a 320pt-wide SE.
 */
const TAB_HIT_SLOP_X = Math.max(0, Math.ceil((TAB_ICON_PILL.width - MIN_TOUCH_TARGET) / 2));
export const TAB_BAR_HIT_SLOP = {
  top: 4,
  bottom: 4,
  left: TAB_HIT_SLOP_X,
  right: TAB_HIT_SLOP_X,
} as const;

/**
 * Tablet layout when the window is at least this wide.
 *
 * Width, not the shorter side. The old rule (shorter side >= 768) called
 * these phones:
 * - iPad mini portrait (744pt)
 * - an iPad split pane around half of an 11" or mini landscape window
 *   (~567–590pt)
 * - a small Android tablet whose window is about 740dp
 *
 * 560 sits under those widths and above a phone in portrait (about 430pt
 * or less). A 1/3 iPad pane (~320–414pt) stays a phone column. Phones are
 * portrait-only, so a landscape phone's wide window is not a layout the
 * device is allowed to keep.
 */
export const TABLET_MIN_WINDOW_WIDTH = 560;

/** Centered column for list rows and settings, so a switch stays near its label. */
export const CONTENT_COLUMN_MAX_WIDTH = 720;

/**
 * Floating tab bar on a tablet. Four tabs stay in reach instead of
 * spreading across the full window.
 */
export const TAB_BAR_MAX_WIDTH = 560;

export function isTabletWindow(width: number): boolean {
  return Number.isFinite(width) && width >= TABLET_MIN_WINDOW_WIDTH;
}

/**
 * Android phones lock to portrait. The shorter side of the full screen is
 * the width that device has in portrait, so a phone that is currently
 * sideways still locks. Tablets stay free to rotate. Split-view layout
 * uses the live window width (`isTabletWindow`), not this check.
 */
export function androidShouldLockPortrait(screenWidth: number, screenHeight: number): boolean {
  const width = Number.isFinite(screenWidth) ? screenWidth : 0;
  const height = Number.isFinite(screenHeight) ? screenHeight : 0;
  return !isTabletWindow(Math.min(width, height));
}

/** `null` on a narrow window, where the column is already the screen. */
export function contentColumnStyle(windowWidth: number): {
  maxWidth: number;
  width: '100%';
  alignSelf: 'center';
} | null {
  if (!isTabletWindow(windowWidth)) return null;
  return {
    maxWidth: CONTENT_COLUMN_MAX_WIDTH,
    width: '100%',
    alignSelf: 'center',
  };
}

/** Undefined on phones, so the bar keeps the full window width. */
export function tabBarMaxWidth(tier: LayoutTier): number | undefined {
  return tier === 'tablet' ? TAB_BAR_MAX_WIDTH : undefined;
}

/**
 * - phoneSmall: SE 2/3 (375x667) — tightest tokens, single-row header.
 * - phoneRegular: mini / standard / Pro Max phones (375x812, 402x874, ...).
 * - tablet: window width >= TABLET_MIN_WINDOW_WIDTH.
 */
export type LayoutTier = 'phoneSmall' | 'phoneRegular' | 'tablet';

export function getLayoutTier(width: number, height: number): LayoutTier {
  if (isTabletWindow(width)) return 'tablet';
  const longSide = Math.max(width, height);
  if (!Number.isFinite(longSide) || longSide < SMALL_PHONE_MAX_LONG_SIDE) return 'phoneSmall';
  return 'phoneRegular';
}

type TierTokens = {
  space: number;
  titleSize: number;
  cardPad: number;
  cardRadius: number;
  tabBarHeight: number;
  dateCardWidth: number;
};

const TIER_TOKENS: Record<LayoutTier, TierTokens> = {
  phoneSmall: {
    space: 12,
    titleSize: 20,
    cardPad: 12,
    cardRadius: 16,
    tabBarHeight: TAB_BAR_HEIGHT_SMALL,
    dateCardWidth: 64,
  },
  phoneRegular: {
    space: 16,
    titleSize: 22,
    cardPad: 14,
    cardRadius: 18,
    tabBarHeight: TAB_BAR_HEIGHT,
    dateCardWidth: 64,
  },
  tablet: {
    space: 32,
    titleSize: 28,
    cardPad: 24,
    cardRadius: 24,
    tabBarHeight: TAB_BAR_HEIGHT,
    dateCardWidth: 80,
  },
};

export type LayoutMetrics = {
  width: number;
  height: number;
  tier: LayoutTier;
  /** Any phone (phoneSmall or phoneRegular). */
  isPhone: boolean;
  /** SE-class phone: compress chrome so the current activity fits above the fold. */
  isSmallPhone: boolean;
  /**
   * Phones show one date UI (WeekStrip with day numbers + week arrows);
   * tablets keep the horizontal date picker plus the week summary.
   */
  showDatePicker: boolean;
  isCompact: boolean;
  isLandscape: boolean;
  space: number;
  titleSize: number;
  activityColumns: number;
  tabBarHeight: number;
  dateCardWidth: number;
  cardPad: number;
  cardRadius: number;
};

/** Clay card shadow: one step quieter on phone so lists scroll shorter. */
export function getClayShadow(isCompact: boolean) {
  return {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: isCompact ? 2 : 4 },
    shadowOpacity: isCompact ? 0.08 : 0.15,
    shadowRadius: isCompact ? 4 : 8,
    elevation: isCompact ? 3 : 5,
  } as const;
}

export type TabBarChrome = {
  /** Height of the (transparent) tab bar container. */
  barHeight: number;
  /** paddingBottom of the tab bar so items center inside the pill. */
  paddingBottom: number;
  /** Gap between the white pill and the screen bottom. */
  pillMarginBottom: number;
  pillMarginHorizontal: number;
  /** Min height of each tab button (always >= 44pt). */
  buttonMinHeight: number;
  /**
   * Min width of each tab button (always >= 44pt).
   * The UIKit icon slot is only 31pt wide, so flex alone does not meet HIG.
   */
  buttonMinWidth: number;
  /** Total height the floating tab bar occupies from the screen bottom. */
  offset: number;
};

/**
 * Floating tab bar geometry per tier and safe-area inset.
 *
 * iOS home-button phones (inset 0, e.g. SE) use an 8pt floor instead of the
 * old 10/12pt so the pill sits closer to the edge; notched phones and iPad
 * keep their previous geometry. Android is unchanged apart from tier height.
 */
export function getTabBarChrome(
  tier: LayoutTier,
  insetsBottom: number,
  os: 'ios' | 'android' | string,
): TabBarChrome {
  const height = TIER_TOKENS[tier].tabBarHeight;
  const inset = Math.max(0, insetsBottom);
  const pillMarginHorizontal = tier === 'tablet' ? 16 : 8;
  const buttonMinHeight = tier === 'phoneSmall' ? 48 : 56;
  const buttonMinWidth = MIN_TOUCH_TARGET;

  if (os === 'android') {
    return {
      barHeight: height + inset,
      paddingBottom: Math.max(inset, 16),
      pillMarginBottom: Math.max(inset, 16),
      pillMarginHorizontal,
      buttonMinHeight,
      buttonMinWidth,
      offset: height + Math.max(inset, 16) + 8,
    };
  }

  if (inset === 0) {
    const floor = 8;
    return {
      barHeight: height,
      paddingBottom: floor,
      pillMarginBottom: floor,
      pillMarginHorizontal,
      buttonMinHeight,
      buttonMinWidth,
      offset: height + floor,
    };
  }

  return {
    barHeight: height + Math.max(inset - 8, 0),
    paddingBottom: Math.max(inset, 10),
    pillMarginBottom: Math.max(inset, 12),
    pillMarginHorizontal,
    buttonMinHeight,
    buttonMinWidth,
    offset: height + Math.max(inset, 10),
  };
}

/**
 * Height the floating tab bar occupies from the screen bottom (iOS / Android).
 * Pure so it can be tested; useLayout passes Platform.OS and the tier.
 */
export function computeTabBarOffset(
  insetsBottom: number,
  os: 'ios' | 'android' | string,
  tier: LayoutTier = 'phoneRegular',
): number {
  return getTabBarChrome(tier, insetsBottom, os).offset;
}

function getActivityGridGap(isCompact: boolean): number {
  return isCompact ? 12 : 20;
}

/** Cap the 2/3/4/6 target so 140px cards do not wrap to a different count. */
export function getFittedActivityColumns(
  width: number,
  isCompact: boolean,
  isLandscape: boolean,
  space: number,
): number {
  const target = isCompact
    ? (isLandscape ? 3 : 2)
    : (isLandscape ? 6 : 4);
  const gap = getActivityGridGap(isCompact);
  const available = width - space * 2;
  const maxFit = Math.floor(
    (available + gap) / (ACTIVITY_CARD_MIN_WIDTH + gap),
  );
  return Math.max(1, Math.min(target, maxFit));
}

export function getLayoutMetrics(width: number, height: number): LayoutMetrics {
  // Same width rule as the tier: a 744pt iPad mini and a ~740dp Android
  // tablet stay regular even when the other side is under 768.
  const isCompact = !isTabletWindow(width);
  const isLandscape = width > height;
  const tier = getLayoutTier(width, height);
  const tokens = TIER_TOKENS[tier];
  const isPhone = tier !== 'tablet';

  return {
    width,
    height,
    tier,
    isPhone,
    isSmallPhone: tier === 'phoneSmall',
    showDatePicker: !isPhone,
    isCompact,
    isLandscape,
    space: tokens.space,
    titleSize: tokens.titleSize,
    activityColumns: getFittedActivityColumns(
      width,
      isCompact,
      isLandscape,
      tokens.space,
    ),
    tabBarHeight: tokens.tabBarHeight,
    dateCardWidth: tokens.dateCardWidth,
    cardPad: tokens.cardPad,
    cardRadius: tokens.cardRadius,
  };
}

/**
 * Space taken from the screen bottom by the floating tab bar plus the single
 * ad banner that sits right above it (0 until the banner has loaded).
 */
export function getBottomChromeOffset(tabBarOffset: number, adHeight: number): number {
  return tabBarOffset + Math.max(0, adHeight);
}
