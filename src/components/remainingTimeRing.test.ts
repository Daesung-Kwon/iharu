import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getLayoutMetrics } from '../hooks/layoutMetrics';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import {
  REMAINING_RING_MOTION_MS,
  ScheduleCardStatus,
  iconTileExtent,
  remainingRingViewModel,
  scheduleLeadingIconSize,
} from '../utils/remainingRing';

const root = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function styleBlock(source: string, name: string): string {
  const token = `${name}: {`;
  const start = source.indexOf(token);
  assert.ok(start >= 0, name);
  const end = source.indexOf('\n  },', start);
  assert.ok(end > start, name);
  return source.slice(start, end);
}

function styleNumber(block: string, key: string): number {
  const match = block.match(new RegExp(`${key}:\\s*(\\d+)`));
  assert.ok(match, `${key} in ${block}`);
  return Number(match[1]);
}

function functionBody(source: string, name: string): string {
  const start = source.indexOf(`function ${name}`);
  assert.ok(start >= 0, name);
  const next = source.indexOf('\nfunction ', start + 1);
  return source.slice(start, next === -1 ? source.length : next);
}

const NOW = new Date(2026, 10, 30, 9, 50, 30);

function model(overrides: Partial<Parameters<typeof remainingRingViewModel>[0]> = {}) {
  return remainingRingViewModel({
    itemStatus: 'current',
    now: NOW,
    startTime: '09:40',
    endTime: '10:10',
    reduceMotion: false,
    isCompact: true,
    ...overrides,
  });
}

describe('remaining ring render', () => {
  it('draws one ring only while the card is current', () => {
    const current = model();
    assert.equal(current.visible, true);
    if (!current.visible) return;
    assert.equal(current.progressColor, SoftPopColors.primary);
    assert.equal(current.trackColor, BrandAccent.soft);
    assert.ok(current.fraction > 0 && current.fraction < 1);
    assert.equal(current.accessibilityElementsHidden, true);
    assert.equal(current.importantForAccessibility, 'no-hide-descendants');

    const others: ScheduleCardStatus[] = ['upcoming', 'completed', 'missed', 'future'];
    for (const itemStatus of others) {
      assert.equal(model({ itemStatus }).visible, false, itemStatus);
    }
  });

  it('hides the ring before start, fills it at start, and empties it at the end', () => {
    // Before start the card is upcoming, so the ring is not mounted.
    const before = model({
      itemStatus: 'upcoming',
      now: new Date(2026, 10, 30, 9, 39, 59),
    });
    assert.equal(before.visible, false);

    const atStart = model({ now: new Date(2026, 10, 30, 9, 40, 45) });
    assert.equal(atStart.visible, true);
    if (atStart.visible) {
      assert.equal(atStart.fraction, 1);
      assert.equal(atStart.dashOffset, 0);
    }

    const lastMinute = model({ now: new Date(2026, 10, 30, 10, 9, 1) });
    assert.equal(lastMinute.visible, true);
    if (lastMinute.visible) {
      assert.ok(Math.abs(lastMinute.fraction - 1 / 30) < 1e-12);
      assert.ok(lastMinute.dashOffset > 0 && lastMinute.dashOffset < lastMinute.circumference);
    }

    // At the end minute the arc is empty. Once status leaves `current` the ring unmounts.
    const atEnd = model({ now: new Date(2026, 10, 30, 10, 10, 0) });
    assert.equal(atEnd.visible, true);
    if (atEnd.visible) {
      assert.equal(atEnd.fraction, 0);
      assert.equal(atEnd.dashOffset, atEnd.circumference);
    }
    assert.equal(
      model({ itemStatus: 'missed', now: new Date(2026, 10, 30, 10, 10, 0) }).visible,
      false,
    );
  });

  it('draws no ring for a zero-length or invalid window', () => {
    assert.equal(model({ endTime: '09:40' }).visible, false);
    assert.equal(model({ startTime: '10:10', endTime: '09:40' }).visible, false);
    assert.equal(model({ startTime: 'morning' }).visible, false);
  });

  it('keeps the fraction and skips animation when Reduce Motion is on', () => {
    const moving = model({ reduceMotion: false });
    const still = model({ reduceMotion: true });
    assert.equal(moving.visible, true);
    assert.equal(still.visible, true);
    if (!moving.visible || !still.visible) return;
    assert.equal(moving.animate, true);
    assert.equal(still.animate, false);
    assert.equal(still.fraction, moving.fraction);
    assert.equal(still.dashOffset, moving.dashOffset);
    assert.equal(REMAINING_RING_MOTION_MS >= 300, true);
  });
});

