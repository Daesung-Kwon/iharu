/**
 * Focus Arc camera for the 24-hour dial.
 * Overview is 1.0x with no pan. Focus keeps the full 24-hour circle
 * visible, uses a slight 1.04x~1.08x scale, and pops the current window.
 */

import {
  DAY_MINUTES,
  FOCAL_POP_OUT,
  dialRadii,
  minuteToAngle,
  nightArcRadius,
  polarPoint,
  wrapMinute,
  type DialSlice,
} from './geometry';
import { HOUR_LABEL_HALF } from './labels';

export type ViewportSize = {
  width: number;
  height: number;
};

export type DialCamera = {
  mode: 'overview' | 'focus';
  scale: number;
  translateX: number;
  translateY: number;
  rotation: number;
  focusMinute: number;
  visibleStartMin: number;
  visibleEndMin: number;
  dialSize: number;
  /** Viewport point the focused sector is framed on. */
  frameX: number;
  frameY: number;
};

export type CameraFrame = {
  viewport: ViewportSize;
  dialSize: number;
};

export const FOCUS_SCALE_MIN = 1.04;
export const FOCUS_SCALE_MAX = 1.08;
export const FOCUS_SCALE_DEFAULT = 1.06;
export const OVERVIEW_SCALE = 1;
/** Hours shown before and after the focused minute. */
export const FOCUS_ARC_HOURS = 2.5;
export const FOCUS_ARC_MINUTES = FOCUS_ARC_HOURS * 60;
/** Upper-center golden zone: horizontally centered, 38% down the viewport. */
export const GOLDEN_ZONE_Y = 0.38;

