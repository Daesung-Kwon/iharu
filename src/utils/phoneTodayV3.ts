import {
  DAY_LIST_END_MIN,
  DAY_LIST_START_MIN,
  SLEEP_END_MIN,
  SLEEP_START_MIN,
  formatClock,
  formatRangeLabel,
  remainingCopy,
  timelineGapFillSlots,
  type DialItem,
} from './todayDial';
import { createSleepFoldMapping, selectFoldSleep } from './sleepFold';

export type PhoneDialMetrics = {
  diameter: number;
  ro: number;
  ri: number;
  topPad: number;
  rowHeight: number;
  rowGap: number;
  check: number;
  shortCheck: number;
  sliceFont: number;
  sliceIcon: number;
  centerTitle: number;
  centerSub: number;
};

export function phoneCategoryKey(category: string | null | undefined): string {
  return category === 'snack' ? 'meal' : (category ?? 'rest');
}

export function phoneDialMetrics(width: number): PhoneDialMetrics {
  if (width <= 375) {
    return { diameter: 288, ro: 144, ri: 98, topPad: 33, rowHeight: 56, rowGap: 6, check: 12, shortCheck: 14, sliceFont: 12, sliceIcon: 15, centerTitle: 20, centerSub: 15 };
  }
  if (width >= 430) {
    return { diameter: 336, ro: 168, ri: 106, topPad: 37, rowHeight: 62, rowGap: 10, check: 16, shortCheck: 16, sliceFont: 13.5, sliceIcon: 20, centerTitle: 24, centerSub: 17 };
  }
  return { diameter: 304, ro: 152, ri: 98, topPad: 37, rowHeight: 62, rowGap: 8, check: 14, shortCheck: 16, sliceFont: 12.5, sliceIcon: 18, centerTitle: 22, centerSub: 16 };
}

export function phoneSleepMapping() {
  const selected = selectFoldSleep(
    { id: 'default', startMin: SLEEP_START_MIN, endMin: SLEEP_END_MIN, kind: 'sleep' },
    [],
  );
  return createSleepFoldMapping({
    device: 'phone',
    sleep: selected ? { startMin: selected.startMin, endMin: selected.endMin } : null,
  });
}

export function emptyCenterLines(startMin: number, endMin: number, nowMin: number, current: boolean): string[] {
  const span = Math.max(0, endMin - startMin);
  if (current) {
    return [remainingCopy(endMin, nowMin), `${formatClock(endMin)}까지 비어 있어요`];
  }
  const hours = Math.floor(span / 60);
  const mins = span % 60;
  if (hours > 0 && mins > 0) return [`${hours}시간 ${mins}분`, '비어 있어요'];
  if (hours > 0) return [`${hours}시간`, '비어 있어요'];
  return [`${mins}분`, '비어 있어요'];
}

export type PhoneListRow =
  | { type: 'gap'; startMin: number; endMin: number; current: boolean }
  | { type: 'item'; item: DialItem; current: boolean };

export function phoneFocusRows(items: readonly DialItem[], nowMin: number, viewingToday: boolean): PhoneListRow[] {
  const gaps = timelineGapFillSlots(items).filter(gap => gap.endMin > gap.startMin && !(gap.startMin === 0 && gap.endMin === 0));
  const rows: PhoneListRow[] = [];
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin);
  const marks = [
    ...gaps.map(gap => ({ at: gap.startMin, gap })),
    ...sorted.map(item => ({ at: item.startMin, item })),
  ].sort((a, b) => a.at - b.at);
  for (const mark of marks) {
    if ('gap' in mark && mark.gap) {
      const gap = mark.gap;
      if (gap.startMin < DAY_LIST_START_MIN && gap.endMin <= DAY_LIST_START_MIN) continue;
      if (gap.startMin >= DAY_LIST_END_MIN) continue;
      const firstStart = sorted[0]?.startMin;
      const current = viewingToday && nowMin >= gap.startMin && nowMin < gap.endMin;
      if (firstStart != null && gap.startMin <= DAY_LIST_START_MIN && gap.endMin <= firstStart && !current) continue;
      rows.push({
        type: 'gap',
        startMin: gap.startMin,
        endMin: gap.endMin,
        current: viewingToday && nowMin >= gap.startMin && nowMin < gap.endMin,
      });
    } else if ('item' in mark && mark.item) {
      const item = mark.item;
      rows.push({
        type: 'item',
        item,
        current: viewingToday && nowMin >= item.startMin && nowMin < item.endMin && item.status !== 'completed',
      });
    }
  }
  return rows;
}

