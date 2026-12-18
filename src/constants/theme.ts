/**
 * Default-theme aliases. Screens that have not read the theme hook yet
 * still paint the v1.2.1 Option B palette. Kids Color overrides at render.
 */
import { DEFAULT_THEME } from './designTokens';

export const SoftPopColors = {
  background: DEFAULT_THEME.bg.canvas,
  primary: DEFAULT_THEME.action.primary,
  secondary: DEFAULT_THEME.text.secondary,
  text: DEFAULT_THEME.text.primary,
  textSecondary: DEFAULT_THEME.text.secondary,
  white: DEFAULT_THEME.text.inverse,
  success: DEFAULT_THEME.status.success,
  error: DEFAULT_THEME.status.error,
  link: DEFAULT_THEME.text.primary,
  today: DEFAULT_THEME.text.primary,
  todaySurface: DEFAULT_THEME.bg.surface,
  now: DEFAULT_THEME.text.primary,
  nowSurface: DEFAULT_THEME.bg.surface,
  complete: DEFAULT_THEME.status.success,
  completeSurface: DEFAULT_THEME.bg.surface,
  // Partly done day. A neutral mark, not the primary ink and not success.
  partial: DEFAULT_THEME.text.secondary,
};

/**
 * Overdue ("시간 지남"). The card stays a normal card. Only a small amber
 * tag uses these. Text is 4.67:1 on `soft` (brand guide: 4.7:1).
 * Coral and red are not used here.
 */
export const LateStatus = {
  text: DEFAULT_THEME.status.warning,
  icon: DEFAULT_THEME.status.warning,
  soft: DEFAULT_THEME.bg.surface,
} as const;

/**
 * Coral roles locked 11/23. `primary` stays the large-surface coral.
 * The tab pill and the celebration button use these instead.
 */
export const BrandAccent = {
  /** Primary fill. White label, one per screen. */
  strong: DEFAULT_THEME.action.primary,
  /** Primary ink for numbers and active labels. */
  text: DEFAULT_THEME.text.primary,
  /** Progress track and other quiet fills. */
  soft: DEFAULT_THEME.progress.track,
} as const;

/**
 * Seal control. Disabled uses a fill and a label, never opacity.
 * Ink on the soft coral is 11.2:1. White on the strong fill stays for the
 * enabled control (large text). Do not fade the label with opacity.
 */
export const SealButtonColors = {
  fill: BrandAccent.strong,
  label: SoftPopColors.white,
  disabledFill: DEFAULT_THEME.bg.surface,
  disabledLabel: DEFAULT_THEME.text.primary,
} as const;

/**
 * Opaque docked tab bar. Active is a filled icon, a 2px accent, and a 700 label.
 */
export const TabBarColors = {
  bar: DEFAULT_THEME.tab.bar,
  /** Docked opaque bar (v1.3). Android uses the same opaque colour; kept for 1.2.2 callers. */
  barAndroid: DEFAULT_THEME.tab.bar,
  activePill: 'transparent',
  activeIcon: DEFAULT_THEME.tab.accent,
  activeLabel: DEFAULT_THEME.tab.labelActive,
  inactive: DEFAULT_THEME.tab.labelInactive,
} as const;

/**
 * One chrome for the bottom sheets (보상 약속, 보상 확장, Plan +추가).
 * Radius, scrim, and content inset live here so those sheets cannot drift.
 * The bottom inset is getSheetBottomPadding (max(safe area, 16) + 16), not a
 * second number in this object. The scrim is one even dim (ModalBackdrop);
 * sheets do not each invent a blur.
 */
export const SheetChrome = {
  radius: 20,
  backdrop: 'rgba(0, 0, 0, 0.5)',
  paddingHorizontal: 16,
  paddingTop: 16,
} as const;
