import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CLOCK_SIDE_DEFAULT,
  COMPACT_MAX_WIDTH,
  DIAL_VISIBLE_HOURS,
  EXPANDED_MIN_WIDTH,
  FOCUS_LINE_RATIO,
  MINUTES_PER_DAY,
  PHONE_DIAL_RATIO,
  PHONE_FOCUS_RATIO,
  SHORT_ACTIVITY_MAX_MIN,
  SNAP_NOW_THRESHOLD_MIN,
  TABLET_CLOCK_RATIO,
  TABLET_LIST_RATIO,
  angleDegToMinute,
  buildDaySlots,
  countdownCopy,
  deskFocusCopy,
  dialHapticCrossed,
  dialLabelMode,
  dialRadiusForHeight,
  emptySlotAt,
  focusKindForSlot,
  formatClock,
  formatHourTick,
  layoutTodayMode,
  minuteToAngleDeg,
  minutesToDegrees,
  nextSlotAfter,
  nowMinutes,
  remainingCopy,
  snapBackState,
  sunClearancePx,
  verticalDialGeometry,
  verticalDialMinuteY,
  verticalDialVisibleHours,
  verticalDialVisibleSlots,
  dayClockCardinalLabelsFit,
  dayClockViewport,
  overviewClockSize,
  emptySlotFocusModel,
  hourTickClearsPoppedWedge,
  sunClearsHourTicks,
  timelineGapFillSlots,
  verticalHourTickLeft,
  verticalSunLayout,
  overnightSleepLabelMinute,
  clockRenderSlots,
  wedgeLabelPlacement,
  tabletDialDiameter,
  tabletDialRenderDiameter,
  tabletSplitClockWidth,
  wrapClockWedgeLabel,
  clockWedgeShowsLabel,
  wedgeArcLength,
  shortWedgeShowsIcon,
  fitClockWedgeLabel,
  resolveClockMarkCollisions,
  focusedLabelRadius,
  heroClockGeometry,
  dialDiameterFromAvailable,
  heroSunClearsOuterStroke,
  heroSunLayout,
  layoutPhoneDayClockMarks,
  phoneDayClockMarksContained,
  phoneClockBoxInsideWedge,
  phoneDayClockObstacles,
  polarPoint,
  resolvePhoneNeighborOverlaps,
  timelineCurrentItemId,
  timelineRowsFromCurrent,
  timelineScrollOffsetForCurrent,
  tabletTickClearanceGaps,
  phoneDayClockLabelBand,
  DAY_CLOCK_TICK_CLEARANCE,
  TODAY_HEADER_BUTTON_BOTTOM,
  TODAY_PHONE_CLOCK_TOP_INSET,
  TODAY_PHONE_FAB_HEIGHT,
  TODAY_PHONE_SCROLL_BOTTOM_INSET,
  TABLET_TAB_BAR_RESERVE,
  DAY_CLOCK_TICK_CLEARANCE_FIT,
  timelineCompletedBeforeCurrent,
  phoneOverviewScrollBottomInset,
  heroShortWedgeGlyph,
  phoneMarkLabelInnerClearance,
  phoneShortWedgeDotGap,
  phoneClockGeometry,
  phoneClockViewSize,
  phoneOverviewDoneClearance,
  phoneOverviewNextClearance,
  phoneOverviewScaledNextClearance,
  phoneMarkBoundaryClearance,
  phoneMarkLineBoxesInReadingOrder,
  PHONE_CENTER_BUTTON_HEIGHT,
  phoneBoxBoundaryGap,
  PHONE_RING_INNER_DIAMETER_MIN,
  DIAL_VISIBLE_HALF_MIN,
  PHONE_OVERVIEW_CLOCK,
  TABLET_PORTRAIT_CLOCK,
  type DialItem,
} from './todayDial';
import {
  CLOCK_POSITION_KEY,
  CLOCK_POSITION_OPTIONS,
  isClockSide,
  readClockPosition,
  writeClockPosition,
  type ClockPositionStorage,
} from './clockPosition';

class MemoryStorage implements ClockPositionStorage {
  values = new Map<string, string>();
  async getItem(key: string) { return this.values.get(key) ?? null; }
  async setItem(key: string, value: string) { this.values.set(key, value); }
}

const ITEMS: DialItem[] = [
  { id: 'math', name: '수학', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'short', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'meal' },
];

const PHONE_DAY_SEED: DialItem[] = [
  { id: 'math', name: '수학 문제집', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'snack', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'meal' },
  { id: 'dinner', name: '저녁', startMin: 19 * 60, endMin: 20 * 60, status: 'planned', category: 'meal' },
];

describe('1:1 angle and minute mapping', () => {
  it('maps one minute to a quarter degree and noon to the top', () => {
    assert.equal(minutesToDegrees(1), 0.25);
    assert.equal(minutesToDegrees(60), 15);
    assert.equal(minutesToDegrees(MINUTES_PER_DAY), 360);
    assert.equal(minuteToAngleDeg(12 * 60), 0);
    assert.equal(minuteToAngleDeg(18 * 60), 90);
    assert.equal(minuteToAngleDeg(0), 180);
    assert.equal(minuteToAngleDeg(6 * 60), 270);
  });

  it('round-trips every hour through angle and back', () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const minute = hour * 60;
      assert.equal(angleDegToMinute(minuteToAngleDeg(minute)), minute);
    }
    assert.equal(angleDegToMinute(minuteToAngleDeg(11 * 60 + 10)), 11 * 60 + 10);
  });
});

describe('vertical dial geometry', () => {
  it('shows about five hours at 1:1 scale and parks the focal line near 45.5%', () => {
    assert.equal(DIAL_VISIBLE_HOURS, 5);
    assert.equal(FOCUS_LINE_RATIO, 0.455);
    const radius = dialRadiusForHeight(700);
    const visibleArc = radius * minutesToDegrees(DIAL_VISIBLE_HOURS * 60) * Math.PI / 180;
    assert.ok(Math.abs(visibleArc - 700) < 1, String(visibleArc));
  });

  it('bleeds the outer arc past the right edge in the default right-handed layout', () => {
    const geo = verticalDialGeometry({
      width: 390,
      height: 700,
      side: 'right',
    });
    assert.equal(PHONE_FOCUS_RATIO, 0.62);
    assert.equal(PHONE_DIAL_RATIO, 0.38);
    assert.ok(geo.cx + geo.radius <= 390, 'outer arc stays inside the right edge');
    assert.ok(geo.cx - geo.radius >= 0, 'inner rim stays inside the left edge');
    assert.ok(geo.focalX < geo.cx, 'focal point sits on the inner left of the wheel');
    assert.equal(Math.round(geo.focalY), Math.round(700 * FOCUS_LINE_RATIO));
    assert.equal(geo.labelSide, 'left');
  });

  it('mirrors the arc to the left edge while keeping focus copy left-aligned', () => {
    const geo = verticalDialGeometry({
      width: 390,
      height: 700,
      side: 'left',
    });
    assert.ok(geo.cx - geo.radius >= 0, 'outer arc stays inside the left edge');
    assert.ok(geo.cx + geo.radius <= 390, 'inner rim stays inside the right edge');
    assert.ok(geo.focalX > geo.cx, 'focal point sits on the inner right of the wheel');
    assert.equal(geo.labelSide, 'right');
    assert.equal(geo.focusAlign, 'left');
    assert.equal(geo.pillSide, 'left');
  });
});