describe('current card height on iPhone SE', () => {
  const itemSource = read('src/components/TodayScheduleItem.tsx');
  const card = styleBlock(itemSource, 'card');
  const cardCompact = styleBlock(itemSource, 'cardCompact');
  const name = styleBlock(itemSource, 'name');
  const nameCompact = styleBlock(itemSource, 'nameCompact');
  const textInfo = styleBlock(itemSource, 'textInfo');
  const time = styleBlock(itemSource, 'time');
  const badge = styleBlock(itemSource, 'statusBadge');
  const checkbox = styleBlock(itemSource, 'checkbox');
  const checkboxContainer = styleBlock(itemSource, 'checkboxContainer');
  const info = styleBlock(itemSource, 'infoContainer');

  function blockHeight(leading: number, nameLines: 1 | 2, compact: boolean): number {
    const pad = styleNumber(compact ? cardCompact : card, 'padding');
    const nameLine = styleNumber(compact ? nameCompact : name, 'lineHeight');
    const gap = styleNumber(textInfo, 'gap');
    const timeLine = styleNumber(time, 'lineHeight');
    const badgeHeight = styleNumber(badge, 'paddingVertical') * 2 + 16;
    const textCol = nameLine * nameLines + gap + timeLine + gap + badgeHeight;
    const checkboxCol = styleNumber(checkboxContainer, 'padding') * 2 + styleNumber(checkbox, 'height');
    return pad * 2 + Math.max(textCol, checkboxCol, leading);
  }

  it('does not grow the 375pt current card: the ring box is the existing icon box', () => {
    const layout = getLayoutMetrics(375, 667);
    assert.equal(layout.width, 375);
    assert.equal(layout.isCompact, true);
    assert.equal(layout.isSmallPhone, true);

    const plain = scheduleLeadingIconSize(true);
    const ring = model({ isCompact: true });
    assert.equal(ring.visible, true);
    if (!ring.visible) return;
    assert.equal(ring.box, plain);
    assert.equal(ring.box, 40);
    assert.ok(iconTileExtent(ring.iconSize) <= ring.radius - ring.stroke / 2);

    for (const lines of [1, 2] as const) {
      assert.equal(
        blockHeight(ring.box, lines, true),
        blockHeight(plain, lines, true),
        `${lines} line(s)`,
      );
    }

    const listPad = layout.space;
    const cardPad = styleNumber(cardCompact, 'padding');
    const checkboxWidth = styleNumber(checkboxContainer, 'padding') * 2 + styleNumber(checkbox, 'width');
    const cardGap = styleNumber(cardCompact, 'gap');
    const infoGap = styleNumber(info, 'gap');
    const textWidth = (leading: number) =>
      layout.width - listPad * 2 - cardPad * 2 - checkboxWidth - cardGap - leading - infoGap;
    assert.equal(textWidth(ring.box), textWidth(plain));
    assert.ok(textWidth(ring.box) > 180);

    const textCol = styleNumber(nameCompact, 'lineHeight')
      + styleNumber(textInfo, 'gap')
      + styleNumber(time, 'lineHeight')
      + styleNumber(textInfo, 'gap')
      + styleNumber(badge, 'paddingVertical') * 2
      + 16;
    assert.ok(ring.box < textCol);
    assert.ok(blockHeight(ring.box, 1, true) >= styleNumber(cardCompact, 'minHeight'));
  });

  it('keeps the regular current card on the same 48pt icon box', () => {
    const ring = model({ isCompact: false });
    assert.equal(ring.visible, true);
    if (!ring.visible) return;
    assert.equal(ring.box, scheduleLeadingIconSize(false));
    assert.equal(ring.box, 48);
    assert.equal(blockHeight(ring.box, 1, false), blockHeight(48, 1, false));
    assert.equal(blockHeight(ring.box, 2, false), blockHeight(48, 2, false));
  });
});