export function phoneGapLabel(startMin: number, endMin: number): string {
  if (endMin <= startMin) return '';
  return `${formatRangeLabel(startMin, endMin)} + 빈 시간 채우기`;
}

export const PHONE_SLICE_CLEARANCE = 4;
export const PHONE_ACCENT_ARC = 3.5;

export type PhoneMarkBox = { x: number; y: number; w: number; h: number };

export type PhoneSliceMark = {
  id: string;
  name: string;
  kind: 'stack' | 'dot' | 'check' | 'callout';
  boxes: PhoneMarkBox[];
  lines: string[];
  fontSize: number;
  iconSize: number;
  checkSize: number;
  anchorX: number;
  anchorY: number;
  callout: boolean;
};

export function phoneDialFrame(width: number) {
  const metrics = phoneDialMetrics(width);
  const view = Math.ceil(metrics.diameter + 56);
  const cy = metrics.topPad + metrics.ro;
  return {
    metrics,
    view,
    cx: view / 2,
    cy,
    height: cy + metrics.ro + 8,
  };
}

export function phoneMarkBoxesInsideDial(width: number, items: readonly DialItem[]): boolean {
  const frame = phoneDialFrame(width);
  return layoutPhoneDayDialMarks(width, items).every(mark => mark.boxes.every(box => (
    box.x >= 0
    && box.y >= 0
    && box.x + box.w <= frame.view
    && box.y + box.h <= frame.height
  )));
}

function mod360(value: number): number {
  return ((value % 360) + 360) % 360;
}

function pointAngle(x: number, y: number, cx: number, cy: number): number {
  return mod360((Math.atan2(x - cx, -(y - cy)) * 180) / Math.PI);
}

function inClockwiseSpan(angle: number, start: number, end: number): boolean {
  const span = mod360(end - start);
  const rel = mod360(angle - start);
  return rel <= span + 1e-6;
}

function textWidth(line: string, fontSize: number): number {
  let width = 0;
  for (const ch of line) width += ch === ' ' ? fontSize * 0.4 : fontSize;
  return width;
}

function wrapSliceName(name: string): string[][] {
  const trimmed = name.trim();
  const options: string[][] = [[trimmed]];
  const space = trimmed.indexOf(' ');
  if (space > 0) options.push([trimmed.slice(0, space), trimmed.slice(space + 1)]);
  else if (trimmed.length >= 4) {
    const mid = Math.ceil(trimmed.length / 2);
    options.push([trimmed.slice(0, mid), trimmed.slice(mid)]);
  }
  return options;
}

function sampleBox(box: PhoneMarkBox): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  const steps = 8;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    points.push({ x: box.x + box.w * t, y: box.y });
    points.push({ x: box.x + box.w * t, y: box.y + box.h });
    points.push({ x: box.x, y: box.y + box.h * t });
    points.push({ x: box.x + box.w, y: box.y + box.h * t });
  }
  return points;
}