describe('four focus states', () => {
  const now = 11 * 60 + 10;

  it('marks the current activity as now', () => {
    const slot = buildDaySlots(ITEMS).find(s => s.kind === 'item' && s.item.id === 'tkd');
    assert.ok(slot);
    assert.equal(focusKindForSlot(slot, now, true), 'now');
    assert.equal(remainingCopy(12 * 60, now), '50분 남음');
  });

  it('marks a later activity as future when the dial is scrolled ahead', () => {
    const slot = buildDaySlots(ITEMS).find(s => s.kind === 'item' && s.item.id === 'read');
    assert.ok(slot);
    assert.equal(focusKindForSlot(slot, now, true), 'future');
    assert.equal(countdownCopy(14 * 60, now), '2시간 50분 뒤 시작');
  });

  it('marks a finished or missed activity as past', () => {
    const done = buildDaySlots(ITEMS).find(s => s.kind === 'item' && s.item.id === 'math');
    assert.ok(done);
    assert.equal(focusKindForSlot(done, now, true), 'past');
    const missed: DialItem = { id: 'late', name: '숙제', startMin: 8 * 60, endMin: 9 * 60, status: 'planned', category: 'study' };
    const missedSlot = buildDaySlots([missed, ...ITEMS]).find(s => s.kind === 'item' && s.item.id === 'late');
    assert.ok(missedSlot);
    assert.equal(focusKindForSlot(missedSlot, now, true), 'past');
  });

  it('marks a gap as an empty slot', () => {
    const gap = emptySlotAt(ITEMS, 13 * 60 + 20);
    assert.ok(gap);
    assert.equal(gap.kind, 'empty');
    assert.equal(gap.startMin, 13 * 60);
    assert.equal(gap.endMin, 14 * 60);
    assert.equal(focusKindForSlot(gap, now, true), 'empty');
  });
});

describe('snap-back pill', () => {
  it('hides while the focal minute is still now', () => {
    const snap = snapBackState(11 * 60 + 10, 11 * 60 + 10);
    assert.equal(snap.visible, false);
    assert.equal(snap.direction, null);
    assert.equal(snap.label, '');
  });

  it('points up when viewing a future time and down when viewing the past', () => {
    const future = snapBackState(14 * 60, 11 * 60 + 10);
    assert.equal(future.visible, true);
    assert.equal(future.direction, 'up');
    assert.equal(future.label, '↑ 지금 11:10');
    const past = snapBackState(9 * 60, 11 * 60 + 10);
    assert.equal(past.visible, true);
    assert.equal(past.direction, 'down');
    assert.equal(past.label, '↓ 지금 11:10');
  });

  it('treats a one-minute drift as still now', () => {
    assert.equal(SNAP_NOW_THRESHOLD_MIN, 1);
    assert.equal(snapBackState(11 * 60 + 11, 11 * 60 + 10).visible, false);
  });
});

describe('short activity icon-only rule', () => {
  it('hides the label for unfocused activities of 30 minutes or less', () => {
    assert.equal(SHORT_ACTIVITY_MAX_MIN, 30);
    assert.equal(dialLabelMode(30, false), 'icon');
    assert.equal(dialLabelMode(20, false), 'icon');
    assert.equal(dialLabelMode(30, true), 'full');
    assert.equal(dialLabelMode(90, false), 'full');
  });
});

describe('clock position preference', () => {
  it('defaults to the right and persists left or right', async () => {
    assert.equal(CLOCK_SIDE_DEFAULT, 'right');
    assert.equal(CLOCK_POSITION_KEY, '@iharu.clockPosition');
    assert.deepEqual(CLOCK_POSITION_OPTIONS.map(o => o.label), ['오른쪽 (기본)', '왼쪽']);
    const store = new MemoryStorage();
    assert.equal(await readClockPosition(store), 'right');
    await writeClockPosition(store, 'left');
    assert.equal(await readClockPosition(store), 'left');
    await writeClockPosition(store, 'right');
    assert.equal(await readClockPosition(store), 'right');
    assert.equal(isClockSide('원판'), false);
    store.values.set(CLOCK_POSITION_KEY, 'nope');
    assert.equal(await readClockPosition(store), 'right');
  });
});

describe('phone vs tablet layout mode', () => {
  it('uses the vertical dial on compact windows and split clock on wide landscape', () => {
    assert.equal(COMPACT_MAX_WIDTH, 600);
    assert.equal(EXPANDED_MIN_WIDTH, 840);
    assert.equal(layoutTodayMode(390, 844), 'phone');
    assert.equal(layoutTodayMode(599, 900), 'phone');
    assert.equal(layoutTodayMode(820, 1180), 'tabletStack');
    assert.equal(layoutTodayMode(1180, 820), 'tabletSplit');
    assert.equal(layoutTodayMode(744, 1133), 'tabletStack');
    assert.equal(layoutTodayMode(1133, 744), 'tabletSplit');
    assert.equal(TABLET_CLOCK_RATIO, 0.58);
    assert.equal(TABLET_LIST_RATIO, 0.42);
  });
});

describe('copy, slots, haptics, sun clearance', () => {
  it('formats clock labels and hour ticks in Korean', () => {
    assert.equal(formatClock(11 * 60 + 10), '11:10');
    assert.equal(formatHourTick(9), '9시');
    assert.equal(formatHourTick(0), '0시');
    assert.equal(nowMinutes(new Date(2026, 11, 25, 11, 10)), 11 * 60 + 10);
  });

  it('finds the next activity after the focused slot', () => {
    const next = nextSlotAfter(ITEMS, 12 * 60);
    assert.ok(next);
    assert.equal(next.name, '점심');
    const afterLunch = nextSlotAfter(ITEMS, 13 * 60);
    assert.ok(afterLunch);
    assert.equal(afterLunch.name, '독서');
  });

  it('fires a tick when the dial crosses a 30-minute mark or a block edge', () => {
    assert.equal(dialHapticCrossed(11 * 60 + 10, 11 * 60 + 20, ITEMS), false);
    assert.equal(dialHapticCrossed(11 * 60 + 20, 11 * 60 + 30, ITEMS), true);
    assert.equal(dialHapticCrossed(11 * 60 + 50, 12 * 60, ITEMS), true);
  });

  it('keeps 4 to 6 pt of air around the sun rays', () => {
    assert.ok(sunClearancePx() >= 4 && sunClearancePx() <= 6);
  });

  it('builds desk-focus copy from the current activity', () => {
    const copy = deskFocusCopy(ITEMS, 11 * 60 + 10);
    assert.equal(copy.title, '지금 태권도');
    assert.equal(copy.range, '10:30 ~ 12:00');
    assert.equal(copy.remaining, '50분 남음');
  });
});

