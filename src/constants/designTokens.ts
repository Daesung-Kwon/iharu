/**
 * i하루 Design Constitution v1.3 tokens.
 * Default is v1.2.1 Option B. Kids Color is the v1.2.2 optional theme.
 * Structural chrome does not change between themes — only this color layer does.
 */

export type ScreenThemeId = 'default' | 'kids';

export type MarkerId = 'learn' | 'move' | 'create' | 'play' | 'life';

export type CategoryMarker = {
  ink: string;
  tint: string;
};

export type DesignTokens = {
  id: ScreenThemeId;
  bg: { canvas: string; surface: string; elevated: string };
  border: { subtle: string; strong: string };
  text: { primary: string; secondary: string; muted: string; disabled: string; inverse: string };
  action: { primary: string; onPrimary: string };
  status: { success: string; onSuccess: string; warning: string; error: string };
  control: { ring: string; track: string };
  tab: { bar: string; accent: string; labelActive: string; labelInactive: string };
  progress: { fill: string; track: string };
  category: Record<MarkerId, CategoryMarker>;
  /** Kids Color paints a 6% opaque card tint. Default does not. */
  tintCards: boolean;
  /** Kids Color tints the activity glyph. Default keeps it monochrome. */
  colorIcons: boolean;
};

const DEFAULT_CATEGORY: Record<MarkerId, CategoryMarker> = {
  learn: { ink: '#1D4ED8', tint: '#F7F9F9' },
  move: { ink: '#BE123C', tint: '#F7F9F9' },
  create: { ink: '#7E22CE', tint: '#F7F9F9' },
  play: { ink: '#B45309', tint: '#F7F9F9' },
  life: { ink: '#0369A1', tint: '#F7F9F9' },
};

const KIDS_CATEGORY: Record<MarkerId, CategoryMarker> = {
  learn: { ink: '#2563EB', tint: '#F2F6FE' },
  move: { ink: '#BE185D', tint: '#FBF1F5' },
  create: { ink: '#7C3AED', tint: '#F7F3FE' },
  play: { ink: '#A16207', tint: '#F9F6F0' },
  life: { ink: '#0369A1', tint: '#F0F6F9' },
};

export const DEFAULT_THEME: DesignTokens = {
  id: 'default',
  bg: { canvas: '#FFFFFF', surface: '#F7F9F9', elevated: '#FFFFFF' },
  border: { subtle: '#EBEBEB', strong: '#868E96' },
  text: {
    primary: '#0F1419',
    secondary: '#536471',
    muted: '#5B6B78',
    disabled: '#A8B0B6',
    inverse: '#FFFFFF',
  },
  action: { primary: '#0F1419', onPrimary: '#FFFFFF' },
  status: { success: '#15803D', onSuccess: '#FFFFFF', warning: '#B45309', error: '#DC2626' },
  control: { ring: '#868E96', track: '#E3E5E5' },
  tab: { bar: '#FFFFFF', accent: '#0F1419', labelActive: '#0F1419', labelInactive: '#536471' },
  progress: { fill: '#0F1419', track: '#E3E5E5' },
  category: DEFAULT_CATEGORY,
  tintCards: false,
  colorIcons: false,
};

export const KIDS_THEME: DesignTokens = {
  id: 'kids',
  bg: { canvas: '#FFFBF2', surface: '#FFFFFF', elevated: '#FFFFFF' },
  border: { subtle: '#E6DDD0', strong: '#78716C' },
  text: {
    primary: '#1C1917',
    secondary: '#57534E',
    muted: '#5C5852',
    disabled: '#A8A29E',
    inverse: '#FFFFFF',
  },
  action: { primary: '#C2410C', onPrimary: '#FFFFFF' },
  status: { success: '#15803D', onSuccess: '#FFFFFF', warning: '#B45309', error: '#DC2626' },
  control: { ring: '#78716C', track: '#EFE6D8' },
  tab: { bar: '#FFFBF2', accent: '#C2410C', labelActive: '#1C1917', labelInactive: '#57534E' },
  progress: { fill: '#C2410C', track: '#EFE6D8' },
  category: KIDS_CATEGORY,
  tintCards: true,
  colorIcons: true,
};

export const SCREEN_THEMES: Record<ScreenThemeId, DesignTokens> = {
  default: DEFAULT_THEME,
  kids: KIDS_THEME,
};

export const SCREEN_THEME_KEY = '@iharu.screenTheme';

export const THEME_OPTIONS: readonly { id: ScreenThemeId; label: string }[] = [
  { id: 'default', label: '기본 (차분한 흑백)' },
  { id: 'kids', label: '키즈 컬러 (다채로운 색감)' },
];

/** Retired fills. New screens must not use them. */
export const FORBIDDEN_COLORS = ['#FF6B6B', '#F0565A', '#D6393E', '#FFEDEA', '#FFF9F0', '#A0A7AA'] as const;

export const COMPLETED_TEXT_OPACITY = 1;

export const MOTION = {
  pressMs: 120,
  stateMs: 200,
  screenInMs: 300,
  screenOutMs: 220,
  sheetOpenMs: 300,
  sheetCloseMs: 220,
  enterFadeMs: 400,
  exitFadeMs: 300,
  maxMs: 400,
} as const;