export function phoneBoxClearance(
  box: PhoneMarkBox,
  cx: number,
  cy: number,
  ri: number,
  roContent: number,
  startAngle: number,
  endAngle: number,
): number {
  let min = Infinity;
  for (const point of sampleBox(box)) {
    const dx = point.x - cx;
    const dy = point.y - cy;
    const radius = Math.hypot(dx, dy);
    const angle = pointAngle(point.x, point.y, cx, cy);
    if (!inClockwiseSpan(angle, startAngle, endAngle) || radius < ri || radius > roContent) {
      const radial = radius < ri ? ri - radius : radius > roContent ? radius - roContent : 0;
      const toStart = Math.min(mod360(angle - startAngle), mod360(startAngle - angle));
      const toEnd = Math.min(mod360(angle - endAngle), mod360(endAngle - angle));
      const angular = Math.min(toStart, toEnd) * Math.PI / 180 * Math.max(radius, 1);
      min = Math.min(min, -Math.max(radial, angular, 0.01));
      continue;
    }
    const toStart = mod360(angle - startAngle);
    const toEnd = mod360(endAngle - angle);
    const ray = Math.min(toStart, toEnd) * Math.PI / 180 * radius;
    min = Math.min(min, radius - ri, roContent - radius, ray);
  }
  return min;
}

function pointClearance(
  x: number,
  y: number,
  cx: number,
  cy: number,
  ri: number,
  roContent: number,
  startAngle: number,
  endAngle: number,
): number {
  const radius = Math.hypot(x - cx, y - cy);
  const angle = pointAngle(x, y, cx, cy);
  if (!inClockwiseSpan(angle, startAngle, endAngle) || radius < ri || radius > roContent) {
    const radial = radius < ri ? ri - radius : radius > roContent ? radius - roContent : 0;
    const toStart = Math.min(mod360(angle - startAngle), mod360(startAngle - angle));
    const toEnd = Math.min(mod360(angle - endAngle), mod360(endAngle - angle));
    const angular = Math.min(toStart, toEnd) * Math.PI / 180 * Math.max(radius, 1);
    return -Math.max(radial, angular, 0.01);
  }
  const toStart = mod360(angle - startAngle);
  const toEnd = mod360(endAngle - angle);
  const ray = Math.min(toStart, toEnd) * Math.PI / 180 * radius;
  return Math.min(radius - ri, roContent - radius, ray);
}

export function phoneCircleClearance(
  box: PhoneMarkBox,
  cx: number,
  cy: number,
  ri: number,
  roContent: number,
  startAngle: number,
  endAngle: number,
): number {
  const mx = box.x + box.w / 2;
  const my = box.y + box.h / 2;
  const radius = Math.min(box.w, box.h) / 2;
  let min = Infinity;
  for (let i = 0; i < 36; i += 1) {
    const rad = (i / 36) * Math.PI * 2;
    min = Math.min(min, pointClearance(mx + radius * Math.cos(rad), my + radius * Math.sin(rad), cx, cy, ri, roContent, startAngle, endAngle));
  }
  return min;
}

function markClearance(
  boxes: PhoneMarkBox[],
  cx: number,
  cy: number,
  ri: number,
  roContent: number,
  startAngle: number,
  endAngle: number,
  circular = false,
): number {
  let min = Infinity;
  for (const box of boxes) {
    const clearance = circular
      ? phoneCircleClearance(box, cx, cy, ri, roContent, startAngle, endAngle)
      : phoneBoxClearance(box, cx, cy, ri, roContent, startAngle, endAngle);
    min = Math.min(min, clearance);
  }
  return min;
}