describe('vertical dial direction, window, and iPad clock margins', () => {
  const focus = 11 * 60 + 10;

  it('puts earlier minutes above and later minutes below in both clock sides', () => {
    for (const side of ['right', 'left'] as const) {
      const geo = verticalDialGeometry({ width: 390, height: 700, side, focusMin: focus });
      const earlierY = verticalDialMinuteY(9 * 60, geo, side);
      const focusY = verticalDialMinuteY(focus, geo, side);
      const laterY = verticalDialMinuteY(14 * 60, geo, side);
      assert.ok(earlierY < focusY, `${side} earlier y ${earlierY} < focus ${focusY}`);
      assert.ok(laterY > focusY, `${side} later y ${laterY} > focus ${focusY}`);
    }
  });

  it('excludes opposite-hemisphere hours and blocks from vertical dial render data', () => {
    assert.equal(DIAL_VISIBLE_HALF_MIN, 210);
    const hours = verticalDialVisibleHours(focus);
    assert.ok(hours.includes(9) && hours.includes(14));
    assert.equal(hours.includes(0), false);
    assert.equal(hours.includes(1), false);
    assert.equal(hours.includes(22), false);
    assert.equal(hours.includes(23), false);
    const slots = verticalDialVisibleSlots(ITEMS, focus);
    assert.equal(slots.some(slot => slot.kind === 'item' && slot.item.id === 'tkd'), true);
    assert.equal(slots.some(slot => slot.startMin >= 20 * 60), false);
    for (const side of ['right', 'left'] as const) {
      const hoursForSide = verticalDialVisibleHours(focus);
      assert.deepEqual(hoursForSide, hours);
      void side;
    }
  });

  it('leaves enough iPad Option A clock margin for 6시 and 18시 labels', () => {
    const columnWidth = 1194 * 0.58;
    const columnHeight = 834 - 120;
    const view = dayClockViewport(columnWidth, columnHeight);
    assert.ok(view.pad >= 24);
    assert.equal(dayClockCardinalLabelsFit(columnWidth, columnHeight), true);
    const leftLabel = view.size / 2 - view.labelRadius - 18;
    const rightLabel = view.size / 2 + view.labelRadius + 18;
    assert.ok(leftLabel >= 0, String(leftLabel));
    assert.ok(rightLabel <= view.size, String(rightLabel));
  });

  it('restores overview clock diameters and keeps hour ticks off the popped wedge', () => {
    assert.equal(PHONE_OVERVIEW_CLOCK, 320);
    assert.equal(TABLET_PORTRAIT_CLOCK, 440);
    assert.equal(overviewClockSize('phone', 390), 320);
    assert.ok(overviewClockSize('phone', 390) >= 310 && overviewClockSize('phone', 390) <= 330);
    assert.ok(phoneClockGeometry(320).inner * 2 >= 196);
    assert.ok(phoneClockGeometry(overviewClockSize('phone', 390)).inner * 2 >= 196);
    assert.ok(Math.abs(overviewClockSize('tabletStack', 834) - 500) <= 4);
    assert.equal(verticalHourTickLeft('right', 390), 390 * 0.62 + 4);
    const fitted = verticalDialGeometry({ width: 390, height: 700, side: 'right' });
    assert.ok(verticalHourTickLeft('right', 390, fitted) >= fitted.cx - fitted.radius);
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(board.includes("overflow: 'hidden'"));
    assert.ok(board.includes('overviewClockSize'));
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    assert.equal(clock.includes('dayClockViewport(size, size)'), false);
    assert.ok(clock.includes('numberOfLines={1}') || board.includes('numberOfLines={1}'));
    const stage = readFileSync(join(process.cwd(), 'src/components/today/TodayFocusStage.tsx'), 'utf8');
    assert.equal(stage.includes('flex: 0'), false);
    assert.ok(stage.includes('flexGrow: 0'));
    assert.ok(stage.includes("flexBasis: 'auto'"));
    assert.ok(clock.includes('markLabelCompact'));
    assert.ok(clock.includes('compactClock ? 4 : 0'));
  });

  it('skips overnight gap-fill rows outside 07:00-22:00', () => {
    const gaps = timelineGapFillSlots(ITEMS);
    assert.equal(gaps.some(gap => gap.startMin < 7 * 60), false);
    assert.equal(gaps.some(gap => gap.endMin > 22 * 60), false);
    assert.equal(gaps.some(gap => gap.startMin === 0 && gap.endMin === 9 * 60), false);
  });
});

