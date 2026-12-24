import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

test('Plan switches list and clock with one header icon, not a 목록/시계 segment', () => {
  const plan = read('screens/PlanScheduleScreen.tsx');
  assert.ok(plan.includes('PlanClockToggle'));
  assert.ok(plan.includes('VacationDialPanel'));
  assert.equal(plan.includes('목록 / 시계') || plan.includes('목록/시계'), false);
  assert.equal(plan.includes('원판'), false);
  const toggle = read('features/vacationDial/PlanClockToggle.tsx');
  assert.ok(toggle.includes('plan-clock-toggle'));
  assert.ok(toggle.includes('MIN_TOUCH_TARGET'));
  assert.ok(toggle.includes('CLOCK_TOGGLE_LIST_ICON'));
  assert.ok(toggle.includes('CLOCK_TOGGLE_CLOCK_ICON'));
  assert.equal(toggle.includes('ih-activity'), false);
  assert.ok(plan.includes('clockOpen && !isCompact'));
  assert.ok(plan.includes('bottomInset={tabBarOffset}'));
  assert.ok(plan.includes('{!clockOpen ? ('));
  assert.ok(plan.includes('{!clockOpen ? (\n            <View style={[styles.panelHeader, { backgroundColor: tokens.bg.canvas, zIndex: 2 }]}'));
  const panel = read('features/vacationDial/VacationDialPanel.tsx');
  assert.ok(panel.includes('+ 직접 추가'));
  assert.ok(panel.includes('EMPTY_PRESET_CTA'));
  const dial = read('features/vacationDial/VacationDial.tsx');
  assert.ok(dial.includes('numberOfTaps(2)'));
  assert.ok(dial.includes('iconOverlayOrigin'));
  assert.ok(dial.includes('testID="vacation-dial-labels"'));
  assert.ok(dial.includes('StyleSheet.absoluteFill'));
  assert.ok(dial.includes('needleTipRadius'));
  assert.ok(dial.includes('needleStartRadius'));
  assert.ok(dial.includes('adjustsFontSizeToFit'));
  assert.ok(dial.includes('NEEDLE_DOT_RADIUS'));
  assert.ok(dial.includes('sliceIconSizeForChord'));
  assert.ok(dial.includes('focusTitleAnchorId'));
  assert.ok(dial.includes('testID="vacation-dial-titles"'));
  assert.ok(dial.includes('nudgeTitleFromNeedle'));
  assert.equal(dial.includes('1 / Math.max(1, camera.scale)'), false);
  assert.ok(dial.includes('vacation-dial-center'));
  assert.ok(dial.includes('#CBD5E1'));
  assert.ok(dial.includes('#536471'));
  assert.ok(panel.includes('vacation-dial-summary'));
  assert.ok(panel.includes('clockShowsScheduleSummary'));
});

test('clock chrome avoids banned symbols, shadows, and the word 원판', () => {
  const files = [
    'features/vacationDial/VacationDial.tsx',
    'features/vacationDial/VacationDialPanel.tsx',
    'features/vacationDial/PlanClockToggle.tsx',
    'features/vacationDial/focus.ts',
  ];
  for (const file of files) {
    const text = read(file);
    assert.equal(text.includes('원판'), false, file);
    assert.equal(text.includes('\u00B7'), false, file);
    assert.equal(text.includes('\u2192'), false, file);
    assert.equal(/fontWeight:\s*'500'/.test(text), false, file);
    assert.equal(/shadowOpacity:\s*0\.[1-9]/.test(text), false, file);
    assert.equal(text.includes('LinearGradient'), false, file);
  }
});
