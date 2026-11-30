import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { ScheduleItem } from '../types';
import { getItemStatus } from './timeUtils';
import {
  INVALID_WINDOW_RING,
  MINUTE_MS,
  REMAINING_RING_ICON_INSET,
  REMAINING_RING_PROGRESS,
  REMAINING_RING_STROKE,
  REMAINING_RING_TRACK,
  bindMinuteClock,
  clockMinutes,
  iconTileExtent,
  msUntilNextMinute,
  parseClockMinutes,
  remainingRingFraction,
  remainingRingFractionFromClock,
  remainingRingGeometry,
  ringDashOffset,
  scheduleLeadingIconSize,
} from './remainingRing';

const at = (hours: number, minutes: number, seconds = 0, ms = 0) =>
  new Date(2026, 10, 30, hours, minutes, seconds, ms);

describe('remainingRingFraction', () => {
  const start = 9 * 60 + 40;
  const end = 10 * 60 + 10;

  it('is full exactly at the start minute', () => {
    assert.equal(remainingRingFraction(start, start, end), 1);
  });

  it('is the last slice during the minute before the end', () => {
    const fraction = remainingRingFraction(end - 1, start, end);
    assert.ok(fraction != null);
    assert.ok(Math.abs(fraction - 1 / 30) < 1e-12);
    assert.ok(fraction > 0 && fraction < 1);
  });

  it('is empty at the end minute and stays empty afterwards', () => {
    assert.equal(remainingRingFraction(end, start, end), 0);
    assert.equal(remainingRingFraction(end + 30, start, end), 0);
  });

  it('clamps to a full ring before the start and never goes negative or above 1', () => {
    assert.equal(remainingRingFraction(start - 1, start, end), 1);
    for (const now of [-1000, -1, 0, start - 5, start, end - 1, end, end + 1, 24 * 60]) {
      const fraction = remainingRingFraction(now, start, end);
      assert.ok(fraction != null);
      assert.ok(fraction >= 0 && fraction <= 1, `now ${now} → ${fraction}`);
    }
  });

  it('keeps a one-minute window full for that minute, then empty', () => {
    assert.equal(remainingRingFraction(60, 60, 61), 1);
    assert.equal(remainingRingFraction(61, 60, 61), 0);
  });

  it('returns null for a zero-length window (no ring)', () => {
    assert.equal(INVALID_WINDOW_RING, 'none');
    assert.equal(remainingRingFraction(10, 10, 10), null);
  });

  it('returns null for a reversed or non-finite window and does not throw', () => {
    assert.equal(remainingRingFraction(10, 100, 40), null);
    assert.equal(remainingRingFraction(Number.NaN, 0, 10), null);
    assert.equal(remainingRingFraction(0, Number.POSITIVE_INFINITY, 10), null);
    assert.equal(remainingRingFraction(0, 0, Number.NEGATIVE_INFINITY), null);
    assert.equal(remainingRingFraction(5, Number.NaN, 10), null);
  });
});

describe('clock parsing', () => {
  it('ignores seconds when reading the clock', () => {
    assert.equal(clockMinutes(at(9, 40, 59, 999)), 9 * 60 + 40);
  });

  it('accepts HH:MM and rejects empty, overflow, and junk', () => {
    assert.equal(parseClockMinutes('09:40'), 9 * 60 + 40);
    assert.equal(parseClockMinutes('9:05'), 9 * 60 + 5);
    assert.equal(parseClockMinutes(' 23:59 '), 23 * 60 + 59);
    for (const bad of ['', '09:60', '24:00', '09:40:00', '9', 'ab:cd', '09:4']) {
      assert.equal(parseClockMinutes(bad), null, bad);
    }
  });

  it('drops the ring when the schedule strings are not a window', () => {
    assert.equal(remainingRingFractionFromClock(at(9, 40), '09:40', '09:40'), null);
    assert.equal(remainingRingFractionFromClock(at(9, 40), '10:00', '09:00'), null);
    assert.equal(remainingRingFractionFromClock(at(9, 40), 'nope', '10:10'), null);
    assert.equal(remainingRingFractionFromClock(new Date(Number.NaN), '09:40', '10:10'), null);
  });
});

