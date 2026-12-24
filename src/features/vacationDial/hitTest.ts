/**
 * Map a tap on the dial square back to a minute and slice.
 */

import { invertCameraPoint, type DialCamera, type ViewportSize } from './camera';
import {
  angleToMinute,
  dialRadii,
  findSliceAtMinute,
  modelHasOverlap,
  trackRadii,
  type DialModel,
  type DialSlice,
} from './geometry';

export function pointToMinute(
  x: number,
  y: number,
  dialSize: number,
): { minute: number; radius: number } | null {
  const { cx, cy, outerR, innerR } = dialRadii(dialSize);
  const dx = x - cx;
  const dy = y - cy;
  const radius = Math.hypot(dx, dy);
  if (radius < innerR - 4 || radius > outerR + 28) return null;
  const angle = Math.atan2(dx, -dy);
  return { minute: angleToMinute(angle), radius };
}

export function trackAtRadius(dialSize: number, radius: number, twoTrack: boolean): 0 | 1 {
  if (!twoTrack) return 0;
  const outer = trackRadii(dialSize, 0, true);
  const inner = trackRadii(dialSize, 1, true);
  const outerMid = (outer.outerR + outer.innerR) / 2;
  const innerMid = (inner.outerR + inner.innerR) / 2;
  return Math.abs(radius - innerMid) < Math.abs(radius - outerMid) ? 1 : 0;
}

export function hitTestDial(params: {
  x: number;
  y: number;
  model: DialModel;
  camera: DialCamera;
  viewport: ViewportSize;
}): DialSlice | null {
  const local = invertCameraPoint(params.x, params.y, params.camera, params.viewport);
  const originX = (params.viewport.width - params.camera.dialSize) / 2;
  const originY = (params.viewport.height - params.camera.dialSize) / 2;
  const hit = pointToMinute(local.x - originX, local.y - originY, params.camera.dialSize);
  if (!hit) return null;
  const twoTrack = modelHasOverlap(params.model);
  const track = trackAtRadius(params.camera.dialSize, hit.radius, twoTrack);
  return findSliceAtMinute(params.model, hit.minute, track);
}