export function fitDialSize(viewport: ViewportSize, padding = 16): number {
  const side = Math.min(viewport.width, viewport.height);
  return Math.max(160, Math.floor(side - padding * 2));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function focusScaleForSlice(sliceDurationMin: number): number {
  const duration = clamp(sliceDurationMin, 10, DAY_MINUTES);
  if (duration <= 40) return FOCUS_SCALE_MAX;
  if (duration >= 180) return FOCUS_SCALE_MIN;
  return FOCUS_SCALE_DEFAULT;
}

export function dialExtentRadius(dialSize: number, focusMode: boolean, scale: number): number {
  const { outerR } = dialRadii(dialSize);
  const ring = nightArcRadius(outerR, focusMode, FOCAL_POP_OUT);
  return (ring + 2 + HOUR_LABEL_HALF + 10) * scale;
}

export function dialCircleFitsViewport(
  camera: DialCamera,
  viewport: ViewportSize,
  margin = 0,
): boolean {
  const extent = dialExtentRadius(camera.dialSize, camera.mode === 'focus', camera.scale);
  const cx = viewport.width / 2 + camera.translateX;
  const cy = viewport.height / 2 + camera.translateY;
  return (
    cx - extent >= margin
    && cy - extent >= margin
    && cx + extent <= viewport.width - margin
    && cy + extent <= viewport.height - margin
  );
}

export function goldenZonePoint(viewport: ViewportSize): { x: number; y: number } {
  return {
    x: viewport.width / 2,
    y: viewport.height * GOLDEN_ZONE_Y,
  };
}

function visibleWindow(focusMinute: number): { start: number; end: number } {
  return {
    start: wrapMinute(focusMinute - FOCUS_ARC_MINUTES),
    end: wrapMinute(focusMinute + FOCUS_ARC_MINUTES),
  };
}

export function overviewCamera(frame: CameraFrame, focusMinute = 0): DialCamera {
  return {
    mode: 'overview',
    scale: OVERVIEW_SCALE,
    translateX: 0,
    translateY: 0,
    rotation: 0,
    focusMinute: wrapMinute(focusMinute),
    visibleStartMin: 0,
    visibleEndMin: DAY_MINUTES,
    dialSize: frame.dialSize,
    frameX: frame.viewport.width / 2,
    frameY: frame.viewport.height / 2,
  };
}

/**
 * Keep the full circle centered. Focus uses a slight scale and leaves
 * the current-window pop-out to the dial renderer.
 */
export function focusCamera(
  frame: CameraFrame,
  focusMinute: number,
  sliceDurationMin = 60,
): DialCamera {
  const minute = wrapMinute(focusMinute);
  const scale = focusScaleForSlice(sliceDurationMin);
  const visible = visibleWindow(minute);
  return {
    mode: 'focus',
    scale,
    translateX: 0,
    translateY: 0,
    rotation: 0,
    focusMinute: minute,
    visibleStartMin: visible.start,
    visibleEndMin: visible.end,
    dialSize: frame.dialSize,
    frameX: frame.viewport.width / 2,
    frameY: frame.viewport.height / 2,
  };
}

export function cameraForSlice(frame: CameraFrame, slice: DialSlice): DialCamera {
  return focusCamera(frame, slice.midMinute, slice.durationMin);
}

export function applyCameraPoint(
  x: number,
  y: number,
  camera: DialCamera,
  viewport: ViewportSize,
): { x: number; y: number } {
  const originX = (viewport.width - camera.dialSize) / 2;
  const originY = (viewport.height - camera.dialSize) / 2;
  const cx = camera.dialSize / 2;
  const cy = camera.dialSize / 2;
  const localX = x - originX;
  const localY = y - originY;
  const scaledX = cx + (localX - cx) * camera.scale;
  const scaledY = cy + (localY - cy) * camera.scale;
  return {
    x: originX + scaledX + camera.translateX,
    y: originY + scaledY + camera.translateY,
  };
}

export function invertCameraPoint(
  x: number,
  y: number,
  camera: DialCamera,
  viewport: ViewportSize,
): { x: number; y: number } {
  const originX = (viewport.width - camera.dialSize) / 2;
  const originY = (viewport.height - camera.dialSize) / 2;
  const cx = camera.dialSize / 2;
  const cy = camera.dialSize / 2;
  const untranslatedX = x - camera.translateX;
  const untranslatedY = y - camera.translateY;
  const localX = untranslatedX - originX;
  const localY = untranslatedY - originY;
  return {
    x: originX + cx + (localX - cx) / camera.scale,
    y: originY + cy + (localY - cy) / camera.scale,
  };
}

export function focusedPointInGoldenZone(
  camera: DialCamera,
  viewport: ViewportSize,
  slack = 12,
): boolean {
  const { cx, cy, outerR, innerR } = dialRadii(camera.dialSize);
  const midR = (outerR + innerR) / 2;
  const focus = polarPoint(cx, cy, midR, minuteToAngle(camera.focusMinute));
  const originX = (viewport.width - camera.dialSize) / 2;
  const originY = (viewport.height - camera.dialSize) / 2;
  const screen = applyCameraPoint(originX + focus.x, originY + focus.y, camera, viewport);
  const zone = goldenZonePoint(viewport);
  return Math.abs(screen.x - zone.x) <= slack && Math.abs(screen.y - zone.y) <= slack;
}

export function focusedPointInViewport(
  camera: DialCamera,
  viewport: ViewportSize,
  margin = 8,
): boolean {
  const { cx, cy, outerR, innerR } = dialRadii(camera.dialSize);
  const midR = (outerR + innerR) / 2;
  const focus = polarPoint(cx, cy, midR, minuteToAngle(camera.focusMinute));
  const originX = (viewport.width - camera.dialSize) / 2;
  const originY = (viewport.height - camera.dialSize) / 2;
  const screen = applyCameraPoint(originX + focus.x, originY + focus.y, camera, viewport);
  return (
    screen.x >= margin
    && screen.y >= margin
    && screen.x <= viewport.width - margin
    && screen.y <= viewport.height - margin
  );
}

export function defaultCameraMode(isToday: boolean): 'overview' | 'focus' {
  return isToday ? 'focus' : 'overview';
}

export const DIAL_SPRING = { damping: 22, stiffness: 180 } as const;

export const DIAL_VIEWPORTS = {
  iphoneSE: { width: 375, height: 420 },
  iphone: { width: 390, height: 520 },
  ipadPortrait: { width: 820, height: 720 },
  ipadLandscape: { width: 640, height: 560 },
} as const;
