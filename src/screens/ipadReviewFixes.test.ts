import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
/** Text of a StyleSheet entry "name: { ... }" (first occurrence). */
function styleBlock(source: string, name: string): string {
  const start = source.indexOf(name + ': {');
  if (start < 0) return '';
  const end = source.indexOf('}', start);
  return source.slice(start, end);
}

test('settings never auto-scrolls on open, so 화면 테마 stays at the top', () => {
  const profile = read('screens/ProfileScreen.tsx');
  assert.equal(profile.includes('proofScrolled'), false);
  assert.equal(profile.includes('settingsScrollRef.current?.scrollTo'), false);
});

test('timeline empty-slot label uses muted ink at full opacity', () => {
  const timeline = read('components/TimelineViewV2.tsx');
  const block = styleBlock(timeline, '  dropZoneText');
  assert.ok(timeline.includes('styles.dropZoneText,\n                  { color: tokens.text.muted },'), 'slot label colour');
  assert.equal(block.includes('opacity:'), false);
});

test('selected plan view segment is ink background with white label', () => {
  const plan = read('screens/PlanScheduleScreen.tsx');
  assert.ok(styleBlock(plan, '  viewModeButtonActive').includes("'#0F1419'"));
  assert.ok(styleBlock(plan, '  viewModeButtonTextActive').includes("'#FFFFFF'"));
});

test('tablet plan activity list cards are neutral with a 4px category bar', () => {
  const card = read('components/DraggableActivityCard.tsx');
  assert.ok(card.includes("backgroundColor: '#F7F9F9'"));
  assert.equal(card.includes('colorScheme.surface'), false);
  assert.ok(styleBlock(card, '    categoryBar').includes('width: 4'));
});

test('tablet plan bottom padding clears the tab bar by at least 16pt', () => {
  const plan = read('screens/PlanScheduleScreen.tsx');
  assert.ok(plan.includes('paddingBottom: Math.max(tabBarOffset + 8, tabBarChrome.barHeight + 16)'));
});