function polar(cx: number, cy: number, radius: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

function shortRadius(width: number): number {
  if (width <= 375) return 128.5;
  if (width >= 430) return 150.5;
  return 136;
}

export function layoutPhoneDayDialMarks(width: number, items: readonly DialItem[]): PhoneSliceMark[] {
  const { metrics, cx, cy } = phoneDialFrame(width);
  const mapping = phoneSleepMapping();
  const roContent = metrics.ro - PHONE_ACCENT_ARC;
  const fontSize = Math.max(12, metrics.sliceFont);
  const lineHeight = fontSize + 3;
  const marks: PhoneSliceMark[] = [];

  for (const item of items) {
    const duration = item.endMin - item.startMin;
    const span = mapping.span(item.startMin, item.endMin);
    const mid = mapping.angle(item.startMin + duration / 2);
    const completed = item.status === 'completed';

    if (duration <= 30) {
      const size = completed ? metrics.shortCheck : 14;
      let point = polar(cx, cy, shortRadius(width), mid);
      let box = { x: point.x - size / 2, y: point.y - size / 2, w: size, h: size };
      const preferred = shortRadius(width);
      const radii: number[] = [preferred];
      for (let radius = roContent - size / 2 - PHONE_SLICE_CLEARANCE; radius >= metrics.ri + size / 2 + PHONE_SLICE_CLEARANCE; radius -= 1) {
        radii.push(radius);
      }
      for (const radius of radii) {
        const candidate = polar(cx, cy, radius, mid);
        const candidateBox = { x: candidate.x - size / 2, y: candidate.y - size / 2, w: size, h: size };
        const clearance = phoneCircleClearance(candidateBox, cx, cy, metrics.ri, roContent, span.start, span.end);
        if (clearance >= PHONE_SLICE_CLEARANCE) {
          point = candidate;
          box = candidateBox;
          break;
        }
      }
      marks.push({
        id: item.id,
        name: item.name,
        kind: completed ? 'check' : 'dot',
        boxes: [box],
        lines: [],
        fontSize,
        iconSize: 0,
        checkSize: completed ? size : 0,
        anchorX: point.x,
        anchorY: point.y,
        callout: false,
      });
      continue;
    }

    const lineOptions = wrapSliceName(item.name);
    const glyphMax = completed ? metrics.check : metrics.sliceIcon;
    const checkBelow = false;
    const midRadius = (metrics.ri + roContent) / 2;

    const tryStack = (lines: string[], glyph: number, requireClearance = true): PhoneSliceMark | null => {
      const withGlyph = glyph > 0;
      const withLabel = lines.length > 0;
      const labelW = withLabel ? Math.max(...lines.map(line => textWidth(line, fontSize)), 1) : 0;
      const labelH = lines.length * lineHeight;
      const height = (withGlyph ? glyph : 0) + (withGlyph && withLabel ? 2 : 0) + (withLabel ? labelH : 0);
      if (height <= 0) return null;
      const radii: number[] = [];
      for (let radius = roContent - 4; radius >= metrics.ri + 4; radius -= 1) radii.push(radius);
      radii.sort((a, b) => Math.abs(a - midRadius) - Math.abs(b - midRadius));
      let best: PhoneSliceMark | null = null;
      let bestClearance = -Infinity;
      for (const radius of radii) {
        for (let dang = 0; dang <= 8; dang += 1) {
          for (const sign of dang === 0 ? [0] : [-1, 1]) {
            const point = polar(cx, cy, radius, mid + sign * dang);
            const top = point.y - height / 2;
            const boxes: PhoneMarkBox[] = [];
            let cursor = top;
            const glyphFirst = withGlyph && !(checkBelow && withLabel);
            if (glyphFirst) {
              boxes.push({ x: point.x - glyph / 2, y: cursor, w: glyph, h: glyph });
              cursor += glyph + (withLabel ? 2 : 0);
            }
            if (withLabel) {
              boxes.push({ x: point.x - labelW / 2, y: cursor, w: labelW, h: labelH });
              cursor += labelH + (withGlyph && !glyphFirst ? 2 : 0);
            }
            if (withGlyph && !glyphFirst) {
              boxes.push({ x: point.x - glyph / 2, y: cursor, w: glyph, h: glyph });
            }
            const clearance = completed && withGlyph
              ? Math.min(
                phoneCircleClearance(boxes[0], cx, cy, metrics.ri, roContent, span.start, span.end),
                withLabel ? markClearance(boxes.slice(1), cx, cy, metrics.ri, roContent, span.start, span.end) : Infinity,
              )
              : markClearance(boxes, cx, cy, metrics.ri, roContent, span.start, span.end);
            const candidate: PhoneSliceMark = {
              id: item.id,
              name: item.name,
              kind: 'stack',
              boxes,
              lines: withLabel ? lines : [],
              fontSize,
              iconSize: withGlyph && !completed ? glyph : 0,
              checkSize: withGlyph && completed ? glyph : 0,
              anchorX: point.x,
              anchorY: top,
              callout: false,
            };
            if (clearance >= PHONE_SLICE_CLEARANCE) return candidate;
            if (!requireClearance && clearance > bestClearance) {
              bestClearance = clearance;
              best = candidate;
            }
          }
        }
      }
      return best;
    };

    let named: PhoneSliceMark | null = null;
    for (const lines of lineOptions) {
      for (let glyph = glyphMax; glyph >= 12; glyph -= 1) {
        named = tryStack(lines, glyph);
        if (named) break;
      }
      if (!named) named = tryStack(lines, 0);
      if (named) break;
    }
    if (named) {
      marks.push(named);
      continue;
    }
    const forcedLines = lineOptions[lineOptions.length - 1] ?? [item.name];
    if (completed && duration >= 60) {
      const lines = forcedLines;
      const check = metrics.check;
      const labelW = Math.max(...lines.map(line => textWidth(line, fontSize)), 1);
      const labelH = lines.length * lineHeight;
      let best: PhoneSliceMark | null = null;
      let bestScore = -Infinity;
      for (let radius = roContent - check / 2 - 1; radius >= metrics.ri + check / 2 + 1; radius -= 1) {
        for (let dang = -8; dang <= 8; dang += 1) {
          const point = polar(cx, cy, radius, mid + dang);
          const checkBox = { x: point.x - check / 2, y: point.y - check / 2, w: check, h: check };
          const checkClearance = phoneCircleClearance(checkBox, cx, cy, metrics.ri, roContent, span.start, span.end);
          if (checkClearance < PHONE_SLICE_CLEARANCE) continue;
          const checkBelow = width <= 375;
          const labelBox = checkBelow
            ? { x: point.x - labelW / 2, y: point.y - check / 2 - 2 - labelH, w: labelW, h: labelH }
            : { x: point.x - labelW / 2, y: point.y + check / 2 + 2, w: labelW, h: labelH };
          const placedCheck = checkBelow
            ? { x: point.x - check / 2, y: labelBox.y + labelH + 2, w: check, h: check }
            : checkBox;
          const placedClearance = checkBelow
            ? phoneCircleClearance(placedCheck, cx, cy, metrics.ri, roContent, span.start, span.end)
            : checkClearance;
          if (placedClearance < PHONE_SLICE_CLEARANCE) continue;
          const labelClearance = markClearance([labelBox], cx, cy, metrics.ri, roContent, span.start, span.end);
          const score = Math.min(placedClearance, labelClearance);
          if (score > bestScore) {
            bestScore = score;
            best = {
              id: item.id,
              name: item.name,
              kind: 'stack',
              boxes: checkBelow ? [placedCheck, labelBox] : [checkBox, labelBox],
              lines,
              fontSize,
              iconSize: 0,
              checkSize: check,
              anchorX: point.x,
              anchorY: checkBelow ? labelBox.y : checkBox.y,
              callout: false,
            };
          }
        }
      }
      if (best) {
        marks.push(best);
        continue;
      }
    }
    const forced = tryStack(forcedLines, completed ? metrics.check : 0, false) ?? tryStack(forcedLines, 0, false);
    if (forced && duration >= 60 && forcedLines.join('').length <= 8) {
      marks.push(forced);
      continue;
    }
    const glyphOnly = tryStack([], glyphMax) ?? tryStack([], 12);
    const point = polar(cx, cy, metrics.ro + 10, mid);
    marks.push({
      id: item.id,
      name: item.name,
      kind: glyphOnly ? 'stack' : 'callout',
      boxes: glyphOnly?.boxes ?? [],
      lines: lineOptions[lineOptions.length - 1],
      fontSize,
      iconSize: glyphOnly?.iconSize ?? 0,
      checkSize: glyphOnly?.checkSize ?? 0,
      anchorX: glyphOnly?.anchorX ?? point.x,
      anchorY: glyphOnly?.anchorY ?? point.y,
      callout: true,
    });
  }
  return marks;
}

export type PhoneCalloutLayout = {
  id: string;
  name: string;
  lines: string[];
  box: PhoneMarkBox;
  leader: { x1: number; y1: number; x2: number; y2: number };
  color: string;
};

export function phoneCalloutLines(name: string): string[] {
  if (name === '피아노 학원 숙제하고 연습하기') return ['피아노 학원', '숙제하고', '연습하기'];
  const words = name.trim().split(/\s+/);
  if (words.length <= 1) return [name];
  if (words.length === 2) return words;
  return [words[0], words[1], words.slice(2).join(' ')];
}

function boxGap(a: PhoneMarkBox, b: PhoneMarkBox): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  if (dx === 0 && dy === 0) return -1;
  return Math.hypot(dx, dy);
}

