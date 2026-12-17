import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
function styleBlock(source: string, name: string): string {
  const start = source.indexOf(name + ': {');
  if (start < 0) return '';
  const end = source.indexOf('}', start);
  return source.slice(start, end);
}
function lum(hex: string): number {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test('portrait Today date strip: selected day is an outline with ink text, like landscape', () => {
  const picker = read('components/HorizontalDatePicker.tsx');
  const sel = styleBlock(picker, '  dateCardSelected');
  assert.equal(sel.includes('MaterialColors.primary'), false, 'no orange fill');
  assert.ok(sel.includes("'#FFFFFF'"), 'white/outline background');
  assert.ok(sel.includes("'#0F1419'"), 'ink outline');
  for (const name of ['  dayTextSelected', '  dateTextSelected']) {
    assert.ok(styleBlock(picker, name).includes("'#0F1419'"), name);
  }
});

test('portrait Today date strip: Saturday/Sunday cells reach 4.5:1', () => {
  const picker = read('components/HorizontalDatePicker.tsx');
  const sat = styleBlock(picker, '  dateCardSaturday');
  const sun = styleBlock(picker, '  dateCardSunday');
  const bg = (block: string) => (block.match(/backgroundColor: '(#[0-9A-Fa-f]{6})'/) ?? [])[1];
  // Either the tint is removed (card uses the neutral dateCard background #F5F5F5) or contrast >= 4.5.
  const satBg = bg(sat) ?? '#F5F5F5';
  const sunBg = bg(sun) ?? '#F5F5F5';
  const fg = (name: string) => (styleBlock(picker, name).match(/color: '(#[0-9A-Fa-f]{6})'/) ?? [])[1];
  const satFg = fg('  dayTextSaturday');
  const sunFg = fg('  dayTextSunday');
  assert.equal(satFg, fg('  dateTextSaturday'));
  assert.equal(sunFg, fg('  dateTextSunday'));
  for (const cardBg of [satBg, '#FFFBF2']) assert.ok(contrast(satFg, cardBg) >= 4.5, `sat ${contrast(satFg, cardBg)}`);
  for (const cardBg of [sunBg, '#FFFBF2']) assert.ok(contrast(sunFg, cardBg) >= 4.5, `sun ${contrast(sunFg, cardBg)}`);
});

test('default theme timeline blocks: #F7F9F9, 4px activity bar, 1px subtle border; kids keep tints', () => {
  const t = read('components/TimelineViewV2.tsx');
  assert.ok(t.includes("backgroundColor: tokens.tintCards ? colorScheme.surface : '#F7F9F9'"));
  assert.ok(t.includes('borderLeftWidth: tokens.tintCards ? 6 : 4'));
  assert.ok(t.includes('borderWidth: tokens.tintCards ? 2 : 1'));
  assert.ok(t.includes('borderColor: tokens.tintCards ? SoftPopColors.white : tokens.border.subtle'));
});

test('default theme: activity cards and sheets show a solid icon in the activity color, no pastel tile', () => {
  const card = read('components/DraggableActivityCard.tsx');
  assert.ok(card.includes('flat={!tokens.tintCards}'));
  const add = read('components/AddActivitySheet.tsx');
  assert.ok(add.includes('flat={!tokens.tintCards}'));
  const tomorrow = read('components/TomorrowSheet.tsx');
  assert.equal((tomorrow.match(/flat=\{!tokens\.tintCards\}/g) ?? []).length, 4);
});

test('timeline top block is not clipped: top padding and snapped initial scroll', () => {
  const t = read('components/TimelineViewV2.tsx');
  assert.ok(t.includes('paddingTop: TIMELINE_TOP_PADDING'));
  assert.ok(t.includes('timelineInitialScrollY('));
  assert.ok(t.includes('top: block.top + BLOCK_INSET + TIMELINE_TOP_PADDING'));
  assert.ok(t.includes('top: nowLineOffset + TIMELINE_TOP_PADDING'));
});

test('kids plan: outer panels have no white card behind nested cards', () => {
  const plan = read('screens/PlanScheduleScreen.tsx');
  assert.ok(plan.includes("tokens.id === 'kids' && styles.kidsFlatPanel"));
});

test('landscape Today list end clears the tab bar by at least 16pt', () => {
  const today = read('screens/TodayScreen.tsx');
  assert.ok(today.includes('wideAccessory && { paddingBottom: Math.max(scrollEndPadding, tabBarChrome.barHeight + 16) }'));
});

test('selected day keeps the ink outline even when it is today', () => {
  const picker = read('components/HorizontalDatePicker.tsx');
  assert.ok(picker.lastIndexOf('selected && styles.dateCardSelected') > picker.indexOf('todayDate && styles.dateCardToday'));
});

test('kids plan: timeline background follows the theme canvas, not a white card', () => {
  const t = read('components/TimelineViewV2.tsx');
  assert.ok(t.includes('style={[styles.container, { backgroundColor: tokens.bg.canvas }]}'));
});
