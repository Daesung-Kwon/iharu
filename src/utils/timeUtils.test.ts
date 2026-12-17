import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRemainingTime, formatRemainingTimeParts } from './timeUtils';

const join = (parts: Array<{ text: string; bold: boolean }>) => parts.map(p => p.text).join('');
const bolds = (parts: Array<{ text: string; bold: boolean }>) => parts.filter(p => p.bold).map(p => p.text);

test('remaining minutes bold only the number', () => {
  const parts = formatRemainingTimeParts(31);
  assert.equal(join(parts), '31분 남음');
  assert.deepEqual(bolds(parts), ['31']);
});

test('remaining hours and minutes bold only the numbers', () => {
  const parts = formatRemainingTimeParts(80);
  assert.equal(join(parts), '1시간 20분 남음');
  assert.deepEqual(bolds(parts), ['1', '20']);
  assert.deepEqual(bolds(formatRemainingTimeParts(120)), ['2']);
  assert.equal(join(formatRemainingTimeParts(120)), '2시간 남음');
});

test('past time has no bold part', () => {
  const parts = formatRemainingTimeParts(-5);
  assert.equal(join(parts), '시간 지남');
  assert.deepEqual(bolds(parts), []);
});

test('parts join to the same text as formatRemainingTime', () => {
  for (const m of [-1, 0, 5, 31, 59, 60, 61, 80, 120, 185]) {
    assert.equal(join(formatRemainingTimeParts(m)), formatRemainingTime(m));
  }
});
