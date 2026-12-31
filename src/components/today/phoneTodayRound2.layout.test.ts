import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryColor } from '../../constants/designTokens';
import type { DialItem } from '../../utils/todayDial';
import {
  layoutPhoneDayCallouts,
  layoutPhoneDayDialMarks,
  phoneCalloutClearance,
  phoneCategoryKey,
  phoneDialFrame,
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

describe('phone Today round 2 layout', () => {
  it('keeps the completed 60-minute name inside the slice', () => {
    for (const width of [375, 393, 440]) {
      const mark = layoutPhoneDayDialMarks(width, SEVEN).find(item => item.id === 'math');
      assert.ok(mark);
      assert.equal(mark!.callout, false);
      assert.deepEqual(mark!.lines, ['수학', '문제집']);
      assert.ok(mark!.checkSize > 0);
      assert.ok(mark!.boxes.length >= 2);
    }
  });

  it('maps snack to the meal teal', () => {
    assert.equal(phoneCategoryKey('snack'), 'meal');
    assert.equal(categoryColor(phoneCategoryKey('snack')).ink, '#0F766E');
    assert.equal(categoryColor(phoneCategoryKey('snack')).tile, '#E2EFEE');
    const dial = readFileSync('src/components/today/PhoneDayDial.tsx', 'utf8');
    const list = readFileSync('src/components/today/PhoneFocusList.tsx', 'utf8');
    assert.ok(dial.includes('phoneCategoryKey'));
    assert.ok(list.includes('phoneCategoryKey'));
  });

  it('keeps callouts off the center, sun, and hour labels', () => {
    const cases: Array<{ width: number; items: DialItem[]; now: number; focus: string | null }> = [];
    for (const width of [375, 393, 440]) {
      cases.push({ width, items: LONG, now: 12 * 60 + 22, focus: null });
      cases.push({ width, items: SHORTS, now: 10 * 60 + 40, focus: 'read' });
      cases.push({ width, items: SEVEN, now: 17 * 60 + 40, focus: 'snack' });
    }
    for (const item of cases) {
      const callouts = layoutPhoneDayCallouts(item.width, item.items, item.now, item.focus);
      assert.ok(callouts.length > 0, `${item.width} callout`);
      for (const callout of callouts) {
        const gap = phoneCalloutClearance(item.width, callout, item.now);
        assert.equal(gap.center, true, `${item.width} ${callout.name} covers center`);
        const minGap = item.width <= 375 ? 6 : 8;
        assert.ok(gap.sun >= minGap, `${item.width} ${callout.name} sun ${gap.sun}`);
        assert.ok(gap.label >= minGap, `${item.width} ${callout.name} label ${gap.label}`);
        assert.ok(gap.edge >= 8, `${item.width} ${callout.name} edge ${gap.edge}`);
        assert.ok(callout.box.w <= 88.5, `${callout.name} width ${callout.box.w}`);
      }
    }
    const long = layoutPhoneDayCallouts(393, LONG, 12 * 60 + 22, null)[0];
    assert.deepEqual(long.lines, ['피아노 학원', '숙제하고', '연습하기']);
  });

  it('aligns 지금으로 with the add pill and keeps two SE rows above the tab bar', () => {
    const board = readFileSync('src/components/today/TodayDialBoard.tsx', 'utf8');
    const list = readFileSync('src/components/today/PhoneFocusList.tsx', 'utf8');
    assert.ok(board.includes('height: 44'));
    assert.ok(board.includes("borderColor: '#0F1419'"));
    assert.ok(board.includes('paddingBottom: bottomInset + 16'));
    assert.ok(list.includes('alignSelf: \'center\''));
    assert.ok(list.includes('height: 22'));

    const se = phoneDialFrame(375);
    const header = 96;
    const title = 22;
    const fold = 22;
    const row = 56;
    const gap = 6;
    const row2Bottom = header + se.height + title + 2 + fold + gap + row + gap + row;
    assert.ok(row2Bottom <= 607, `SE second row ends at ${row2Bottom}`);
  });
});
