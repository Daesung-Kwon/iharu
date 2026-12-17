import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');

test('portrait Today shows the week once: one full WeekStrip, no scrolling date strip, no summary row', () => {
  const today = read('screens/TodayScreen.tsx');
  assert.equal(today.includes('<HorizontalDatePicker'), false, 'horizontal date strip removed');
  assert.equal(/variant=\{showDatePicker \? 'summary'/.test(today), false, 'summary row removed');
  const strips = today.match(/<WeekStrip[\s\S]*?\/>/g) ?? [];
  assert.ok(strips.length >= 1);
  for (const s of strips) assert.ok(s.includes('variant="full"'), 'every WeekStrip is the full 7-day strip');
});

test('portrait Today header height counts one full week strip only', () => {
  const h = read('screens/todayHeader.ts');
  const body = h.slice(h.indexOf('export function todayAccessoryHeight'));
  const fn = body.slice(0, body.indexOf('\n}\n'));
  assert.equal(fn.includes('horizontalDatePickerHeight()'), false, 'no date-strip height reserved');
});

test('WeekStrip selected day outline is #0F1419 in every theme, weekend labels #1565C0/#C62828', () => {
  const strip = read('components/WeekStrip.tsx');
  assert.ok(/borderColor: '#0F1419'/.test(strip), 'ink outline');
  assert.ok(strip.includes("'#1565C0'") && strip.includes("'#C62828'"));
  assert.equal(/horizontal/.test(strip), false, 'no horizontal scroll');
});
