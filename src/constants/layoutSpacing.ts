/**
 * Pure header / body spacing for the four tabs.
 * Screens keep their own styles; this module is the tested contract.
 */
import { getLayoutMetrics, type LayoutTier } from '../hooks/layoutMetrics';
import { planHeaderMetrics } from '../screens/planHeader';
import {
  TODAY_TABLET_INSET_TOP,
  todayCollapsingMetrics,
  todayListGap,
  type TodayHeaderInput,
} from '../screens/todayHeader';

/** 4pt scale used by constitution spacing guards, including the 2pt half-step. */
export const FOUR_PT_SCALE = new Set([0, 2, 4, 8, 12, 16, 20, 24, 32, 48]);

export const IPAD_HEADER_TO_BODY = 24;
export const PLAN_TABLET_HEADER_TOP = 8;
export const ACTIVITY_TABLET_HEADER_TOP = 8;
export const SETTINGS_TABLET_TITLE_TOP = 12;
export const SETTINGS_TABLET_SECTION_TOP = 24;

export type TabSpacing = {
  headerTop: number;
  headerToBody: number;
};

export type LayoutSpacing = {
  width: number;
  height: number;
  tier: LayoutTier;
  space: number;
  today: TabSpacing;
  plan: TabSpacing;
  activities: TabSpacing;
  settings: TabSpacing;
};

export function onFourPtScale(value: number): boolean {
  return Number.isFinite(value) && FOUR_PT_SCALE.has(value);
}

function todayInput(width: number, height: number): TodayHeaderInput {
  const layout = getLayoutMetrics(width, height);
  return {
    isPhone: layout.isPhone,
    isSmallPhone: layout.isSmallPhone,
    isCompact: layout.isCompact,
    isLandscape: layout.isLandscape,
    space: layout.space,
    cardPad: layout.cardPad,
    cardRadius: layout.cardRadius,
    titleSize: layout.titleSize,
    showPromise: false,
    showDatePicker: layout.showDatePicker,
    showPastBadge: false,
    showTodayButton: false,
  };
}

export function getTabLayoutSpacing(width: number, height: number): LayoutSpacing {
  const layout = getLayoutMetrics(width, height);
  const today = todayCollapsingMetrics(todayInput(width, height));
  const plan = planHeaderMetrics({
    isPhone: layout.isPhone,
    space: layout.space,
    cardPad: layout.cardPad,
    cardRadius: layout.cardRadius,
    titleSize: layout.titleSize,
    showPastNotice: false,
  });

  return {
    width,
    height,
    tier: layout.tier,
    space: layout.space,
    today: {
      headerTop: today.insetTop,
      headerToBody: today.listGap,
    },
    plan: {
      headerTop: layout.isPhone ? plan.insetTop : PLAN_TABLET_HEADER_TOP,
      // Phone body follows space. Tablet panels start under the header; the
      // first content inset inside 「활동 목록」 is 24pt.
      headerToBody: layout.isPhone ? layout.space : IPAD_HEADER_TO_BODY,
    },
    activities: {
      headerTop: layout.isPhone ? layout.space : ACTIVITY_TABLET_HEADER_TOP,
      headerToBody: layout.isPhone ? layout.space : IPAD_HEADER_TO_BODY,
    },
    settings: {
      headerTop: layout.isPhone ? layout.space : SETTINGS_TABLET_TITLE_TOP,
      headerToBody: layout.isPhone ? layout.space : SETTINGS_TABLET_SECTION_TOP,
    },
  };
}

export function spacingValues(spacing: LayoutSpacing): number[] {
  return [
    spacing.space,
    spacing.today.headerTop,
    spacing.today.headerToBody,
    spacing.plan.headerTop,
    spacing.plan.headerToBody,
    spacing.activities.headerTop,
    spacing.activities.headerToBody,
    spacing.settings.headerTop,
    spacing.settings.headerToBody,
  ];
}

export { TODAY_TABLET_INSET_TOP, todayListGap };