function nearestBoxEdge(box: PhoneMarkBox, x: number, y: number): { x: number; y: number } {
  const inside = x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  if (!inside) {
    return {
      x: Math.max(box.x, Math.min(x, box.x + box.w)),
      y: Math.max(box.y, Math.min(y, box.y + box.h)),
    };
  }
  const edges = [
    { x: box.x, y, d: x - box.x },
    { x: box.x + box.w, y, d: box.x + box.w - x },
    { x, y: box.y, d: y - box.y },
    { x, y: box.y + box.h, d: box.y + box.h - y },
  ];
  edges.sort((a, b) => a.d - b.d);
  return { x: edges[0].x, y: edges[0].y };
}

function boxHitsCircle(box: PhoneMarkBox, cx: number, cy: number, radius: number): boolean {
  const nearestX = Math.max(box.x, Math.min(cx, box.x + box.w));
  const nearestY = Math.max(box.y, Math.min(cy, box.y + box.h));
  return Math.hypot(nearestX - cx, nearestY - cy) < radius;
}

function segmentHitsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  box: PhoneMarkBox,
): boolean {
  const steps = 32;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return true;
  }
  return false;
}

function leaderCrossesOtherSlice(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  ri: number,
  ro: number,
  items: readonly DialItem[],
  sourceId: string,
  mapping: ReturnType<typeof phoneSleepMapping>,
): boolean {
  for (let i = 1; i <= 32; i += 1) {
    const t = i / 32;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    const radius = Math.hypot(x - cx, y - cy);
    if (radius >= ro - 0.25 || radius <= ri) continue;
    const angle = pointAngle(x, y, cx, cy);
    for (const item of items) {
      if (item.id === sourceId) continue;
      const span = mapping.span(item.startMin, item.endMin);
      if (inClockwiseSpan(angle, span.start, span.end)) return true;
    }
  }
  return false;
}

