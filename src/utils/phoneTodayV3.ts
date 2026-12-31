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

export function phoneDialMetrics(width: number): PhoneDialMetrics {
  if (width <= 375) {
    return { diameter: 288, ro: 144, ri: 98, topPad: 33, rowHeight: 56, rowGap: 6, check: 12, shortCheck: 14, sliceFont: 11.5, sliceIcon: 15, centerTitle: 20, centerSub: 15 };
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