describe('ring geometry', () => {
  it('uses the coral progress token and the muted coral track', () => {
    assert.equal(REMAINING_RING_PROGRESS, SoftPopColors.primary);
    assert.equal(REMAINING_RING_PROGRESS, '#FF6B6B');
    assert.equal(REMAINING_RING_TRACK, BrandAccent.soft);
    assert.equal(REMAINING_RING_TRACK, '#FFEDEA');
    assert.notEqual(REMAINING_RING_PROGRESS, REMAINING_RING_TRACK);
  });

  it('fits the stroke and the icon inside the existing leading box', () => {
    for (const compact of [true, false]) {
      const box = scheduleLeadingIconSize(compact);
      const geometry = remainingRingGeometry(box);
      assert.equal(geometry.box, box);
      assert.equal(geometry.stroke, REMAINING_RING_STROKE);
      assert.equal(geometry.radius + geometry.stroke / 2, box / 2);
      assert.equal(
        geometry.iconSize,
        box - REMAINING_RING_STROKE * 2 - REMAINING_RING_ICON_INSET * 2,
      );
      assert.ok(iconTileExtent(geometry.iconSize) <= geometry.radius - geometry.stroke / 2);
    }
    assert.equal(scheduleLeadingIconSize(true), 40);
    assert.equal(scheduleLeadingIconSize(false), 48);
  });

  it('maps a full fraction to offset 0 and an empty fraction to the circumference', () => {
    const { circumference } = remainingRingGeometry(40);
    assert.equal(ringDashOffset(circumference, 1), 0);
    assert.equal(ringDashOffset(circumference, 0), circumference);
    assert.ok(Math.abs(ringDashOffset(circumference, 0.25) - circumference * 0.75) < 1e-9);
    assert.equal(ringDashOffset(circumference, -0.2), circumference);
    assert.equal(ringDashOffset(circumference, 1.4), 0);
  });
});

describe('minute clock schedule', () => {
  it('waits until the next minute boundary, then every 60s', () => {
    const now = at(9, 40, 20, 500);
    assert.equal(msUntilNextMinute(now), MINUTE_MS - 20_500);
    assert.equal(msUntilNextMinute(at(9, 40, 0, 0)), MINUTE_MS);
    assert.equal(msUntilNextMinute(at(9, 40, 0, 1)), MINUTE_MS - 1);
    assert.equal(msUntilNextMinute(at(9, 40, 59, 999)), 1);

    const ticks: Date[] = [];
    const timeouts: Array<{ ms: number; fn: () => void }> = [];
    const intervals: Array<{ ms: number; fn: () => void }> = [];
    let clearedTimeouts = 0;
    let clearedIntervals = 0;
    const stop = bindMinuteClock(
      (date) => ticks.push(date),
      now,
      {
        setTimeout: (fn, ms) => {
          timeouts.push({ ms, fn });
          return timeouts.length;
        },
        clearTimeout: () => {
          clearedTimeouts += 1;
        },
        setInterval: (fn, ms) => {
          intervals.push({ ms, fn });
          return intervals.length;
        },
        clearInterval: () => {
          clearedIntervals += 1;
        },
      },
    );

    assert.equal(ticks.length, 1);
    assert.equal(ticks[0], now);
    assert.equal(timeouts.length, 1);
    assert.equal(timeouts[0].ms, msUntilNextMinute(now));
    assert.equal(intervals.length, 0);

    timeouts[0].fn();
    assert.equal(intervals.length, 1);
    assert.equal(intervals[0].ms, MINUTE_MS);
    assert.notEqual(intervals[0].ms, 1000);
    intervals[0].fn();
    assert.equal(ticks.length, 3);

    stop();
    assert.equal(clearedTimeouts, 1);
    assert.equal(clearedIntervals, 1);
  });

  it('clears the boundary timeout when stopped before the first minute', () => {
    let clearedTimeouts = 0;
    let clearedIntervals = 0;
    const stop = bindMinuteClock(() => {}, at(9, 0, 30, 0), {
      setTimeout: () => 'timeout',
      clearTimeout: () => {
        clearedTimeouts += 1;
      },
      setInterval: () => 'interval',
      clearInterval: () => {
        clearedIntervals += 1;
      },
    });
    stop();
    assert.equal(clearedTimeouts, 1);
    assert.equal(clearedIntervals, 0);
  });
});

describe('fraction lines up with getItemStatus', () => {
  const item = {
    status: 'planned',
    startTime: '09:40',
    endTime: '10:10',
  } as ScheduleItem;

  it('stays current with a positive fraction until the end minute, then missed and empty', () => {
    const start = clockMinutes(at(9, 40));
    const end = clockMinutes(at(10, 10));
    assert.equal(getItemStatus(item, at(9, 39, 59)), 'upcoming');
    assert.equal(remainingRingFraction(start - 1, start, end), 1);

    assert.equal(getItemStatus(item, at(9, 40, 0)), 'current');
    assert.equal(remainingRingFraction(start, start, end), 1);

    assert.equal(getItemStatus(item, at(10, 9, 59)), 'current');
    const last = remainingRingFraction(end - 1, start, end);
    assert.ok(last != null && last > 0 && last < 1);

    assert.equal(getItemStatus(item, at(10, 10, 0)), 'missed');
    assert.equal(remainingRingFraction(end, start, end), 0);
  });
});