export const ICON_SIZES = [16, 20, 24, 32] as const;
export type IconSize = (typeof ICON_SIZES)[number];

const CATEGORY_MARKER: Record<string, MarkerId> = {
  study: 'learn',
  reading: 'learn',
  exercise: 'move',
  art: 'create',
  music: 'create',
  play: 'play',
  rest: 'play',
  meal: 'play',
};

export function themeById(id: string | null | undefined): DesignTokens {
  return id === 'kids' ? KIDS_THEME : DEFAULT_THEME;
}

export function isScreenThemeId(value: string | null | undefined): value is ScreenThemeId {
  return value === 'default' || value === 'kids';
}

export interface ThemeStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export async function readScreenTheme(storage: ThemeStorage): Promise<ScreenThemeId> {
  try {
    const raw = await storage.getItem(SCREEN_THEME_KEY);
    return isScreenThemeId(raw) ? raw : 'default';
  } catch {
    return 'default';
  }
}

export async function writeScreenTheme(storage: ThemeStorage, id: ScreenThemeId): Promise<void> {
  await storage.setItem(SCREEN_THEME_KEY, id);
}

export function motionDuration(ms: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  if (ms < 0) return 0;
  return Math.min(ms, MOTION.maxMs);
}

export function snapIconSize(size: number): IconSize {
  if (size <= 16) return 16;
  if (size <= 20) return 20;
  if (size <= 28) return 24;
  return 32;
}

/** Pixel stroke. 16 → 1.75, every larger step → 2. */
export function iconStrokePx(size: number): number {
  return snapIconSize(size) === 16 ? 1.75 : 2;
}

/** Stroke in a 24-unit viewBox so the rendered pixel weight matches iconStrokePx. */
export function viewBoxStrokeWidth(size: number, viewBox = 24): number {
  const snapped = snapIconSize(size);
  return (iconStrokePx(snapped) * viewBox) / snapped;
}

export function activityMarker(category: string | null | undefined, tokens: DesignTokens): CategoryMarker {
  const id = CATEGORY_MARKER[category ?? ''] ?? 'life';
  return tokens.category[id];
}

export function activityIconColor(category: string | null | undefined, tokens: DesignTokens): string {
  return tokens.colorIcons ? activityMarker(category, tokens).ink : tokens.text.primary;
}

export function activityCardFill(category: string | null | undefined, tokens: DesignTokens): string {
  return tokens.tintCards ? activityMarker(category, tokens).tint : tokens.bg.surface;
}

/**
 * Hide a gutter time label when the now pill would sit on it.
 * 30 minutes = slotHeight px. A 24px pill and a 20px label collide inside 22px.
 */
export function slotLabelCollidesWithNow(
  slotMin: number,
  nowMin: number,
  slotHeight = 80,
  slotSpan = 30,
): boolean {
  const distance = (Math.abs(slotMin - nowMin) * slotHeight) / slotSpan;
  return distance < 22;
}

function linear(channel: number): number {
  const s = channel / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * linear((n >> 16) & 255) +
    0.7152 * linear((n >> 8) & 255) +
    0.0722 * linear(n & 255)
  );
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export type ActivityCategoryId = 'study' | 'reading' | 'exercise' | 'art' | 'music' | 'play' | 'rest' | 'meal';

/** v1.3.2: 8 categories = 8 colors 1:1. ink is shared by both themes; tile = ink 12% over #FFFFFF. */
export const CATEGORY_COLORS_V132: Record<ActivityCategoryId, { ink: string; tile: string }> = {
  study:    { ink: '#1D4ED8', tile: '#E4EAFA' },
  reading:  { ink: '#3F6212', tile: '#E8ECE3' },
  exercise: { ink: '#BE123C', tile: '#F7E3E8' },
  art:      { ink: '#7E22CE', tile: '#F0E4F9' },
  music:    { ink: '#86198F', tile: '#F0E3F2' },
  play:     { ink: '#B45309', tile: '#F6EAE1' },
  rest:     { ink: '#0369A1', tile: '#E1EDF4' },
  meal:     { ink: '#0F766E', tile: '#E2EFEE' },
};

const FALLBACK_CATEGORY: ActivityCategoryId = 'rest';

export function categoryColor(category: string | null | undefined) {
  return CATEGORY_COLORS_V132[(category ?? '') as ActivityCategoryId] ?? CATEGORY_COLORS_V132[FALLBACK_CATEGORY];
}

/** 4px left bar, both themes. */
export function categoryBarColor(category: string | null | undefined): string {
  return categoryColor(category).ink;
}

/** Glyph: default #0F1419, kids category ink. */
export function categoryGlyphColor(category: string | null | undefined, tokens: DesignTokens): string {
  return tokens.id === 'kids' ? categoryColor(category).ink : '#0F1419';
}

/** Icon tile behind glyph: kids 12% pastel, default none (null). */
export function categoryTileColor(category: string | null | undefined, tokens: DesignTokens): string | null {
  return tokens.id === 'kids' ? categoryColor(category).tile : null;
}

/** Card surface: default #F7F9F9, kids #FFFFFF. Never category tint. */
export function categoryCardSurface(tokens: DesignTokens): string {
  return tokens.id === 'kids' ? '#FFFFFF' : '#F7F9F9';
}
