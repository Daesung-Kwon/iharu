/**
 * Plan header geometry.
 *
 * Phones collapse: the large title leaves and the date row (‹ date 내일 ›)
 * and the 「내일 준비」 action row under it stay tappable. Tablets keep a fixed header because the two
 * panels scroll on their own and cannot drive one collapse.
 */

import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import type { CollapsingHeaderMetrics } from '../hooks/collapsingHeader';

export const PLAN_LARGE_TITLE = '일정 만들기';
export const PLAN_HEADER_BORDER = 2;
export const PLAN_COMPACT_PADDING_V = 4;
export const PLAN_TITLE_GAP = 8;
export const PLAN_PHONE_PADDING_TOP = 12;
export const PLAN_PHONE_PADDING_BOTTOM = 12;
export const PLAN_DATE_ROW = MIN_TOUCH_TARGET;
/** 「내일 준비」 button row under the date navigation: gap above it plus a 44pt touch target. */
export const PLAN_TOMORROW_PREP_GAP = 6;
export const PLAN_TOMORROW_PREP_ROW = PLAN_TOMORROW_PREP_GAP + MIN_TOUCH_TARGET;
/** Tablet date buttons are 56pt. The one-line header fits that row. */
export const PLAN_TABLET_DATE_ROW = 48;
export const PLAN_TABLET_PAD_V = 12;
export const PLAN_ACCESSORY_FADE_AT = 0.75;
export const PLAN_PAST_NOTICE_HEIGHT = 48;
export const PLAN_DRAG_TOAST_GAP = 12;

export type PlanHeaderInput = {
  isPhone: boolean;
  space: number;
  cardPad: number;
  cardRadius: number;
  titleSize: number;
  showPastNotice: boolean;
};

export type PlanHeaderMetrics = CollapsingHeaderMetrics & {
  /** False on a tablet: the one-line header does not collapse. */
  collapses: boolean;
  titleBlockHeight: number;
  dateRowHeight: number;
  accessoryHeight: number;
};

export function planTitleLine(titleSize: number): number {
  const size = Number.isFinite(titleSize) ? titleSize : 0;
  return size + 8;
}

export function planHeaderMetrics(input: PlanHeaderInput): PlanHeaderMetrics {
  const title = planTitleLine(input.titleSize);
  const dateRow = input.isPhone ? PLAN_DATE_ROW : PLAN_TABLET_DATE_ROW;
  const accessory = input.showPastNotice ? PLAN_PAST_NOTICE_HEIGHT : 0;
  if (!input.isPhone) {
    // One row on tablets: title, date navigation and 내일 준비 side by side.
    const row = Math.max(title, dateRow, MIN_TOUCH_TARGET);
    const height = PLAN_TABLET_PAD_V * 2 + row + PLAN_HEADER_BORDER * 2;
    return {
      collapses: false,
      expandedHeight: height,
      compactHeight: height,
      paddingTop: PLAN_TABLET_PAD_V,
      paddingBottom: PLAN_TABLET_PAD_V,
      compactPaddingVertical: PLAN_TABLET_PAD_V,
      borderWidth: PLAN_HEADER_BORDER,
      paddingHorizontal: input.space,
      radius: input.cardRadius,
      insetTop: input.space,
      insetHorizontal: input.space,
      titleBlockHeight: title,
      dateRowHeight: dateRow,
      accessoryHeight: 0,
    };
  }
  const expanded = PLAN_PHONE_PADDING_TOP
    + title
    + PLAN_TITLE_GAP
    + dateRow
    + PLAN_TOMORROW_PREP_ROW
    + accessory
    + PLAN_PHONE_PADDING_BOTTOM
    + PLAN_HEADER_BORDER * 2;
  const compact = PLAN_COMPACT_PADDING_V * 2 + dateRow + PLAN_TOMORROW_PREP_ROW + PLAN_HEADER_BORDER * 2;
  return {
    collapses: true,
    expandedHeight: expanded,
    compactHeight: compact,
    paddingTop: PLAN_PHONE_PADDING_TOP,
    paddingBottom: PLAN_PHONE_PADDING_BOTTOM,
    compactPaddingVertical: PLAN_COMPACT_PADDING_V,
    borderWidth: PLAN_HEADER_BORDER,
    paddingHorizontal: input.cardPad,
    radius: input.cardRadius,
    insetTop: input.space,
    insetHorizontal: input.space,
    titleBlockHeight: title,
    dateRowHeight: dateRow,
    accessoryHeight: accessory,
  };
}

export function planCollapseDistance(metrics: Pick<PlanHeaderMetrics, 'expandedHeight' | 'compactHeight' | 'collapses'>): number {
  if (!metrics.collapses) return 0;
  return Math.max(1, metrics.expandedHeight - metrics.compactHeight);
}

/** Toast sits under the header, so it cannot cover the date buttons. */
export function planDragToastTop(headerBottom: number, gap = PLAN_DRAG_TOAST_GAP): number {
  const bottom = Number.isFinite(headerBottom) ? Math.max(0, headerBottom) : 0;
  return bottom + gap;
}
