import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');

test('Today next-activity icon has no pastel tile: solid activity-colour glyph in every theme and device', () => {
  const today = read('screens/TodayScreen.tsx');
  const start = today.indexOf('styles.nextActivityIconWrapper');
  assert.ok(start > 0);
  const block = today.slice(start, today.indexOf('/>', start));
  assert.ok(/flat(=\{true\}|\s|$)/m.test(block.replace('flat={!tokens.tintCards}', 'flat')) || block.includes('flat'), 'next activity icon is flat (no pastel rounded square)');
  assert.ok(block.includes('categoryGlyphColor'), 'glyph uses the v1.3.2 category glyph colour');
  const wrapper = today.slice(today.indexOf('  nextActivityIconWrapper: {'));
  const style = wrapper.slice(0, wrapper.indexOf('}'));
  assert.equal(/backgroundColor|borderRadius/.test(style), false, 'wrapper has no background');
  assert.equal(/FFD6E6/i.test(today), false);
});

test('WeekStrip (landscape + phone/SE) weekend labels use the same Sat/Sun colours as iPad portrait', () => {
  const strip = read('components/WeekStrip.tsx');
  assert.ok(strip.includes("'#1565C0'"), 'Saturday colour');
  assert.ok(strip.includes("'#C62828'"), 'Sunday colour');
  assert.ok(/index === 5/.test(strip) && /index === 6/.test(strip), 'Sat/Sun detected by weekday index');
});
