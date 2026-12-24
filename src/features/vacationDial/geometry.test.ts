import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MINUTES,
  adjacentSlices,
  angleToMinute,
  buildDialModel,
  donutSlicePath,
  findSliceAtMinute,
  gapsFromOccupied,
  mergeOccupied,
  minuteToAngle,
  polarPoint,
  readItemSpan,
  wrapMinute,
} from './geometry';

const near = (actual: number, expected: number, slack = 1e-6) => {
  assert.ok(Math.abs(actual - expected) <= slack, `${actual} vs ${expected}`);
};

describe('dial angles', () => {
  it('puts midnight at 12 o clock and noon opposite', () => {
    near(minuteToAngle(0), 0);
    near(minuteToAngle(6 * 60), Math.PI / 2);
    near(minuteToAngle(12 * 60), Math.PI);
    near(minuteToAngle(18 * 60), (3 * Math.PI) / 2);
    near(angleToMinute(minuteToAngle(9 * 60)), 9 * 60);
    near(wrapMinute(-10), DAY_MINUTES - 10);
  });

  it('places 00:00 at the top of the dial', () => {
    const top = polarPoint(100, 100, 50, minuteToAngle(0));
    near(top.x, 100);
    near(top.y, 50);
    const right = polarPoint(100, 100, 50, minuteToAngle(6 * 60));
    near(right.x, 150);
    near(right.y, 100);
  });
});

describe('normal day', () => {
  const items = [
    { id: 'hw', startTime: '09:00', endTime: '09:40', name: '숙제하기', category: 'study', orderIndex: 0 },
    { id: 'read', startTime: '10:00', endTime: '10:30', name: '책 읽기', category: 'reading', orderIndex: 1 },
    { id: 'play', startTime: '15:00', endTime: '16:00', name: '놀이 시간', category: 'play', orderIndex: 2 },
  ];

  it('builds activity slices with start, end, midpoint, and duration', () => {
    const model = buildDialModel(items);
    assert.equal(model.activities.length, 3);
    const hw = model.activities[0];
    assert.equal(hw.startMin, 9 * 60);
    assert.equal(hw.endMin, 9 * 60 + 40);
    assert.equal(hw.durationMin, 40);
    near(hw.midMinute, 9 * 60 + 20);
    near(hw.startAngle, minuteToAngle(9 * 60));
    assert.equal(hw.wrapsMidnight, false);
    assert.equal(hw.layer, 1);
  });

  it('finds tappable empty gaps between schedules', () => {
    const model = buildDialModel(items);
    const gapAfterHw = model.gaps.find(gap => gap.startMin === 9 * 60 + 40 && gap.endMin === 10 * 60);
    assert.ok(gapAfterHw);
    assert.equal(gapAfterHw?.kind, 'gap');
    const morning = findSliceAtMinute(model, 8 * 60);
    assert.equal(morning?.kind, 'gap');
    const during = findSliceAtMinute(model, 9 * 60 + 10);
    assert.equal(during?.sourceId, 'hw');
  });
});

describe('empty day', () => {
  it('returns one full-day gap and no activities', () => {
    const model = buildDialModel([]);
    assert.equal(model.activities.length, 0);
    assert.equal(model.gaps.length, 1);
    assert.equal(model.gaps[0].startMin, 0);
    assert.equal(model.gaps[0].endMin, DAY_MINUTES);
    assert.equal(findSliceAtMinute(model, 13 * 60)?.kind, 'gap');
  });
});