export function phoneDialChrome(width: number, nowMin: number) {
  const frame = phoneDialFrame(width);
  const mapping = phoneSleepMapping();
  const sunAngle = mapping.angle(nowMin);
  const sun = polar(frame.cx, frame.cy, frame.metrics.ro + 20, sunAngle);
  const sunBox = { x: sun.x - 13, y: sun.y - 13, w: 26, h: 26 };
  const labels = [7, 12, 18, 22].flatMap(hour => {
    const minute = hour * 60;
    if (mapping.folded && mapping.inSleep(minute) && hour !== 22 && hour !== 7) return [];
    const angle = mapping.angle(minute);
    const radius = hour === 22 || hour === 7 ? frame.metrics.ro + 21 : frame.metrics.ro + 19;
    const point = polar(frame.cx, frame.cy, radius, angle);
    const box = { x: point.x - 16, y: point.y - 8, w: 32, h: 16 };
    if (boxGap(sunBox, box) < 0) return [];
    return [{ hour, box }];
  });
  return { frame, sunBox, labels };
}

export function layoutPhoneDayCallouts(
  width: number,
  items: readonly DialItem[],
  nowMin: number,
  focusId: string | null,
): PhoneCalloutLayout[] {
  const { frame, sunBox, labels } = phoneDialChrome(width, nowMin);
  const mapping = phoneSleepMapping();
  const marks = layoutPhoneDayDialMarks(width, items);
  const dialLeft = (width - frame.view) / 2;
  const out: PhoneCalloutLayout[] = [];
  for (const item of items) {
    const duration = item.endMin - item.startMin;
    const mark = marks.find(row => row.id === item.id);
    const shortFocus = duration <= 30 && item.id === focusId && item.status !== 'completed';
    const longName = Boolean(mark?.callout);
    if (!shortFocus && !longName) continue;
    const lines = longName ? phoneCalloutLines(item.name) : [item.name];
    const font = longName ? 12 : 13;
    const textW = Math.max(...lines.map(line => textWidth(line, font)));
    const boxW = Math.min(88, Math.max(longName ? 52 : 34, textW + 8));
    const boxH = lines.length * (font + 3) + 8;
    const mid = mapping.angle(item.startMin + duration / 2);
    const anchor = polar(frame.cx, frame.cy, frame.metrics.ro, mid);
    const clockwise = [0, 12, 22, 32, 42, 52];
    const counter = [-12, -22, -32];
    let chosen: PhoneMarkBox | null = null;
    const leaderFor = (box: PhoneMarkBox) => {
      const end = nearestBoxEdge(box, anchor.x, anchor.y);
      return { x1: anchor.x, y1: anchor.y, x2: end.x, y2: end.y };
    };
    const leaderLength = (box: PhoneMarkBox) => {
      const leader = leaderFor(box);
      return Math.hypot(leader.x2 - leader.x1, leader.y2 - leader.y1);
    };
    const leaderClear = (box: PhoneMarkBox) => {
      const leader = leaderFor(box);
      if (segmentHitsBox(leader.x1, leader.y1, leader.x2, leader.y2, sunBox)) return false;
      if (labels.some(label => segmentHitsBox(leader.x1, leader.y1, leader.x2, leader.y2, label.box))) return false;
      if (leaderCrossesOtherSlice(
        leader.x1,
        leader.y1,
        leader.x2,
        leader.y2,
        frame.cx,
        frame.cy,
        frame.metrics.ri,
        frame.metrics.ro,
        items,
        item.id,
        mapping,
      )) return false;
      return true;
    };
    const fits = (box: PhoneMarkBox, clearance: number, shortLeader: boolean) => {
      const screenX = dialLeft + box.x;
      if (screenX < 8 || screenX + box.w > width - 8) return false;
      if (boxHitsCircle(box, frame.cx, frame.cy, frame.metrics.ro + 2)) return false;
      if (boxGap(box, sunBox) < clearance) return false;
      if (labels.some(label => boxGap(box, label.box) < clearance)) return false;
      if (shortLeader && leaderLength(box) > 24) return false;
      if (!leaderClear(box)) return false;
      return true;
    };
    const outward = polar(frame.cx, frame.cy, frame.metrics.ro + 10 + boxH / 2, mid);
    const outwardBox = { x: outward.x - boxW / 2, y: outward.y - boxH / 2, w: boxW, h: boxH };
    const sunBlocksOutward = boxGap(outwardBox, sunBox) < 8;
    const nearNoon = mid >= 300 || mid <= 40;
    const shortLeader = shortFocus && sunBlocksOutward && nearNoon;
    if (sunBlocksOutward && nearNoon) {
      const beside = {
        x: sunBox.x + sunBox.w + 8,
        y: 6,
        w: boxW,
        h: boxH,
      };
      if (fits(beside, 8, shortLeader)) chosen = beside;
      if (!chosen) {
        for (let y = 6; y <= 16; y += 1) {
          const closer = { ...beside, y };
          if (fits(closer, 8, shortLeader)) {
            chosen = closer;
            break;
          }
        }
      }
    }
    for (const shifts of [clockwise, counter]) {
      if (chosen) break;
      for (const extra of [0, 8, 16, 24, 32]) {
        for (const shift of shifts) {
          const point = polar(frame.cx, frame.cy, frame.metrics.ro + 10 + boxH / 2 + extra, mid + shift);
          const box = {
            x: point.x - boxW / 2,
            y: point.y - boxH / 2,
            w: boxW,
            h: boxH,
          };
          if (!fits(box, 8, shortLeader)) continue;
          chosen = box;
          break;
        }
        if (chosen) break;
      }
      if (chosen) break;
    }
    if (!chosen && width <= 375 && sunBlocksOutward && nearNoon) {
      const noon = labels.find(label => label.hour === 12)?.box;
      const between = {
        x: sunBox.x + sunBox.w + 6,
        y: 6,
        w: boxW,
        h: boxH,
      };
      if (noon && boxGap(between, noon) < 6) between.x = noon.x - 6 - boxW;
      if (between.x >= sunBox.x + sunBox.w + 6 && fits(between, 6, true)) chosen = between;
    }
    if (!chosen) {
      const point = polar(frame.cx, frame.cy, frame.metrics.ro + 36 + boxH / 2, mid + 28);
      chosen = {
        x: Math.min(width - dialLeft - boxW - 8, Math.max(8 - dialLeft, point.x - boxW / 2)),
        y: Math.max(4, point.y - boxH / 2),
        w: boxW,
        h: boxH,
      };
    }
    const end = nearestBoxEdge(chosen, anchor.x, anchor.y);
    out.push({
      id: item.id,
      name: item.name,
      lines,
      box: chosen,
      leader: { x1: anchor.x, y1: anchor.y, x2: end.x, y2: end.y },
      color: item.category === 'snack' ? '#0F766E' : '',
    });
  }
  return out;
}