describe('r5 tick clearance, empty copy, and iPad portrait layout', () => {
  it('keeps hour ticks outside the popped wedge and sun off the tick column', () => {
    for (const side of ['right', 'left'] as const) {
      const geo = verticalDialGeometry({ width: 390, height: 700, side, focusMin: 11 * 60 + 10 });
      const tickLeft = verticalHourTickLeft(side, 390, geo);
      assert.ok(tickLeft >= 0 && tickLeft + 36 <= 390, `${side} tick on screen`);
      const sun = verticalSunLayout({
        geo,
        nowMin: 11 * 60 + 10,
        focusMin: 11 * 60 + 10,
        side,
        width: 390,
        height: 700,
      });
      assert.equal(sun.visible, true);
      assert.ok(sun.left >= 0 && sun.left + 32 <= 390, `${side} sun on screen`);
      const rim = sun.left + 16;
      const outer = side === 'right' ? geo.cx - (geo.radius + 6) : geo.cx + (geo.radius + 6);
      assert.ok(Math.abs(rim - outer) < 2, `${side} sun rim ${rim} vs ${outer}`);
    }
    const geo = verticalDialGeometry({ width: 390, height: 700, side: 'right', focusMin: 14 * 60 + 30 });
    const edge = wedgeLabelPlacement({
      geo,
      side: 'right',
      width: 390,
      height: 700,
      midMin: 16 * 60 + 45,
      focused: false,
      labelHeight: 48,
    });
    if (edge) {
      assert.ok(edge.x >= 0 && edge.x <= 390);
      assert.ok(edge.y >= 0 && edge.y <= 700);
    }
    assert.equal(overnightSleepLabelMinute(clockRenderSlots(ITEMS)), 180);
  });

  it('keeps focused wedge labels inside the fill and hides off-screen edge labels', () => {
    for (const side of ['right', 'left'] as const) {
      const geo = verticalDialGeometry({ width: 390, height: 700, side, focusMin: 11 * 60 + 10 });
      const label = wedgeLabelPlacement({
        geo,
        side,
        width: 390,
        height: 700,
        midMin: 11 * 60 + 15,
        focused: true,
        labelHeight: 48,
      });
      assert.ok(label, side);
      const outer = geo.radius + 6;
      const dist = Math.hypot(label.x - geo.cx, label.y - geo.cy);
      assert.ok(dist >= geo.innerRadius && dist <= outer, side);
      assert.ok(label.x >= 0 && label.x <= 390, side);
      if (side === 'right') assert.ok(label.x <= 390 - 36, 'right focused label stays on screen');
      if (side === 'left') assert.ok(label.x >= 36, 'left focused label stays on screen');
      assert.ok(label.y >= 40 && label.y <= 660, side);
      const rimX = side === 'right' ? geo.cx - outer : geo.cx + outer;
      assert.ok(Math.abs(label.x - rimX) >= 8, `${side} label stays off the rim`);
      const sun = verticalSunLayout({
        geo,
        nowMin: 11 * 60 + 10,
        focusMin: 11 * 60 + 10,
        side,
        width: 390,
        height: 700,
      });
      const sunGap = Math.hypot(label.x - (sun.left + 16), label.y - (sun.top + 16));
      assert.ok(sunGap >= 16, `${side} sun gap ${sunGap}`);
    }
    const scrolled = verticalDialGeometry({ width: 390, height: 700, side: 'right', focusMin: 14 * 60 + 30 });
    const scrolledLabel = wedgeLabelPlacement({
      geo: scrolled,
      side: 'right',
      width: 390,
      height: 700,
      midMin: 16 * 60 + 45,
      focused: false,
      labelHeight: 48,
    });
    if (scrolledLabel) {
      assert.ok(scrolledLabel.x >= 0 && scrolledLabel.x <= 390);
      assert.ok(scrolledLabel.y >= 0 && scrolledLabel.y <= 700);
    }
    const lunch = wedgeLabelPlacement({
      geo: verticalDialGeometry({ width: 390, height: 700, side: 'right', focusMin: 11 * 60 + 10 }),
      side: 'right',
      width: 390,
      height: 700,
      midMin: 12 * 60 + 30,
      focused: false,
      labelHeight: 48,
    });
    assert.ok(lunch);
  });

  it('never duplicates empty-slot title or time range', () => {
    const model = emptySlotFocusModel({ kind: 'empty', startMin: 13 * 60, endMin: 14 * 60 });
    assert.equal(model.status, '비어 있는 시간');
    assert.equal(model.title, '빈 시간');
    assert.equal(model.range, '13:00 ~ 14:00');
    assert.equal(model.detail, '1시간 비어 있어요');
    assert.notEqual(model.title, model.range);
    assert.notEqual(model.detail, model.range);
    assert.notEqual(model.status, model.title);
  });

  it('iPad portrait puts the CTA in the clock and drops the duplicate focus block and add button', () => {
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(board.includes("mode === 'tabletStack' && current"));
    assert.ok(board.includes("mode === 'tabletStack' ? null : stage(true, true)"));
    assert.ok(board.includes("mode === 'tabletStack' ? null : ("));
    assert.ok(board.includes('+ 일정 추가') || readFileSync(join(process.cwd(), 'src/components/today/TodayTimelinePanel.tsx'), 'utf8').includes('+ 일정 추가'));
  });
});

describe('today dial wiring', () => {
  const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

  it('Today screen mounts the redesigned dial layouts and keeps celebration', () => {
    const today = read('src/screens/TodayScreen.tsx');
    assert.ok(today.includes('TodayDialBoard'));
    assert.ok(today.includes('layoutTodayMode'));
    assert.ok(today.includes('<CelebrationModal'));
    assert.ok(today.includes('완료했어요'));
    assert.equal(today.includes('expo-keep-awake'), false);
  });

  it('settings exposes 시계 위치 without calling it 원판', () => {
    const profile = read('src/screens/ProfileScreen.tsx');
    assert.ok(profile.includes('시계 위치'));
    assert.ok(profile.includes('오른쪽 (기본)'));
    assert.ok(profile.includes('왼쪽'));
    assert.equal(profile.includes('원판'), false);
  });

  it('vertical dial keeps labels horizontal and uses guarded haptics', () => {
    const dial = read('src/components/today/VerticalRotatingDial.tsx');
    assert.ok(dial.includes('playSelectionTick'));
    assert.equal(dial.includes('rotate('), false);
    assert.ok(dial.includes('dialHapticCrossed'));
  });
});