describe('overlapping schedules', () => {
  it('keeps both slices and paints the later one on top', () => {
    const model = buildDialModel([
      { id: 'a', startTime: '10:00', endTime: '11:00', name: '먼저', orderIndex: 0 },
      { id: 'b', startTime: '10:30', endTime: '11:30', name: '나중', orderIndex: 1 },
    ]);
    assert.equal(model.activities.length, 2);
    assert.ok(model.activities[1].layer > model.activities[0].layer);
    const hit = findSliceAtMinute(model, 10 * 60 + 45);
    assert.equal(hit?.sourceId, 'b');
    const onlyFirst = findSliceAtMinute(model, 10 * 60 + 10);
    assert.equal(onlyFirst?.sourceId, 'a');
  });

  it('places overlapping schedules on concentric 2-track rings', () => {
    const model = buildDialModel([
      { id: 'a', startTime: '10:00', endTime: '11:00', name: '먼저', orderIndex: 0 },
      { id: 'b', startTime: '10:30', endTime: '11:30', name: '나중', orderIndex: 1 },
    ]);
    const first = model.activities.find(slice => slice.sourceId === 'a');
    const second = model.activities.find(slice => slice.sourceId === 'b');
    assert.equal(first?.track, 0);
    assert.equal(second?.track, 1);
    assert.equal(findSliceAtMinute(model, 10 * 60 + 45, 0)?.sourceId, 'a');
    assert.equal(findSliceAtMinute(model, 10 * 60 + 45, 1)?.sourceId, 'b');
  });

  it('does not crash or hide the dial when times collide', () => {
    const model = buildDialModel([
      { id: 'x', startTime: '08:00', endTime: '12:00', orderIndex: 0 },
      { id: 'y', startTime: '08:00', endTime: '09:00', orderIndex: 1 },
    ]);
    assert.equal(model.activities.length, 2);
    assert.ok(model.gaps.length >= 1);
  });
});

describe('midnight wrap-around', () => {
  it('splits a sleep block that crosses 00:00', () => {
    const span = readItemSpan({ id: 'sleep', startTime: '22:00', endTime: '07:00' });
    assert.ok(span);
    assert.equal(span?.startMin, 22 * 60);
    assert.equal(span?.endMin, 22 * 60 + 9 * 60);
    const model = buildDialModel([
      { id: 'sleep', startTime: '22:00', endTime: '07:00', name: '잠자기', category: 'rest' },
    ]);
    const sleep = model.activities[0];
    assert.equal(sleep.wrapsMidnight, true);
    assert.equal(sleep.pieces.length, 2);
    assert.equal(sleep.durationMin, 9 * 60);
    assert.equal(findSliceAtMinute(model, 23 * 60)?.sourceId, 'sleep');
    assert.equal(findSliceAtMinute(model, 3 * 60)?.sourceId, 'sleep');
    const dayGap = findSliceAtMinute(model, 12 * 60);
    assert.equal(dayGap?.kind, 'gap');
  });

  it('accepts 24:00 as the end of the day', () => {
    const span = readItemSpan({ id: 'late', startTime: '23:00', endTime: '24:00' });
    assert.equal(span?.endMin, DAY_MINUTES);
    const model = buildDialModel([{ id: 'late', startTime: '23:00', endTime: '24:00' }]);
    assert.equal(findSliceAtMinute(model, 23 * 60 + 30)?.sourceId, 'late');
  });
});

describe('gap helpers', () => {
  it('merges overlapping occupied ranges', () => {
    const merged = mergeOccupied([
      { startMin: 60, endMin: 120 },
      { startMin: 100, endMin: 180 },
    ]);
    assert.deepEqual(merged, [{ startMin: 60, endMin: 180 }]);
  });

  it('drops gaps shorter than 10 minutes', () => {
    const gaps = gapsFromOccupied([{ startMin: 0, endMin: 100 }, { startMin: 105, endMin: DAY_MINUTES }]);
    assert.equal(gaps.length, 0);
  });
});

describe('adjacent slices and paths', () => {
  it('names previous and next slices around a focus', () => {
    const model = buildDialModel([
      { id: 'a', startTime: '09:00', endTime: '10:00', orderIndex: 0 },
      { id: 'b', startTime: '11:00', endTime: '12:00', orderIndex: 1 },
    ]);
    const mid = model.activities[0];
    const around = adjacentSlices(model, mid);
    assert.ok(around.prev);
    assert.ok(around.next);
  });

  it('builds a closed donut path', () => {
    const path = donutSlicePath(50, 50, 40, 24, 0, Math.PI / 2);
    assert.ok(path.startsWith('M '));
    assert.ok(path.endsWith('Z'));
  });
});
