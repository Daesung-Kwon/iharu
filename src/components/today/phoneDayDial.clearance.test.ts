import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DialItem } from '../../utils/todayDial';
import {
  PHONE_SLICE_CLEARANCE,
  layoutPhoneDayDialMarks,
  phoneSliceMarkClearance,
} from '../../utils/phoneTodayV3';

const SEVEN: DialItem[] = [
  { id: 'math', name: '수학 문제집', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'snack', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'snack' },
  { id: 'dinner', name: '저녁', startMin: 19 * 60, endMin: 20 * 60, status: 'planned', category: 'meal' },
];

const SHORTS: DialItem[] = [
  { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'completed', category: 'study' },
  { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
  { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
];

const LONG: DialItem[] = [
  { id: 'piano', name: '피아노 학원 숙제하고 연습하기', startMin: 15 * 60, endMin: 16 * 60, status: 'planned', category: 'music' },
];

const SEEDS = [
  ['7-item', SEVEN],
  ['30-min x3', SHORTS],
  ['1-long', LONG],
] as const;

describe('phone day dial slice clearance', () => {
  for (const width of [375, 393, 440] as const) {
    for (const [seed, items] of SEEDS) {
      it(`keeps ${seed} marks at least 4pt inside the ${width}pt ring`, () => {
        const marks = layoutPhoneDayDialMarks(width, items);
        assert.equal(marks.length, items.length);
        let min = Infinity;
        for (const mark of marks) {
          if (mark.kind === 'dot') {
            assert.equal(mark.boxes[0]?.w, 14);
            assert.equal(mark.boxes[0]?.h, 14);
          }
          if (mark.boxes.length === 0) {
            assert.equal(mark.callout, true, `${mark.name} without an inside mark uses a callout`);
            continue;
          }
          const clearance = phoneSliceMarkClearance(width, items, mark);
          min = Math.min(min, clearance);
          assert.ok(
            clearance >= PHONE_SLICE_CLEARANCE,
            `${width} ${seed} ${mark.name} clearance ${clearance.toFixed(2)}`,
          );
        }
        if (Number.isFinite(min)) assert.ok(min >= PHONE_SLICE_CLEARANCE);
      });
    }
  }
});
