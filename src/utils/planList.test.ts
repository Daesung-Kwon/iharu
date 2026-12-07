import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clampDuration, defaultStart, findConflict, findNextFreeStart, formatRange, fromMinutes, sortByStart, timeEditSeed, timeEditUnchanged, validateSlot } from './planList';

const items = [
  { id: 'b', startTime: '15:50', endTime: '16:10', name: '독서' },
  { id: 'a', startTime: '15:00', endTime: '15:30', name: '수학' },
  { id: 'c', startTime: '16:30', endTime: '17:10', name: '피아노' },
];

test('formats and sorts', () => {
    assert.equal(fromMinutes(905), '15:05');
    assert.equal(formatRange('15:00', '15:30'), '15:00~15:30');
    assert.deepEqual(sortByStart(items).map(i => i.id), ['a', 'b', 'c']);
  });
test('finds overlaps, including partly covered slots', () => {
    assert.equal(findConflict(items, 15 * 60 + 30, 30)?.id, 'b'); // 15:30~16:00 hits 15:50
    assert.equal(findConflict(items, 15 * 60 + 30, 20), null); // 15:30~15:50 fits
    assert.equal(findConflict(items, 16 * 60 + 10, 20), null);
  });
test('suggests the next free start', () => {
    assert.equal(findNextFreeStart(items, 30, 15 * 60), 17 * 60 + 10);
    assert.equal(findNextFreeStart(items, 20, 15 * 60), 15 * 60 + 30);
    assert.equal(findNextFreeStart([], 30, 23 * 60 + 40), null);
  });
test('validates with a clear Korean message', () => {
    const r = validateSlot(items, 15 * 60 + 10, 30);
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.message, "'수학'(15:00~15:30) 일정과 겹쳐요.");
      assert.equal(r.suggestion, 17 * 60 + 10);
    }
    assert.deepEqual(validateSlot(items, 9 * 60, 30), { ok: true, endTime: '09:30' });
    const late = validateSlot([], 23 * 60 + 50, 30);
    assert.equal(late.ok, false);
    if (!late.ok) assert.equal(late.suggestion, 23 * 60 + 30);
  });
test('clamps duration and picks a default start', () => {
    assert.equal(clampDuration(5), 10);
    assert.equal(clampDuration(999), 240);
    assert.equal(defaultStart([], 30), 7 * 60);
    assert.equal(defaultStart(items, 30), 17 * 60 + 10);
  });


test('default start is the first free time after the last item', () => {
  assert.equal(fromMinutes(defaultStart(items, 30)), '17:10');
  assert.equal(fromMinutes(defaultStart([{ id: '1', startTime: '09:00', endTime: '09:25' }], 30)), '09:30');
});

test('time edit prefills the item start and duration, and an unchanged save is a no-op', () => {
  const item = { id: 'play', startTime: '08:10', endTime: '08:40', name: '놀이 시간' };
  const others = [
    { id: 'read', startTime: '09:00', endTime: '09:30', name: '책 읽기' },
    { id: 'home', startTime: '10:40', endTime: '11:10', name: '숙제하기' },
  ];
  const seed = timeEditSeed(item);
  assert.equal(fromMinutes(seed.startMin), '08:10');
  assert.equal(seed.durationMin, 30);
  assert.equal(fromMinutes(defaultStart(others, seed.durationMin)), '11:10');
  assert.notEqual(seed.startMin, defaultStart(others, seed.durationMin));
  const end = fromMinutes(seed.startMin + seed.durationMin);
  assert.equal(timeEditUnchanged(item, fromMinutes(seed.startMin), end), true);
  assert.equal(timeEditUnchanged(item, '11:10', '11:40'), false);

  const sheet = readFileSync('src/components/AddActivitySheet.tsx', 'utf8');
  const screen = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
  assert.ok(sheet.includes('timeOnly && timeSeed'));
  assert.ok(sheet.includes('timeSeed.startMin'));
  assert.ok(screen.includes('timeEditSeed(editing)'));
  assert.ok(screen.includes('timeEditUnchanged(target, time, endTime)'));
});
