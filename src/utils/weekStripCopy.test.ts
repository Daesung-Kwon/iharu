import test from 'node:test';
import assert from 'node:assert/strict';
import { weekKeptLine, weekKeptSummary } from './weekStripCopy';

test('zero kept days show no line', () => {
  assert.equal(weekKeptSummary(0), '');
  assert.equal(weekKeptLine(0, true), '');
  assert.equal(weekKeptLine(0, false), '');
});

test('kept days stay a compliment', () => {
  assert.equal(weekKeptSummary(1), '1일 지켰어요');
  assert.equal(weekKeptSummary(3), '3일 지켰어요');
  assert.equal(weekKeptLine(3, true), '이번 주 3일 지켰어요');
  assert.equal(weekKeptLine(3, false), '3일 지켰어요');
});
