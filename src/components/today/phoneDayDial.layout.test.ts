import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { DialItem } from '../../utils/todayDial';
import {
  layoutPhoneDayDialMarks,
  phoneDialFrame,
  phoneFocusRows,
  phoneMarkBoxesInsideDial,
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

describe('phone day dial marks stay inside the dial container', () => {
  for (const width of [375, 393, 440] as const) {
    for (const [seed, items] of [['7-item', SEVEN], ['30-min x3', SHORTS], ['1-long', LONG]] as const) {
      it(`keeps ${seed} mark boxes inside the ${width}pt dial`, () => {
        const frame = phoneDialFrame(width);
        assert.equal(phoneMarkBoxesInsideDial(width, items), true);
        for (const mark of layoutPhoneDayDialMarks(width, items)) {
          for (const box of mark.boxes) {
            assert.ok(box.x >= 0, `${mark.name} left ${box.x}`);
            assert.ok(box.y >= 0, `${mark.name} top ${box.y}`);
            assert.ok(box.x + box.w <= frame.view, `${mark.name} right ${box.x + box.w} > ${frame.view}`);
            assert.ok(box.y + box.h <= frame.height, `${mark.name} bottom ${box.y + box.h} > ${frame.height}`);
          }
        }
      });
    }
  }

  it('positions the mark overlay on the dial container and does not auto-scroll the dial away', () => {
    const dial = readFileSync('src/components/today/PhoneDayDial.tsx', 'utf8');
    const board = readFileSync('src/components/today/TodayDialBoard.tsx', 'utf8');
    const list = readFileSync('src/components/today/PhoneFocusList.tsx', 'utf8');
    assert.ok(dial.includes("position: 'absolute', left: 0, top: 0, width: view, height: dialHeight"));
    assert.equal(board.includes('scrollTo('), false);
    assert.ok(board.indexOf('지금으로') < board.indexOf('+ 일정'));
    assert.ok(list.includes('chevron-right'));
    assert.ok(list.includes('완료 ${completedBefore.length}개'));
  });

  it('drops the leading gap before the first activity and keeps a current opening gap', () => {
    const rows = phoneFocusRows(SEVEN, 11 * 60 + 10, true);
    assert.equal(rows.some(row => row.type === 'gap' && row.startMin === 7 * 60 && row.endMin === 9 * 60), false);
    assert.equal(rows[0]?.type, 'item');
    const opening = phoneFocusRows(LONG, 12 * 60 + 22, true);
    assert.equal(opening[0]?.type, 'gap');
    if (opening[0]?.type === 'gap') {
      assert.equal(opening[0].startMin, 7 * 60);
      assert.equal(opening[0].current, true);
    }
  });
});