describe('iPad hero dial diameter and wedge labels', () => {
  it('sizes 11-inch and 13-inch iPad dials from the available-space formula', () => {
    assert.equal(dialDiameterFromAvailable(692.52, 714) , Math.min(692.52 - 104, 714 - 104));
    const split = tabletDialDiameter('split', 1194, 834);
    const focus = tabletDialDiameter('focus', 1194, 834);
    const portrait = tabletDialDiameter('portrait', 834, 1194);
    assert.ok(Math.abs(split - 580) <= 12, `split ${split}`);
    assert.ok(Math.abs(focus - 610) <= 8, `focus ${focus}`);
    assert.ok(focus <= 620, `focus cap ${focus}`);
    assert.ok(Math.abs(portrait - 500) <= 4, `portrait ${portrait}`);
    const splitRender = tabletDialRenderDiameter('split', 1194, 834);
    const focusRender = tabletDialRenderDiameter('focus', 1194, 834);
    assert.ok(focusRender >= splitRender + 16, `focus ${focusRender} split ${splitRender}`);
    assert.ok(tabletDialRenderDiameter('focus', 1366, 1024) >= tabletDialRenderDiameter('split', 1366, 1024) + 16);
    const sun = heroSunLayout(splitRender, 11 * 60 + 10);
    assert.ok(sun.centerRadius - sun.haloRadius >= sun.radius + 6);
    assert.ok(heroSunClearsOuterStroke(splitRender, 11 * 60 + 10));
    assert.ok(heroSunClearsOuterStroke(focusRender, 12 * 60));
    assert.ok(heroSunClearsOuterStroke(tabletDialRenderDiameter('portrait', 834, 1194), 11 * 60 + 10));
    const split13 = tabletDialDiameter('split', 1366, 1024);
    const focus13 = tabletDialDiameter('focus', 1366, 1024);
    const portrait13 = tabletDialDiameter('portrait', 1024, 1366);
    assert.ok(split13 > split, `13-inch split ${split13}`);
    assert.ok(focus13 > focus, `13-inch focus ${focus13}`);
    assert.ok(portrait13 > portrait, `13-inch portrait ${portrait13}`);
    assert.ok(tabletSplitClockWidth(1194) >= 1194 - Math.max(480, 1194 * 0.42) - 0.01);
    assert.ok(1194 - tabletSplitClockWidth(1194, split) >= 480);
    const ring = heroClockGeometry(portrait);
    assert.ok(ring.inner * 2 >= portrait * 0.6);
    assert.ok(Math.abs(ring.thickness - portrait * 0.19) < 0.01);
  });

  it('wraps hour-or-longer wedge names and hides labels under one hour', () => {
    assert.equal(clockWedgeShowsLabel(60), true);
    assert.equal(clockWedgeShowsLabel(59), false);
    assert.deepEqual(wrapClockWedgeLabel('수학 문제집'), ['수학', '문제집']);
    assert.deepEqual(wrapClockWedgeLabel('태권도'), ['태권도']);
    assert.equal(ITEMS.some(item => item.endMin - item.startMin < 60), true);
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    assert.equal(clock.includes('수학 문'), false);
    assert.ok(clock.includes('fitClockWedgeLabel'));
    assert.ok(clock.includes('shortWedgeShowsIcon'));
    assert.ok(clock.includes('resolveClockMarkCollisions'));
  });

  it('hides a short wedge icon when the arc is shorter than the icon plus 8pt', () => {
    const radius = 102.5;
    const icon = 20;
    assert.ok(wedgeArcLength(radius, 30) < icon + 8);
    assert.equal(shortWedgeShowsIcon(30, radius, icon), false);
    assert.equal(shortWedgeShowsIcon(90, radius, icon), true);
    assert.equal(shortWedgeShowsIcon(180, radius, icon), true);
  });

  it('drops the shorter wedge icon when marks are closer than 4pt', () => {
    const resolved = resolveClockMarkCollisions([
      { id: 'play', durationMin: 90, completed: false, showCheck: false, showIcon: true, lines: ['자유놀이'], fontSize: 12, x: 40, y: 40, width: 48, height: 36 },
      { id: 'snack', durationMin: 30, completed: false, showCheck: false, showIcon: true, lines: [], fontSize: 12, x: 70, y: 40, width: 20, height: 20 },
    ]);
    assert.equal(resolved.find(mark => mark.id === 'snack')?.showIcon, false);
    assert.equal(resolved.find(mark => mark.id === 'play')?.showIcon, true);
    const clear = resolveClockMarkCollisions([
      { id: 'play', durationMin: 90, completed: false, showCheck: false, showIcon: true, lines: ['자유놀이'], fontSize: 12, x: 20, y: 20, width: 40, height: 32 },
      { id: 'read', durationMin: 60, completed: false, showCheck: false, showIcon: true, lines: ['독서'], fontSize: 12, x: 90, y: 20, width: 28, height: 32 },
    ]);
    assert.equal(clear.every(mark => mark.showIcon), true);
  });

  it('wraps iPhone 24h labels to two lines instead of ellipsis', () => {
    const wrapped = fitClockWedgeLabel('수학 문제집', 52, 12, 11);
    assert.deepEqual(wrapped?.lines, ['수학', '문제집']);
    assert.ok((wrapped?.fontSize ?? 0) >= 11);
    assert.equal(fitClockWedgeLabel('아주아주아주긴이름입니다', 20, 12, 11), null);
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    assert.equal(clock.includes('수학 문'), false);
    assert.ok(clock.includes('minFont = hero ? 13 : 11'));
  });

  it('keeps the completion check and every 60-minute wedge icon', () => {
    const resolved = resolveClockMarkCollisions([
      { id: 'math', durationMin: 60, completed: true, showCheck: true, showIcon: false, lines: ['수학', '문제집'], fontSize: 12, x: 40, y: 30, width: 52, height: 48 },
      { id: 'tkd', durationMin: 90, completed: false, showCheck: false, showIcon: true, lines: ['태권도'], fontSize: 12, x: 62, y: 36, width: 48, height: 36 },
      { id: 'lunch', durationMin: 60, completed: false, showCheck: false, showIcon: true, lines: ['점심'], fontSize: 12, x: 80, y: 70, width: 36, height: 36 },
      { id: 'read', durationMin: 60, completed: false, showCheck: false, showIcon: true, lines: ['독서'], fontSize: 12, x: 96, y: 78, width: 36, height: 36 },
    ]);
    assert.equal(resolved.find(mark => mark.id === 'math')?.showCheck, true);
    assert.equal(resolved.find(mark => mark.id === 'lunch')?.showIcon, true);
    assert.equal(resolved.find(mark => mark.id === 'read')?.showIcon, true);
    assert.ok(focusedLabelRadius(102.5, 121.6, true) <= 102.5 - 4);
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    assert.ok(clock.includes('mark.showCheck'));
    assert.ok(clock.includes('duration >= 60'));
  });

  it('leaves iPhone overview and vertical dial dimensions unchanged', () => {
    assert.equal(PHONE_OVERVIEW_CLOCK, 320);
    assert.equal(overviewClockSize('phone', 390), 320);
    assert.equal(overviewClockSize('phone', 375), 320);
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(board.includes("overviewClockSize('phone', width, height + bottomInset)"));
    assert.ok(board.includes('heroDiameter={portrait ? clockSize : undefined}'));
    const dial = readFileSync(join(process.cwd(), 'src/components/today/VerticalRotatingDial.tsx'), 'utf8');
    assert.ok(dial.includes('size={24}'));
  });

  it('keeps every iPhone 24h mark inside its wedge and clear of ticks and the sun', () => {
    const size = PHONE_OVERVIEW_CLOCK;
    const nowMin = 11 * 60 + 10;
    const viewSize = phoneClockViewSize(size);
    const radius = phoneClockGeometry(size).radius;
    const inner = phoneClockGeometry(size).inner;
    const cx = viewSize / 2;
    const cy = viewSize / 2;
    assert.equal(phoneDayClockMarksContained(size, PHONE_DAY_SEED, nowMin, 'tkd'), true);
    const marks = layoutPhoneDayClockMarks(size, PHONE_DAY_SEED, 'tkd', nowMin);
    const obstacles = phoneDayClockObstacles(size, nowMin);
    const math = marks.find(mark => mark.id === 'math');
    const lunch = marks.find(mark => mark.id === 'lunch');
    const snack = marks.find(mark => mark.id === 'snack');
    assert.equal(math?.showCheck, true);
    assert.ok((lunch?.lines.length ?? 0) > 0);
    assert.ok((lunch?.iconSize ?? 0) >= 16 || lunch?.showIcon === false);
    assert.ok(snack?.showIcon || snack?.showDot);
    assert.deepEqual(marks.find(mark => mark.id === 'play')?.lines, ['자유놀이']);
    for (const item of PHONE_DAY_SEED) {
      if (item.endMin - item.startMin < 60) continue;
      assert.ok((marks.find(mark => mark.id === item.id)?.lines.length ?? 0) > 0, item.name);
    }
    for (const mark of marks) {
      for (const box of mark.boxes) {
        if (mark.endMin - mark.startMin < 60 || box.height !== 12) {
          assert.equal(
            phoneClockBoxInsideWedge(box, cx, cy, inner, radius, mark.startMin, mark.endMin),
            true,
            `${mark.id} box escaped its wedge`,
          );
        }
        for (const obstacle of obstacles) {
          const overlap = box.x < obstacle.x + obstacle.width
            && box.x + box.width > obstacle.x
            && box.y < obstacle.y + obstacle.height
            && box.y + box.height > obstacle.y;
          assert.equal(overlap, false, `${mark.id} overlapped a tick or the sun`);
        }
      }
    }
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    assert.ok(clock.includes('layoutPhoneDayClockMarks'));
    assert.ok(clock.includes('phoneClockMarkStackHeight'));
  });

  it('leaves iPad hero clock mark layout unchanged', () => {
    const diameter = 580.52;
    const geometry = heroClockGeometry(diameter);
    const viewSize = diameter + 72;
    const cx = viewSize / 2;
    const cy = viewSize / 2;
    const iconSize = 24;
    const markWidth = 78;
    const baseFont = 15;
    const minFont = 13;
    const lineHeight = 18;
    const marks = resolveClockMarkCollisions(clockRenderSlots(PHONE_DAY_SEED).flatMap((slot) => {
      if (slot.kind !== 'item') return [];
      const duration = slot.endMin - slot.startMin;
      const mid = (slot.startMin + slot.endMin) / 2;
      const labelRadius = focusedLabelRadius((geometry.radius + geometry.inner) / 2, geometry.radius, false);
      const point = polarPoint(cx, cy, labelRadius, minuteToAngleDeg(mid));
      const wantsLabel = clockWedgeShowsLabel(duration);
      const fitted = wantsLabel ? fitClockWedgeLabel(slot.item.name, markWidth - 4, baseFont, minFont) : null;
      const lines = fitted?.lines ?? [];
      const completed = slot.item.status === 'completed';
      const showCheck = completed;
      const shortGlyph = duration < 60 && !completed ? heroShortWedgeGlyph(duration, labelRadius) : null;
      const showIcon = !completed && (duration >= 60 || (!!shortGlyph && !shortGlyph.showDot));
      return [{
        id: slot.item.id,
        durationMin: duration,
        completed,
        showCheck,
        showIcon,
        lines,
        fontSize: fitted?.fontSize ?? baseFont,
        x: point.x,
        y: point.y,
        width: showCheck || showIcon || lines.length > 0 ? markWidth : 0,
        height: (showCheck || showIcon ? (shortGlyph?.iconSize ?? iconSize) : 0) + lines.length * lineHeight,
      }];
    }));
    const snapshot = marks.map(mark => ({
      id: mark.id,
      showCheck: mark.showCheck,
      showIcon: mark.showIcon,
      lines: mark.lines,
      fontSize: mark.fontSize,
      x: Number(mark.x.toFixed(3)),
      y: Number(mark.y.toFixed(3)),
      width: mark.width,
      height: mark.height,
    }));
    assert.deepEqual(snapshot, [
      { id: 'math', showCheck: true, showIcon: false, lines: ['수학', '문제집'], fontSize: 15, x: 183.134, y: 139.734, width: 78, height: 60 },
      { id: 'tkd', showCheck: false, showIcon: true, lines: ['태권도'], fontSize: 15, x: 280.392, y: 95.667, width: 78, height: 42 },
      { id: 'lunch', showCheck: false, showIcon: true, lines: ['점심'], fontSize: 15, x: 362.389, y: 92.983, width: 78, height: 42 },
      { id: 'read', showCheck: false, showIcon: true, lines: ['독서'], fontSize: 15, x: 469.386, y: 139.734, width: 78, height: 42 },
      { id: 'play', showCheck: false, showIcon: true, lines: ['자유놀이'], fontSize: 15, x: 548.893, y: 250.686, width: 78, height: 42 },
      { id: 'snack', showCheck: false, showIcon: true, lines: [], fontSize: 15, x: 560.867, y: 310.883, width: 78, height: 24 },
      { id: 'dinner', showCheck: false, showIcon: true, lines: ['저녁'], fontSize: 15, x: 543.474, y: 416.233, width: 78, height: 42 },
    ]);
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    assert.ok(clock.includes('hero ? resolveClockMarkCollisions'));
    assert.ok(clock.includes('heroDiameter'));
    assert.ok(clock.includes('mark.y - (hero ? 24 : 20)'));
    assert.equal(clock.includes('layoutPhoneDayClockMarks(size, items, focusId, nowMin, fitWidth)'), true);
  });

  it('sizes dials from available height so tick labels clear header buttons and the tab bar by 24pt', () => {
    const split11 = tabletDialRenderDiameter('split', 1194, 834);
    const focus11 = tabletDialRenderDiameter('focus', 1194, 834);
    const split13 = tabletDialRenderDiameter('split', 1366, 1024);
    const focus13 = tabletDialRenderDiameter('focus', 1366, 1024);
    assert.equal(split13, 604);
    assert.equal(focus13, 620);
    assert.ok(split11 < 580.52, `11 split ${split11}`);
    assert.ok(focus11 >= split11 + 16, `focus ${focus11} split ${split11}`);
    for (const [kind, diameter, height] of [
      ['split', split11, 834],
      ['focus', focus11, 834],
      ['split', split13, 1024],
      ['focus', focus13, 1024],
      ['portrait', tabletDialRenderDiameter('portrait', 834, 1194), 1194],
    ] as const) {
      const gaps = tabletTickClearanceGaps(kind, diameter, height);
      const need = kind === 'portrait' ? DAY_CLOCK_TICK_CLEARANCE : DAY_CLOCK_TICK_CLEARANCE_FIT;
      assert.ok(gaps.top >= need, `${kind} ${height} top ${gaps.top}`);
      if (kind !== 'portrait') assert.ok(gaps.bottom >= need, `${kind} ${height} bottom ${gaps.bottom}`);
    }
    const phone = overviewClockSize('phone', 393, 852);
    assert.equal(phone, 320);
    const phoneTop = TODAY_HEADER_BUTTON_BOTTOM + TODAY_PHONE_CLOCK_TOP_INSET + phoneDayClockLabelBand(phone).top;
    assert.ok(phoneTop - TODAY_HEADER_BUTTON_BOTTOM >= DAY_CLOCK_TICK_CLEARANCE, `phone top ${phoneTop - TODAY_HEADER_BUTTON_BOTTOM}`);
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(board.includes('TODAY_PHONE_CLOCK_TOP_INSET'));
  });

  it('scrolls a vertical Today list so the in-progress row is first', () => {
    assert.equal(timelineCurrentItemId(PHONE_DAY_SEED, 11 * 60 + 10, true), 'tkd');
    assert.equal(timelineScrollOffsetForCurrent(148), 148);
    assert.equal(timelineScrollOffsetForCurrent(-12), 0);
    assert.deepEqual(timelineRowsFromCurrent(['math', 'tkd', 'lunch'], 1), ['tkd', 'lunch']);
    assert.deepEqual(timelineRowsFromCurrent(['math', 'tkd'], -1), ['math', 'tkd']);
    const panel = readFileSync(join(process.cwd(), 'src/components/today/TodayTimelinePanel.tsx'), 'utf8');
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(panel.includes('timelineScrollOffsetForCurrent'));
    assert.ok(panel.includes('onContentSizeChange={scrollCurrentToTop}'));
    assert.ok(panel.includes('timelineRowsFromCurrent'));
    assert.equal((board.match(/scrollToCurrentOnMount/g) ?? []).length >= 2, true);
  });

  it('hides a 30-minute wedge icon before a neighboring label and keeps a 4pt gap', () => {
    const play: Parameters<typeof resolvePhoneNeighborOverlaps>[0][number] = {
      id: 'play',
      startMin: 16 * 60,
      endMin: 17 * 60 + 30,
      showCheck: false,
      showIcon: true,
      showDot: false,
      iconSize: 20,
      lines: ['자유놀이'],
      fontSize: 12,
      x: 250,
      y: 140,
      boxes: [
        { x: 240, y: 120, width: 20, height: 20 },
        { x: 226, y: 142, width: 48, height: 16 },
      ],
    };
    const snack: typeof play = {
      id: 'snack',
      startMin: 17 * 60 + 30,
      endMin: 18 * 60,
      showCheck: false,
      showIcon: true,
      showDot: false,
      iconSize: 20,
      lines: [],
      fontSize: 12,
      x: 262,
      y: 156,
      boxes: [{ x: 252, y: 146, width: 20, height: 20 }],
    };
    const resolved = resolvePhoneNeighborOverlaps([play, snack]);
    assert.equal(resolved.find(mark => mark.id === 'snack')?.showIcon ?? false, false);
    assert.deepEqual(resolved.find(mark => mark.id === 'play')?.lines, ['자유놀이']);
    const laidOut = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10);
    assert.ok(laidOut.find(mark => mark.id === 'snack')?.showIcon || laidOut.find(mark => mark.id === 'snack')?.showDot);
    assert.deepEqual(laidOut.find(mark => mark.id === 'play')?.lines, ['자유놀이']);
    for (let i = 0; i < laidOut.length; i += 1) {
      for (let j = i + 1; j < laidOut.length; j += 1) {
        for (const a of laidOut[i].boxes) {
          for (const b of laidOut[j].boxes) {
            const dx = Math.max(0, Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width)));
            const dy = Math.max(0, Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height)));
            const gap = dx === 0 && dy === 0 ? 0 : Math.hypot(dx, dy);
            assert.ok(gap >= 4, `${laidOut[i].id}/${laidOut[j].id} gap ${gap}`);
          }
        }
      }
    }
  });

  it('keeps iPhone 24h content above the tab bar and moves add into the header', () => {
    assert.equal(TODAY_PHONE_FAB_HEIGHT, 44);
    assert.equal(phoneOverviewScrollBottomInset(102), 118);
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(board.includes('phoneOverviewScrollBottomInset(bottomInset)'));
    assert.ok(board.includes("accessibilityLabel=\"일정 추가\""));
    assert.equal(board.includes('styles.bottomBar, clockSide === \'left\' && styles.bottomBarLeft, { paddingBottom: 16, marginBottom: 8 }'), false);
    const headerAdd = board.indexOf('+ 일정');
    const toggle = board.indexOf('세로 시계');
    assert.ok(headerAdd >= 0 && toggle > headerAdd);
    assert.equal(TABLET_TAB_BAR_RESERVE >= 76, true);
  });

  it('keeps iPad 11 tick-label glyphs at least 26pt from header buttons and the tab bar', () => {
    const split = tabletDialRenderDiameter('split', 1194, 834);
    const focus = tabletDialRenderDiameter('focus', 1194, 834);
    assert.equal(tabletDialRenderDiameter('split', 1366, 1024), 604);
    assert.ok(tabletTickClearanceGaps('split', split, 834).top >= 26);
    assert.ok(tabletTickClearanceGaps('split', split, 834).bottom >= 26);
    assert.ok(tabletTickClearanceGaps('focus', focus, 834).top >= 26);
  });

  it('keeps a 1h-or-longer name when the neighbor is a 30-minute wedge', () => {
    const marks = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10);
    assert.deepEqual(marks.find(mark => mark.id === 'play')?.lines, ['자유놀이']);
    const snack = marks.find(mark => mark.id === 'snack');
    assert.ok(snack?.showIcon || snack?.showDot);
    assert.equal(heroShortWedgeGlyph(30, 80).iconSize >= 14 || heroShortWedgeGlyph(30, 80).showDot, true);
  });

  it('collapses earlier completed rows behind a 완료 count and keeps portrait list above the tab bar', () => {
    assert.equal(timelineCompletedBeforeCurrent(PHONE_DAY_SEED, 11 * 60 + 10, true).length, 1);
    const panel = readFileSync(join(process.cwd(), 'src/components/today/TodayTimelinePanel.tsx'), 'utf8');
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(panel.includes('완료 ${completedBefore.length}개'));
    assert.ok(board.includes('paddingBottom: bottomInset'));
  });

  it('puts the iPhone date and count on a second header line', () => {
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(board.includes('phoneHeaderTop'));
    assert.ok(board.includes('phoneHeaderMeta'));
    const top = board.indexOf('phoneHeaderTop');
    const meta = board.indexOf('phoneHeaderMeta');
    const today = board.indexOf("viewingToday ? '오늘' : '일정'");
    assert.ok(top >= 0 && today > top && meta > today);
    assert.ok(board.includes('completionCountLabel(completedCount, totalCount)'));
  });

  it('places the next-activity line above the complete button', () => {
    const stage = readFileSync(join(process.cwd(), 'src/components/today/TodayFocusStage.tsx'), 'utf8');
    const next = stage.indexOf('다음 ${nextItem.startTime');
    const done = stage.indexOf('accessibilityLabel="완료했어요"');
    const track = stage.indexOf('styles.track');
    assert.ok(track >= 0 && next > track && done > next);
    assert.equal(phoneOverviewScrollBottomInset(102), 118);
  });

  it('anchors the completed-row expansion at the top of the iPad list', () => {
    const panel = readFileSync(join(process.cwd(), 'src/components/today/TodayTimelinePanel.tsx'), 'utf8');
    assert.ok(panel.includes('if (completedOpen)'));
    assert.ok(panel.includes('scrollTo({ y: 0, animated: false })'));
    assert.ok(panel.includes('!completedOpen'));
  });

  it('keeps iPhone labels inside the ring and the snack dot off the wedge edge', () => {
    const marks = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10);
    const math = marks.find(mark => mark.id === 'math');
    const snack = marks.find(mark => mark.id === 'snack');
    assert.ok(math);
    assert.ok(phoneMarkLabelInnerClearance(math!, PHONE_OVERVIEW_CLOCK) >= 2);
    assert.ok(snack?.showIcon || snack?.showDot);
    if (snack?.showDot) assert.ok(phoneShortWedgeDotGap(snack, PHONE_OVERVIEW_CLOCK) >= 2);
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(board.includes('paddingBottom: bottomInset + 16'));
    const panel = readFileSync(join(process.cwd(), 'src/components/today/TodayTimelinePanel.tsx'), 'utf8');
    assert.ok(panel.includes('listInset'));
  });

  it('opens the iPhone ring to 196pt and keeps the done button on the first screen', () => {
    for (const [width, height, tab] of [[375, 667, 68], [393, 852, 102], [430, 932, 102]] as const) {
      const clock = overviewClockSize('phone', width, height);
      assert.ok(phoneClockGeometry(clock).inner * 2 >= PHONE_RING_INNER_DIAMETER_MIN, `${width}`);
      assert.ok(phoneClockGeometry(clock).thickness >= 36, `${width} thickness`);
      assert.ok(phoneOverviewDoneClearance(height, tab, clock) >= 16, `${width} clearance`);
    }
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    const stage = readFileSync(join(process.cwd(), 'src/components/today/TodayFocusStage.tsx'), 'utf8');
    assert.ok(board.includes('phoneCenter'));
    assert.ok(board.includes('PHONE_CENTER_TITLE_SIZE'));
    assert.ok(board.includes('+ 채우기'));
    assert.ok(board.includes('오늘 다 했어요'));
    assert.equal(board.includes('오늘 일정을 마쳤어요'), false);
    assert.ok(stage.includes('slim'));
    assert.ok(stage.includes('{slim ? null : ('));
    const marks = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10);
    for (const item of PHONE_DAY_SEED) {
      if (item.endMin - item.startMin < 60) continue;
      assert.ok((marks.find(mark => mark.id === item.id)?.lines.length ?? 0) > 0, item.name);
    }
    const viewSize = phoneClockViewSize(PHONE_OVERVIEW_CLOCK);
    const geo = phoneClockGeometry(PHONE_OVERVIEW_CLOCK);
    const math = marks.find(mark => mark.id === 'math');
    assert.ok(math?.boxes.every(box => phoneClockBoxInsideWedge(box, viewSize / 2, viewSize / 2, geo.inner, geo.radius, math.startMin, math.endMin)));
    const panel = readFileSync(join(process.cwd(), 'src/components/today/TodayTimelinePanel.tsx'), 'utf8');
    assert.ok(panel.includes('if (completedBefore.length > 0)'));
  });

  it('keeps every phone wedge label upright and fails if rotation returns', () => {
    const marks = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10, 393);
    for (const mark of marks) {
      for (const box of mark.boxes) assert.equal(box.rotation ?? 0, 0, mark.id);
    }
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    const dial = readFileSync(join(process.cwd(), 'src/utils/todayDial.ts'), 'utf8');
    assert.equal(clock.includes('rotate:'), false);
    assert.equal(clock.includes('phoneMarkRotationDeg'), false);
    assert.equal(dial.includes('phoneMarkRotationDeg'), false);
    const viewSize = phoneClockViewSize(PHONE_OVERVIEW_CLOCK, 393);
    for (const mark of marks) {
      const gap = phoneMarkBoundaryClearance(mark, PHONE_OVERVIEW_CLOCK, 393);
      assert.ok(gap > 0, `${mark.id} gap ${gap}`);
      if (mark.showCheck || mark.showIcon || mark.showDot) assert.ok(gap >= 2 || mark.lines.length > 0, `${mark.id} mark gap ${gap}`);
      if (mark.endMin - mark.startMin >= 60) assert.ok(mark.lines.length > 0, mark.id);
    }
    assert.ok(viewSize <= 393);
  });

  it('draws two-line wedge names in reading order and keeps phone dial metrics unscaled', () => {
    const marks = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10, 393);
    const math = marks.find(mark => mark.id === 'math');
    assert.deepEqual(math?.lines, ['수학', '문제집']);
    const ordered = phoneMarkLineBoxesInReadingOrder(math!);
    assert.ok(ordered[0].y <= ordered[1].y);
    const clock = readFileSync(join(process.cwd(), 'src/components/today/DayClockOverview.tsx'), 'utf8');
    assert.ok(clock.includes('phoneMarkLineBoxesInReadingOrder'));
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.equal(board.includes('phoneScale'), false);
    assert.equal(board.includes('transform: [{ scale'), false);
    for (const width of [375, 393]) {
      const geo = phoneClockGeometry(PHONE_OVERVIEW_CLOCK, width);
      assert.ok(geo.inner * 2 >= 196, `${width} inner`);
      assert.ok(geo.thickness >= 36, `${width} thickness`);
      assert.ok(phoneClockViewSize(PHONE_OVERVIEW_CLOCK, width) <= width, `${width} view`);
      assert.equal(PHONE_CENTER_BUTTON_HEIGHT >= 44, true);
      const fitted = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10, width);
      for (const mark of fitted) {
        if (mark.lines.length > 0) assert.ok(mark.fontSize >= 11, `${mark.id} font`);
      }
      const snack = fitted.find(mark => mark.id === 'snack');
      assert.ok(snack);
      assert.ok(phoneMarkBoundaryClearance(snack!, PHONE_OVERVIEW_CLOCK, width) >= 2, `${width} snack`);
    }
    const stage = readFileSync(join(process.cwd(), 'src/components/today/TodayFocusStage.tsx'), 'utf8');
    assert.ok(stage.includes('slim && done'));
  });

  it('hides the next line when today is done and restores fill when a gap remains', () => {
    const stage = readFileSync(join(process.cwd(), 'src/components/today/TodayFocusStage.tsx'), 'utf8');
    const board = readFileSync(join(process.cwd(), 'src/components/today/TodayDialBoard.tsx'), 'utf8');
    assert.ok(stage.includes('nextItem && !done'));
    assert.equal(stage.includes('accessibilityLabel={`다음'), false);
    assert.ok(board.includes('allDone && gapFillSlots(dialItems).length > 0'));
    assert.ok(board.includes('+ 채우기'));
    assert.ok(board.includes('PHONE_CENTER_BUTTON_HEIGHT'));
  });

  it('uses a 14pt dot when a short wedge icon cannot keep 2pt clearance', () => {
    for (const width of [375, 393, 430]) {
      const marks = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10, width);
      const snack = marks.find(mark => mark.id === 'snack');
      assert.ok(snack);
      assert.equal(snack!.showDot, true, `${width} snack dot`);
      assert.equal(snack!.showIcon, false, `${width} snack icon`);
      assert.equal(snack!.iconSize, 14);
      assert.ok(phoneMarkBoundaryClearance(snack!, PHONE_OVERVIEW_CLOCK, width) >= 2, `${width} snack gap`);
    }
    const marks = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, PHONE_DAY_SEED, 'tkd', 11 * 60 + 10, 375);
    const snack = marks.find(mark => mark.id === 'snack');
    assert.ok(snack);
    const done = PHONE_DAY_SEED.map(item => ({ ...item, status: 'completed' as const }));
    const play = layoutPhoneDayClockMarks(PHONE_OVERVIEW_CLOCK, done, 'play', 20 * 60, 375).find(mark => mark.id === 'play');
    assert.ok(play?.showCheck);
    const labels = phoneMarkLineBoxesInReadingOrder(play!);
    const check = play!.boxes[0];
    const name = labels[0];
    const gap = Math.max(0, Math.max(check.y - (name.y + name.height), name.y - (check.y + check.height)));
    assert.ok(gap >= 4, `play gap ${gap}`);
  });

  it('keeps the iPhone SE next line above the tab bar on the first screen', () => {
    const clock = overviewClockSize('phone', 375, 667);
    assert.ok(phoneOverviewScaledNextClearance(667, 68, clock, 375) >= 16);
    const stage = readFileSync(join(process.cwd(), 'src/components/today/TodayFocusStage.tsx'), 'utf8');
    assert.ok(stage.includes('rangeInline'));
    assert.ok(stage.includes('{slim ? ('));
  });
});
