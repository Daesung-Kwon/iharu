/**
 * Settings sticky bar.
 *
 * The screen has no title bar at rest. Once the app-info card scrolls away,
 * a one-line "설정" bar fades in. The lock gate does not show it.
 * Travel is the card's bottom minus the bar, so the next section settles
 * just under the bar. useCollapsingHeader always snaps the scroll offset
 * when the finger settles. settingsShouldSnap only chooses snapLayout:
 * under 40pt the bar height does not also snap while Reduce Motion is on.
 */

import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';
import type { CollapsingHeaderMetrics } from '../hooks/collapsingHeader';

export const SETTINGS_BAR_TITLE = '설정';
export const SETTINGS_BAR_BORDER = 2;
export const SETTINGS_COMPACT_PADDING_V = 4;
export const SETTINGS_APP_HEADER_ICON = 44;
export const SETTINGS_APP_HEADER_MARGIN = 16;
export const SETTINGS_SNAP_MIN_DISTANCE = 40;

export function settingsBarHeight(): number {
  return SETTINGS_COMPACT_PADDING_V * 2 + MIN_TOUCH_TARGET + SETTINGS_BAR_BORDER * 2;
}

export function settingsStickyMetrics(input: {
  space: number;
  cardRadius: number;
}): CollapsingHeaderMetrics {
  const bar = settingsBarHeight();
  return {
    expandedHeight: bar,
    compactHeight: bar,
    paddingTop: SETTINGS_COMPACT_PADDING_V,
    paddingBottom: SETTINGS_COMPACT_PADDING_V,
    compactPaddingVertical: SETTINGS_COMPACT_PADDING_V,
    borderWidth: SETTINGS_BAR_BORDER,
    paddingHorizontal: 16,
    radius: input.cardRadius,
    insetTop: 0,
    insetHorizontal: input.space,
  };
}

/** Resting app-info card before onLayout: content padding, then icon row. */
export function settingsAppHeaderEstimate(space: number): { y: number; height: number } {
  const pad = Number.isFinite(space) ? Math.max(0, space) : 0;
  return { y: pad, height: pad * 2 + SETTINGS_APP_HEADER_ICON };
}

export function settingsStickyDistance(
  headerY: number,
  headerHeight: number,
  barHeight: number,
  margin = SETTINGS_APP_HEADER_MARGIN,
): number {
  const y = Number.isFinite(headerY) ? Math.max(0, headerY) : 0;
  const height = Number.isFinite(headerHeight) ? Math.max(0, headerHeight) : 0;
  const bar = Number.isFinite(barHeight) ? Math.max(0, barHeight) : 0;
  const gap = Number.isFinite(margin) ? Math.max(0, margin) : 0;
  return Math.max(1, y + height + gap - bar);
}

/**
 * Whether Reduce Motion should snap the bar height. The scroll-end snap in
 * useCollapsingHeader always runs, including when this returns false.
 */
export function settingsShouldSnap(distance: number): boolean {
  return Number.isFinite(distance) && distance >= SETTINGS_SNAP_MIN_DISTANCE;
}
