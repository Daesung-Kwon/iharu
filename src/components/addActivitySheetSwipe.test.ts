import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeSwipedStartMin, stepStartBy, SWIPE_PX_PER_TICK } from '../utils/startTimeSwipe';

const sheet = readFileSync(join(__dirname, 'AddActivitySheet.tsx'), 'utf8');
const feedback = readFileSync(join(__dirname, '../utils/feedback.ts'), 'utf8');

test('swipe snaps to 15-minute marks from the drag origin', () => {
  assert.equal(SWIPE_PX_PER_TICK, 24);
  assert.equal(computeSwipedStartMin(610, 0), 610);
  assert.equal(computeSwipedStartMin(610, 23), 610);
  assert.equal(computeSwipedStartMin(610, 24), 615);
  assert.equal(computeSwipedStartMin(610, 47), 615);
  assert.equal(computeSwipedStartMin(610, 48), 630);
  assert.equal(computeSwipedStartMin(610, -24), 600);
  assert.equal(computeSwipedStartMin(610, -48), 585);
  assert.equal(computeSwipedStartMin(615, 24), 630);
  assert.equal(computeSwipedStartMin(615, -24), 600);
});

test('swipe respects the existing start bounds 00:00 and 23:50', () => {
  assert.equal(computeSwipedStartMin(0, -240), 0);
  assert.equal(computeSwipedStartMin(0, 24), 15);
  assert.equal(computeSwipedStartMin(1430, 240), 1430);
  assert.equal(computeSwipedStartMin(1430, -24), 1425);
  assert.equal(computeSwipedStartMin(1425, 24), 1430);
});

test('round-trip drags restore the original value', () => {
  for (const origin of [0, 610, 615, 1425, 1430]) {
    assert.equal(computeSwipedStartMin(origin, 0), origin);
  }
  assert.equal(computeSwipedStartMin(610, 24), 615);
  assert.equal(computeSwipedStartMin(610, 72), 645); // spec table says 655, but 3 ticks from 10:10 snap to 10:15, 10:30, 10:45
});

test('VoiceOver adjustable steps by 15 minutes within bounds', () => {
  assert.equal(stepStartBy(610, 1), 625);
  assert.equal(stepStartBy(610, -1), 595);
  assert.equal(stepStartBy(0, -1), 0);
  assert.equal(stepStartBy(1430, 1), 1430);
  assert.equal(stepStartBy(1420, 1), 1430);
});

test('start time value uses a horizontal-first PanResponder and keeps the buttons', () => {
  assert.ok(sheet.includes('computeSwipedStartMin(swipeOriginRef.current, g.dx)'));
  assert.ok(sheet.includes('Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5'));
  assert.equal(sheet.includes('gesture-handler'), false);
  assert.ok(sheet.includes('{...startSwipe.panHandlers}'));
  assert.ok(sheet.includes('label="10분 앞으로"'));
  assert.ok(sheet.includes('label="10분 뒤로"'));
  assert.ok(sheet.includes('>1시간 앞</Text>'));
  assert.ok(sheet.includes('>1시간 뒤</Text>'));
  assert.ok(sheet.includes('Math.max(0, Math.min(DAY_END_MIN - TIME_STEP_MIN, s + delta))'));
});

test('start time value is adjustable for VoiceOver', () => {
  const at = sheet.indexOf('testID="start-time-swipe"');
  assert.ok(at > 0);
  const block = sheet.slice(at, sheet.indexOf('</View>', at));
  assert.ok(block.includes('accessibilityRole="adjustable"'));
  assert.ok(block.includes("accessibilityLabel=\"시작 시간\""));
  assert.ok(block.includes('accessibilityValue={{ text: fromMinutes(start) }}'));
  assert.ok(block.includes("accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}"));
  assert.ok(block.includes('onAccessibilityAction={onStartAdjust}'));
});

test('tick haptic fires only when the value changes', () => {
  assert.ok(feedback.includes('export function playSelectionTick'));
  assert.ok(feedback.includes('Haptics.selectionAsync()'));
  assert.ok(feedback.includes('export function playCompleteFeedback'));
  const move = sheet.slice(sheet.indexOf('onPanResponderMove: (_, g) => {'));
  const body = move.slice(0, move.indexOf('},'));
  assert.ok(body.includes('if (next === swipeLastRef.current) return;'));
  assert.ok(body.indexOf('return;') < body.indexOf('playSelectionTick()'));
});

test('affordance keeps v1.4 rules and existing stepper polish', () => {
  assert.ok(sheet.includes('>좌우로 밀어 15분 조절</Text>'));
  const hint = sheet.split('\n').find(l => /^\s*swipeHint:\s*\{/.test(l)) ?? '';
  assert.ok(hint.includes('fontSize: 13'), hint);
  const capsule = sheet.split('\n').find(l => /^\s*swipeValue:\s*\{/.test(l)) ?? '';
  assert.ok(capsule.includes('marginVertical: 4'), capsule);
  assert.ok(sheet.includes('borderColor: tokens.border.strong'));
  const value = sheet.split('\n').find(l => /^\s*value:\s*\{/.test(l)) ?? '';
  assert.ok(value.includes("fontVariant: ['tabular-nums']"));
  const hourRow = sheet.split('\n').find(l => /^\s*hourRow:\s*\{/.test(l)) ?? '';
  assert.ok(hourRow.includes('gap: 8') && hourRow.includes('marginTop: 8'));
  assert.ok(sheet.includes('flat={!tokens.tintCards}'));
  for (const banned of ['\u00B7', '\u2013', '\u2014', '\u2192', 'Animated.spring', '#F0565A', '#FF6B6B', '#FFF9F0']) {
    assert.equal(sheet.includes(banned), false, banned);
  }
});

test('r2: activity chips use the 4pt scale so all 8 fit within 3 rows on compact screens', () => {
  const chip = sheet.split('\n').find(l => /^\s*chip:\s*\{/.test(l)) ?? '';
  assert.ok(chip.includes('gap: 4'), chip);
  assert.ok(chip.includes('paddingHorizontal: 8'), chip);
  assert.ok(chip.includes('minHeight: MIN_TOUCH_TARGET'), chip);
  const chipText = sheet.split('\n').find(l => /^\s*chipText:\s*\{/.test(l)) ?? '';
  assert.ok(chipText.includes('fontSize: 14'), chipText);
  assert.ok(sheet.includes('<ActivityIcon activity={a} size={24} flat={!tokens.tintCards}'));
  const chips = sheet.split('\n').find(l => /^\s*chips:\s*\{/.test(l)) ?? '';
  assert.ok(chips.includes('gap: 8'), chips);
});