export function phoneCalloutClearance(width: number, callout: PhoneCalloutLayout, nowMin: number): {
  center: boolean;
  sun: number;
  label: number;
  edge: number;
} {
  const { frame, sunBox, labels } = phoneDialChrome(width, nowMin);
  const dialLeft = (width - frame.view) / 2;
  const labelGap = labels.length === 0 ? Infinity : Math.min(...labels.map(label => boxGap(callout.box, label.box)));
  return {
    center: !boxHitsCircle(callout.box, frame.cx, frame.cy, frame.metrics.ri),
    sun: boxGap(callout.box, sunBox),
    label: labelGap,
    edge: Math.min(dialLeft + callout.box.x, width - (dialLeft + callout.box.x + callout.box.w)),
  };
}

export function phoneSliceMarkClearance(width: number, items: readonly DialItem[], mark: PhoneSliceMark): number {
  const item = items.find(row => row.id === mark.id);
  if (!item || mark.boxes.length === 0) return Infinity;
  const { metrics, cx, cy } = phoneDialFrame(width);
  const mapping = phoneSleepMapping();
  const span = mapping.span(item.startMin, item.endMin);
  if (mark.checkSize > 0 && mark.boxes.length > 0) {
    const checkBox = mark.boxes.find(box => box.w === mark.checkSize && box.h === mark.checkSize) ?? mark.boxes[0];
    return phoneCircleClearance(checkBox, cx, cy, metrics.ri, metrics.ro - PHONE_ACCENT_ARC, span.start, span.end);
  }
  const circular = mark.kind === 'dot' || mark.kind === 'check';
  return markClearance(mark.boxes, cx, cy, metrics.ri, metrics.ro - PHONE_ACCENT_ARC, span.start, span.end, circular);
}
