import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { archLayoutInsideScreen, layoutTodayArch } from './todayArch';
import type { DialItem } from './todayDial';

const DAY: DialItem[] = [
  { id: 'math', name: '수학 문제집', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'snack', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'snack' },
  { id: 'dinner', name: '저녁', startMin: 19 * 60, endMin: 20 * 60, status: 'planned', category: 'meal' },
];

const R28_SHORTS: DialItem[] = [
  { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'planned', category: 'study' },
  { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
  { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
];

function coldMedianMs(width: number, items: DialItem[], centerMin: number, runs = 15): number {
  const measure = () => {
    const freshItems = items.map(item => ({ ...item }));
    const t0 = performance.now();
    const layout = layoutTodayArch({
      width,
      items: freshItems,
      centerMin,
      nowMin: centerMin,
      viewingToday: true,
    });
    const elapsed = performance.now() - t0;
    assert.equal(archLayoutInsideScreen(layout), true);
    return elapsed;
  };
  measure();
  const times: number[] = [];
  for (let i = 0; i < runs; i += 1) times.push(measure());
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)];
}

describe('todayArch cold speed acceptance (<= 5ms at width 430)', () => {
  it('computes cold layoutTodayArch for DAY at width 430 within 5ms without memo hit', () => {
    // Warm up JIT with fresh arrays
    coldMedianMs(430, DAY, 11 * 60 + 10, 3);
    coldMedianMs(375, R28_SHORTS, 10 * 60 + 40, 3);
    coldMedianMs(375, DAY, 11 * 60 + 10, 3);

    const median = coldMedianMs(430, DAY, 11 * 60 + 10);
    assert.ok(median <= 5, `DAY 430 cold layoutTodayArch median took ${median.toFixed(2)}ms (budget <= 5ms)`);
  });

  it('computes cold layoutTodayArch for R28 and DAY across 375, 393, and 430 within 5ms', () => {
    for (const [label, width, items, centerMin] of [
      ['R28 375', 375, R28_SHORTS, 10 * 60 + 40],
      ['R28 393', 393, R28_SHORTS, 10 * 60 + 40],
      ['R28 430', 430, R28_SHORTS, 10 * 60 + 40],
      ['DAY 375', 375, DAY, 11 * 60 + 10],
      ['DAY 393', 393, DAY, 11 * 60 + 10],
      ['DAY 430', 430, DAY, 11 * 60 + 10],
    ] as const) {
      const median = coldMedianMs(width, items, centerMin);
      assert.ok(median <= 5, `${label} cold layoutTodayArch median took ${median.toFixed(2)}ms (budget <= 5ms)`);
    }
  });
});