describe('TodayScheduleItem wiring', () => {
  const item = read('src/components/TodayScheduleItem.tsx');
  const ring = read('src/components/RemainingTimeRing.tsx');
  const clock = read('src/hooks/useMinuteClock.ts');

  it('mounts the ring only for the current state and leaves the other icon path alone', () => {
    assert.match(item, /ring\.visible \? \([\s\S]*<RemainingTimeRing model=\{ring\} activity=\{activity\} \/>[\s\S]*?<ActivityIcon[\s\S]*?size=\{scheduleLeadingIconSize\(isCompact\)\}/);
    assert.equal(item.includes('isCompact ? 40 : 48'), false);
    const missed = item.slice(item.indexOf("case 'missed':"), item.indexOf("case 'future':"));
    assert.equal(missed.includes('RemainingTimeRing'), false);
    assert.equal(missed.includes('remainingRing'), false);
    assert.match(item, /accessibilityLabel=\{checkbox\.accessibilityLabel\}/);
    assert.equal(ring.includes('accessibilityLabel'), false);
  });

  it('hides the ring from assistive tech and does not invent a second remaining-time label', () => {
    assert.match(ring, /accessibilityElementsHidden/);
    assert.match(ring, /importantForAccessibility=\{model\.importantForAccessibility\}/);
    assert.equal(ring.includes('남음'), false);
    assert.equal(ring.includes('#'), false);
    assert.match(ring, /width: model\.box/);
    assert.match(ring, /height: model\.box/);
    assert.equal(styleBlock(ring, 'slot').includes('margin'), false);
    assert.equal(styleBlock(ring, 'slot').includes('padding'), false);
  });

  it('animates with reanimated only when the model says so', () => {
    assert.match(ring, /model\.animate \? \([\s\S]*<AnimatedRemainingArc[\s\S]*?<StaticRemainingArc/);
    const animated = functionBody(ring, 'AnimatedRemainingArc');
    const statik = functionBody(ring, 'StaticRemainingArc');
    assert.match(animated, /withTiming\(fraction/);
    assert.match(animated, /duration: REMAINING_RING_MOTION_MS/);
    assert.equal(statik.includes('withTiming'), false);
    assert.equal(statik.includes('useSharedValue'), false);
    assert.equal(statik.includes('useAnimatedProps'), false);
  });

  it('ticks on the minute boundary and clears the timers when the effect stops', () => {
    assert.match(clock, /if \(!active\) return;/);
    assert.match(clock, /return bindMinuteClock\(setNow\);/);
    assert.match(clock, /\}, \[active\]\);/);
    assert.match(item, /useMinuteClock\(itemStatus === 'current'\)/);
  });

  it('does not change the shared card metrics the other states use', () => {
    const card = styleBlock(item, 'card');
    const cardCompact = styleBlock(item, 'cardCompact');
    assert.equal(styleNumber(card, 'padding'), 20);
    assert.equal(styleNumber(card, 'minHeight'), 100);
    assert.equal(styleNumber(cardCompact, 'padding'), 14);
    assert.equal(styleNumber(cardCompact, 'minHeight'), 80);
    assert.equal(styleNumber(cardCompact, 'gap'), 10);
  });
});
