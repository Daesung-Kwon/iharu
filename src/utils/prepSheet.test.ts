import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toLocalDateString } from './dateUtils';
import { tomorrowKeyFrom } from './planAhead';
import { openTomorrow, registerOpenTomorrow, resetOpenTomorrowForTests, takeTomorrowReturn } from './openTomorrow';
import {
  DATE_ROLLED_TOAST,
  guardPlanClock,
  prepSheetHost,
  prepSheetReducer,
  type PrepSheetState,
} from './prepSheet';

test('one modal hosts both sheets and BACK from time does not close it', () => {
  let state: PrepSheetState = prepSheetReducer(null, { type: 'open-tomorrow' });
  assert.deepEqual(prepSheetHost(state), { visible: true, view: 'tomorrow' });
  state = prepSheetReducer(state, { type: 'open-time', itemId: 'item-1' });
  assert.deepEqual(state, { kind: 'time', itemId: 'item-1' });
  assert.equal(prepSheetHost(state).visible, true);
  assert.equal(prepSheetHost(state).view, 'time');

  state = prepSheetReducer(state, { type: 'back' });
  assert.deepEqual(state, { kind: 'tomorrow' });
  assert.equal(prepSheetHost(state).visible, true);

  state = prepSheetReducer(state, { type: 'close-time' });
  assert.deepEqual(state, { kind: 'tomorrow' });

  state = prepSheetReducer(state, { type: 'back' });
  assert.equal(state, null);
  assert.deepEqual(prepSheetHost(state), { visible: false, view: null });
});

test('time close returns to tomorrow; rollover and seal close the host', () => {
  const time = prepSheetReducer({ kind: 'tomorrow' }, { type: 'open-time', itemId: 'a' });
  assert.deepEqual(prepSheetReducer(time, { type: 'close-time' }), { kind: 'tomorrow' });
  assert.deepEqual(prepSheetReducer(time, { type: 'dismiss' }), { kind: 'tomorrow' });
  assert.equal(prepSheetReducer(time, { type: 'rollover' }), null);
  assert.equal(prepSheetReducer({ kind: 'tomorrow' }, { type: 'close-all' }), null);
  assert.equal(prepSheetReducer({ kind: 'tomorrow' }, { type: 'dismiss' }), null);
  assert.equal(prepSheetReducer({ kind: 'tomorrow' }, { type: 'rollover' }), null);
  assert.deepEqual(
    prepSheetReducer({ kind: 'tomorrow' }, { type: 'close-time' }),
    { kind: 'tomorrow' },
  );
});

test('the live clock aborts a rolled target and names the toast', () => {
  const evening = new Date(2026, 11, 5, 23, 59, 59);
  const today = toLocalDateString(evening);
  const tomorrow = tomorrowKeyFrom(today)!;
  const open = guardPlanClock({ targetKey: tomorrow, screenTodayKey: today, now: evening });
  assert.equal(open.ok, true);

  const midnight = new Date(2026, 11, 6, 0, 0, 1);
  const rolled = guardPlanClock({ targetKey: tomorrow, screenTodayKey: today, now: midnight });
  assert.equal(rolled.ok, false);
  if (!rolled.ok) {
    assert.equal(rolled.reason, 'date-rolled');
    assert.equal(rolled.toast, DATE_ROLLED_TOAST);
    assert.equal(rolled.toast, '날짜가 바뀌었어요. 고른 건 오늘 일정에 있어요');
    assert.equal(rolled.todayKey, toLocalDateString(midnight));
  }
});

test('place and seal read the clock before they change tomorrow', () => {
  const today = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
  const placeStart = today.indexOf('const placeTomorrow');
  const placeEnd = today.indexOf('const unplaceTomorrow');
  const place = today.slice(placeStart, placeEnd);
  assert.ok(place.indexOf('abortIfDateRolled') < place.indexOf('addScheduleItem'));
  const unplaceStart = today.indexOf('const unplaceTomorrow');
  const unplaceEnd = today.indexOf('const openTimeEdit');
  const unplace = today.slice(unplaceStart, unplaceEnd);
  assert.ok(unplace.indexOf('abortIfDateRolled') < unplace.indexOf('removeScheduleItem'));
  const saveStart = today.indexOf('const saveTimeEdit');
  const saveEnd = today.indexOf('const sealTomorrow');
  const save = today.slice(saveStart, saveEnd);
  assert.ok(save.indexOf('abortIfDateRolled') < save.indexOf('updateScheduleItem'));
  const sealStart = today.indexOf('const sealTomorrow');
  const sealEnd = today.indexOf('const openHistory');
  const seal = today.slice(sealStart, sealEnd);
  assert.ok(seal.indexOf('abortIfDateRolled') < seal.indexOf('seal('));
  assert.match(seal, /seal\(sheetKey, undefined, undefined, sheetItems\)/);
  assert.ok(today.includes('requestPlanDateChangedToast()'));
  assert.equal(today.includes('showToast(guard.toast)'), false);
  assert.ok(today.includes('refreshTodayKey()'));

  const marker = today.indexOf('prepSheetHost(sheet)');
  const hostAt = today.lastIndexOf('<Modal', marker);
  const host = today.slice(hostAt, today.indexOf('AllowanceHistorySheet', marker));
  assert.equal(host.match(/<Modal/g)?.length, 1);
  assert.ok(host.includes('<TomorrowSheet'));
  assert.ok(host.includes('<AddActivitySheet'));
  assert.ok(host.includes('embedded'));
  assert.ok(host.includes('onRequestClose'));
});

test('the plan tab chip opens the shared tomorrow sheet and does not seal', () => {
  resetOpenTomorrowForTests();
  const seen: string[] = [];
  const unregister = registerOpenTomorrow(() => seen.push('today'));
  openTomorrow();
  assert.deepEqual(seen, ['today']);
  unregister();
  openTomorrow();
  const late = registerOpenTomorrow(() => seen.push('late'));
  assert.deepEqual(seen, ['today', 'late']);
  late();
  resetOpenTomorrowForTests();

  const plan = readFileSync('src/screens/PlanScheduleScreen.tsx', 'utf8');
  const today = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
  const start = plan.indexOf('const openTomorrowPrep');
  const body = plan.slice(start, plan.indexOf('const handleDateChange'));
  assert.ok(body.includes("openTomorrow({ returnTo: 'PlanSchedule' })"));
  assert.ok(today.includes('takeTomorrowReturn()'));
  assert.equal(body.includes('setSelectedDate'), false);
  assert.equal(plan.includes('seal('), false);
  assert.equal(today.match(/seal\(/g)?.length, 1);
  assert.ok(today.includes('registerOpenTomorrow'));
  assert.ok(today.includes('tomorrowKeyFrom(todayKey)'));
  assert.ok(plan.includes('testID="plan-tomorrow-chip"'));
});

test('the plan tab gets the user back after the tomorrow sheet closes', () => {
  resetOpenTomorrowForTests();
  const stop = registerOpenTomorrow(() => {});
  assert.equal(openTomorrow({ returnTo: 'PlanSchedule' }), true);
  assert.equal(takeTomorrowReturn(), 'PlanSchedule');
  assert.equal(takeTomorrowReturn(), null);
  openTomorrow();
  assert.equal(takeTomorrowReturn(), null);
  stop();
  resetOpenTomorrowForTests();
});
