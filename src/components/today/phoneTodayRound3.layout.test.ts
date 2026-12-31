import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DialItem } from '../../utils/todayDial';
import {
  layoutPhoneDayCallouts,
  phoneDialChrome,
  phoneDialFrame,
  phoneSleepMapping,
} from '../../utils/phoneTodayV3';

const SHORTS: DialItem[] = [
  { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'completed', category: 'study' },
  { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
  { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
];

const SEVEN: DialItem[] = [
  { id: 'math', name: '수학 문제집', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'snack', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'snack' },
  { id: 'dinner', name: '저녁', startMin: 19 * 60, endMin: 20 * 60, status: 'planned', category: 'meal' },
];

const LONG: DialItem[] = [
  { id: 'piano', name: '피아노 학원 숙제하고 연습하기', startMin: 15 * 60, endMin: 16 * 60, status: 'planned', category: 'music' },
];

function segmentHitsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  box: { x: number; y: number; w: number; h: number },
): boolean {
  const steps = 24;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return true;
  }
  return false;
}

function onBoxEdge(box: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean {
  const onVertical = (Math.abs(x - box.x) <= 1 || Math.abs(x - (box.x + box.w)) <= 1) && y >= box.y - 1 && y <= box.y + box.h + 1;
  const onHorizontal = (Math.abs(y - box.y) <= 1 || Math.abs(y - (box.y + box.h)) <= 1) && x >= box.x - 1 && x <= box.x + box.w + 1;
  return onVertical || onHorizontal;
}

describe('phone callout leaders', () => {
  const cases = [
    { width: 393, items: SHORTS, now: 10 * 60 + 40, focus: 'read', id: 'read' },
    { width: 393, items: SEVEN, now: 17 * 60 + 40, focus: 'snack', id: 'snack' },
    { width: 393, items: LONG, now: 12 * 60 + 22, focus: null, id: 'piano' },
    { width: 375, items: SHORTS, now: 10 * 60 + 40, focus: 'read', id: 'read' },
  ] as const;

  for (const item of cases) {
    it(`anchors the ${item.id} leader on the slice and the callout at ${item.width}`, () => {
      const frame = phoneDialFrame(item.width);
      const mapping = phoneSleepMapping();
      const callout = layoutPhoneDayCallouts(item.width, item.items, item.now, item.focus).find(row => row.id === item.id);
      assert.ok(callout, item.id);
      const source = item.items.find(row => row.id === item.id)!;
      const mid = mapping.angle((source.startMin + source.endMin) / 2);
      const startR = Math.hypot(callout!.leader.x1 - frame.cx, callout!.leader.y1 - frame.cy);
      assert.ok(Math.abs(startR - frame.metrics.ro) <= 1, `start radius ${startR}`);
      const startAngle = ((Math.atan2(callout!.leader.x1 - frame.cx, -(callout!.leader.y1 - frame.cy)) * 180) / Math.PI + 360) % 360;
      const delta = Math.min(Math.abs(startAngle - mid), 360 - Math.abs(startAngle - mid));
      assert.ok(delta <= 1, `start angle ${startAngle} vs ${mid}`);
      assert.equal(onBoxEdge(callout!.box, callout!.leader.x2, callout!.leader.y2), true);
      const dialLeft = (item.width - frame.view) / 2;
      for (const point of [
        { x: callout!.leader.x1, y: callout!.leader.y1 },
        { x: callout!.leader.x2, y: callout!.leader.y2 },
        { x: callout!.box.x, y: callout!.box.y },
        { x: callout!.box.x + callout!.box.w, y: callout!.box.y + callout!.box.h },
      ]) {
        const screenX = dialLeft + point.x;
        assert.ok(screenX >= 0 && screenX <= item.width, `x ${screenX}`);
        assert.ok(point.y >= 0 && point.y <= frame.height + 40, `y ${point.y}`);
      }
      const sun = phoneDialChrome(item.width, item.now).sunBox;
      assert.equal(
        segmentHitsBox(callout!.leader.x1, callout!.leader.y1, callout!.leader.x2, callout!.leader.y2, sun),
        false,
        `${item.id} leader crosses the sun`,
      );
    });
  }
});
