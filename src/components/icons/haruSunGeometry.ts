/**
 * 하루 해님 geometry, locked to the v1.4.1 smiling-sun app icon.
 * Proportions are `assets/icon.png` (1024×1024) normalized into HARU_VIEWBOX 128.
 * Flat gold body, eight detached amber pill rays, minimal ink face. No outline, no cheeks.
 */

export const HARU_VIEWBOX = 128;

export const HARU_COLORS = {
  body: '#F59E0B',
  ray: '#FBBF24',
  ink: '#0F1419',
} as const;

/** Center gold circle. 50% edge of the icon body is radius 213.2px → 26.65. */
export const HARU_BODY = {
  cx: 64,
  cy: 64,
  r: 26.65,
} as const;

/**
 * Top pill, then rotated every 45°.
 * Icon 50% edges: inner r 274.5px, outer r 367.5px, thickness 69.1px.
 * Inner edge sits outside HARU_BODY.r, matching the detached icon rays.
 */
export const HARU_RAY = {
  x: 59.681,
  y: 18.063,
  width: 8.638,
  height: 11.625,
  rx: 4.319,
  origin: 64,
  angles: [0, 45, 90, 135, 180, 225, 270, 315],
} as const;

export const HARU_MOODS = ['happy', 'cheer', 'support', 'sleepy', 'surprise'] as const;

export type HaruMood = (typeof HARU_MOODS)[number];

export type HaruShape =
  | { tag: 'circle'; cx: number; cy: number; r: number; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { tag: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill?: string; stroke?: string; strokeWidth?: number }
  | { tag: 'path'; d: string; fill?: string; stroke?: string; strokeWidth?: number };

const ink = HARU_COLORS.ink;

/** Icon face: two round eyes + one rounded smile. Eyes sit 24px above center. */
const ICON_SMILE: HaruShape[] = [
  { tag: 'circle', cx: 56.024, cy: 60.938, r: 2.7, fill: ink },
  { tag: 'circle', cx: 71.851, cy: 60.938, r: 2.7, fill: ink },
  { tag: 'path', d: 'M56.5 68Q64 75.125 71.375 68', fill: 'none', stroke: ink, strokeWidth: 2.3 },
];

export const HARU_FACES: Record<HaruMood, HaruShape[]> = {
  happy: ICON_SMILE,
  /** Celebration uses the same minimal smiling sun as the launcher icon. */
  cheer: ICON_SMILE,
  support: [
    { tag: 'circle', cx: 56.024, cy: 60.938, r: 3.05, fill: ink },
    { tag: 'circle', cx: 71.851, cy: 60.938, r: 3.05, fill: ink },
    { tag: 'path', d: 'M55.4 68.4Q64 76.4 72.5 68.4', fill: 'none', stroke: ink, strokeWidth: 2.3 },
  ],
  sleepy: [
    { tag: 'path', d: 'M53.4 61.2q2.6 2.4 5.2 0', fill: 'none', stroke: ink, strokeWidth: 2.1 },
    { tag: 'path', d: 'M69.3 61.2q2.6 2.4 5.2 0', fill: 'none', stroke: ink, strokeWidth: 2.1 },
    { tag: 'path', d: 'M59.2 69.4Q64 72.2 68.8 69.4', fill: 'none', stroke: ink, strokeWidth: 2.1 },
  ],
  surprise: [
    { tag: 'circle', cx: 56.024, cy: 60.6, r: 3.15, fill: ink },
    { tag: 'circle', cx: 71.851, cy: 60.6, r: 3.15, fill: ink },
    { tag: 'ellipse', cx: 64, cy: 70.4, rx: 2.15, ry: 2.55, fill: 'none', stroke: ink, strokeWidth: 2.1 },
  ],
};

export const CELEBRATION_MOOD: HaruMood = 'cheer';

/** Distance from the canvas center to the inner tip of the top pill. */
export const HARU_RAY_INNER_RADIUS = HARU_RAY.origin - (HARU_RAY.y + HARU_RAY.height);
