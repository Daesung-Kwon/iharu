import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');

test('Today next-activity icon has no pastel tile: solid activity-colour glyph in every theme and device', () => {
  const today = read('screens/TodayScreen.tsx');
  const stage = read('components/today/TodayFocusStage.tsx');
  assert.ok(today.includes('TodayDialBoard'));
  assert.ok(stage.includes('flat'));
  assert.ok(stage.includes('ActivityIcon'));
  assert.equal(/FFD6E6/i.test(today), false);
  assert.equal(/FFD6E6/i.test(stage), false);
});

test('WeekStrip (landscape + phone/SE) weekend labels use the same Sat/Sun colours as iPad portrait', () => {
  const strip = read('components/WeekStrip.tsx');
  assert.ok(strip.includes("'#1565C0'"), 'Saturday colour');
  assert.ok(strip.includes("'#C62828'"), 'Sunday colour');
  assert.ok(/index === 5/.test(strip) && /index === 6/.test(strip), 'Sat/Sun detected by weekday index');
});
