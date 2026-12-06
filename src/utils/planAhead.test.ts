import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYS } from '../services/storageKeys';
import type { Activity } from '../types';
import {
  emptyPlanSealed, isDateSealed, isLocalDateKey, isPlanSealedFile, isSealed, mergePlanSealed,
  MIN_ITEMS_TO_SEAL, parsePlanSealed, PLAN_SEALED_VERSION, scheduleItemCount, seal, sealDate,
  setPlanAheadAfterSealForTests, topActivities, visibleActivities, PlanAheadStore,
} from './planAhead';

const ISO = '2026-12-05T11:30:00.000Z';
const LATER = '2026-12-05T18:00:00.000Z';

function memory(initial: Record<string, string> = {}): PlanAheadStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => { data.set(key, value); },
  };
}

const activity = (id: string, name: string, originalDefaultId?: string): Activity => ({
  id,
  name,
  emojiKey: 'music',
  colorKey: 'yellow',
  durationMinutes: 30,
  category: 'music',
  isDefault: false,
  originalDefaultId,
  createdAt: 'c',
  updatedAt: 'u',
});

const schedules = (rows: { date: string; activityIds: string[]; items?: number }[]) => JSON.stringify(
  rows.map(row => ({
    date: row.date,
    items: row.activityIds.length > 0
      ? row.activityIds.map(activityId => ({ activityId }))
      : Array.from({ length: row.items ?? 0 }, () => ({})),
  })),
);

test('a seal record is versioned and a short or invalid date cannot be sealed', () => {
  assert.equal(MIN_ITEMS_TO_SEAL, 2);
  assert.equal(isLocalDateKey('2026-12-06'), true);
  assert.equal(isLocalDateKey('2026-02-31'), false);
  assert.equal(isLocalDateKey('12-06'), false);
  const file = emptyPlanSealed();
  assert.deepEqual(sealDate(file, '2026-02-31', 3, ISO), { ok: false, reason: 'bad_date' });
  assert.deepEqual(sealDate(file, '2026-12-06', 1, ISO), { ok: false, reason: 'too_few_items' });
  assert.deepEqual(sealDate(file, '2026-12-06', 2.5, ISO), { ok: false, reason: 'too_few_items' });
  assert.equal(file.dates['2026-12-06'], undefined);
});

test('sealing stores sealedAt and itemCount and does not move an existing seal', () => {
  const first = sealDate(emptyPlanSealed(), '2026-12-06', 3, ISO);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.already, false);
  assert.deepEqual(first.sealed, {
    version: PLAN_SEALED_VERSION,
    dates: { '2026-12-06': { sealedAt: ISO, itemCount: 3 } },
  });
  assert.equal(isDateSealed(first.sealed, '2026-12-06'), true);
  assert.equal(isDateSealed(first.sealed, '2026-12-07'), false);
  const again = sealDate(first.sealed, '2026-12-06', 1, LATER);
  assert.equal(again.ok && again.already, true);
  assert.equal(again.ok && again.sealed.dates['2026-12-06'].sealedAt, ISO);
  assert.equal(isPlanSealedFile(first.sealed), true);
});

test('parse keeps versioned records, lifts a flat map, and drops junk', () => {
  assert.deepEqual(parsePlanSealed(null), emptyPlanSealed());
  assert.deepEqual(parsePlanSealed('{oops'), emptyPlanSealed());
  assert.deepEqual(parsePlanSealed([]), emptyPlanSealed());
  const versioned = parsePlanSealed(JSON.stringify({
    version: 1,
    dates: {
      '2026-12-06': { sealedAt: ISO, itemCount: 2 },
      '2026-12-07': { sealedAt: LATER, itemCount: -1, extra: true },
      '2026-02-31': { sealedAt: ISO },
    },
  }));
  assert.deepEqual(versioned, {
    version: 1,
    dates: {
      '2026-12-06': { sealedAt: ISO, itemCount: 2 },
      '2026-12-07': { sealedAt: LATER },
    },
  });
  assert.deepEqual(parsePlanSealed({
    '2026-12-06': ISO,
    nope: { sealedAt: LATER },
  }), {
    version: 1,
    dates: { '2026-12-06': { sealedAt: ISO } },
  });
});

test('merge unions dates, keeps the earlier seal, and fills a missing itemCount', () => {
  const local = parsePlanSealed({
    version: 1,
    dates: {
      '2026-12-06': { sealedAt: ISO },
      '2026-12-08': { sealedAt: ISO, itemCount: 2 },
    },
  });
  const incoming = parsePlanSealed({
    version: 1,
    dates: {
      '2026-12-06': { sealedAt: LATER, itemCount: 4 },
      '2026-12-07': { sealedAt: ISO, itemCount: 3 },
    },
  });
  const before = JSON.stringify(local);
  assert.deepEqual(mergePlanSealed(local, incoming).dates, {
    '2026-12-06': { sealedAt: ISO, itemCount: 4 },
    '2026-12-08': { sealedAt: ISO, itemCount: 2 },
    '2026-12-07': { sealedAt: ISO, itemCount: 3 },
  });
  assert.equal(JSON.stringify(local), before);
});

test('scheduleItemCount sums rows for that date only', () => {
  const raw = schedules([
    { date: '2026-12-06', activityIds: [], items: 1 },
    { date: '2026-12-06', activityIds: [], items: 1 },
    { date: '2026-12-07', activityIds: [], items: 4 },
  ]);
  assert.equal(scheduleItemCount(raw, '2026-12-06'), 2);
  assert.equal(scheduleItemCount(raw, '2026-12-07'), 4);
  assert.equal(scheduleItemCount(raw, '2026-02-31'), 0);
  assert.equal(scheduleItemCount('nope', '2026-12-06'), 0);
});

test('seal refuses fewer than 2 items and is idempotent once stored', async () => {
  const thin = memory({ [KEYS.SCHEDULES]: schedules([{ date: '2026-12-06', activityIds: [], items: 1 }]) });
  assert.equal(await seal('2026-12-06', thin, '2026-12-05'), false);
  assert.equal(await isSealed('2026-12-06', thin), false);
  assert.equal(await seal('2026-12-05', thin, '2026-12-05'), false);
  assert.equal(await seal('2026-12-04', thin, '2026-12-05'), false);
  assert.equal(thin.data.has(KEYS.PLAN_SEALED), false);

  const ready = memory({
    [KEYS.SCHEDULES]: schedules([
      { date: '2026-12-06', activityIds: [], items: 1 },
      { date: '2026-12-06', activityIds: [], items: 1 },
    ]),
  });
  assert.equal(await seal('2026-12-06', ready, '2026-12-05'), true);
  assert.equal(await isSealed('2026-12-06', ready), true);
  const stored = ready.data.get(KEYS.PLAN_SEALED)!;
  const parsed = parsePlanSealed(stored);
  assert.equal(parsed.version, 1);
  assert.equal(parsed.dates['2026-12-06'].itemCount, 2);
  assert.ok(parsed.dates['2026-12-06'].sealedAt);
  assert.equal(await seal('2026-12-06', ready, '2026-12-05'), true);
  assert.equal(ready.data.get(KEYS.PLAN_SEALED), stored);
  assert.equal(await seal('2026-02-31', ready, '2026-12-05'), false);
});

test('sealing a future day pays 1R per unique activity and does not pay again', async () => {
  const store = memory({
    [KEYS.SCHEDULES]: JSON.stringify([{
      date: '2026-12-06',
      items: [
        { id: 'i1', activityId: 'play', orderIndex: 0 },
        { id: 'i2', activityId: 'play', orderIndex: 1 },
        { id: 'i3', activityId: 'read', orderIndex: 2 },
      ],
    }]),
  });
  assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
  const ledger = JSON.parse(store.data.get(KEYS.ALLOWANCE_LEDGER)!) as { amount: number; activityId: string }[];
  assert.deepEqual(ledger.map(entry => entry.activityId), ['play', 'read']);
  assert.equal(ledger.reduce((sum, entry) => sum + entry.amount, 0), 200);
  const before = store.data.get(KEYS.ALLOWANCE_LEDGER);
  assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
  assert.equal(store.data.get(KEYS.ALLOWANCE_LEDGER), before);
  const snap = JSON.parse(store.data.get(KEYS.PLAN_SEALED)!).dates['2026-12-06'].items;
  assert.deepEqual(snap, [
    { itemId: 'i1', activityId: 'play' },
    { itemId: 'i2', activityId: 'play' },
    { itemId: 'i3', activityId: 'read' },
  ]);
});

function futureSchedules() {
  return JSON.stringify([{
    date: '2026-12-06',
    items: [
      { id: 'i1', activityId: 'play', orderIndex: 0 },
      { id: 'i2', activityId: 'read', orderIndex: 1 },
    ],
  }]);
}

test('seal returns before a permission request that never resolves', async () => {
  const store = memory({ [KEYS.SCHEDULES]: futureSchedules() });
  let requestStarted = false;
  setPlanAheadAfterSealForTests(() => {
    requestStarted = true;
    return new Promise(() => {});
  });
  try {
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
    assert.equal(requestStarted, true);
    assert.ok(store.data.has(KEYS.PLAN_SEALED));
    const ledger = JSON.parse(store.data.get(KEYS.ALLOWANCE_LEDGER)!) as { amount: number }[];
    assert.equal(ledger.reduce((sum, entry) => sum + entry.amount, 0), 200);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('a denied or failed permission follow-up leaves the seal and the ledger', async () => {
  const store = memory({ [KEYS.SCHEDULES]: futureSchedules() });
  setPlanAheadAfterSealForTests(async () => {
    throw new Error('permission denied');
  });
  try {
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(store.data.has(KEYS.PLAN_SEALED));
    const ledger = JSON.parse(store.data.get(KEYS.ALLOWANCE_LEDGER)!) as { amount: number }[];
    assert.equal(ledger.reduce((sum, entry) => sum + entry.amount, 0), 200);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('visible activities drop deleted defaults and a default that was customized', () => {
  const defaults = [activity('default-0', '숙제'), activity('default-1', '독서')];
  const custom = [activity('custom-1', '내 숙제', 'default-0')];
  assert.deepEqual(visibleActivities(defaults, custom, []).map(item => item.id), ['default-1', 'custom-1']);
  assert.deepEqual(visibleActivities(defaults, [], ['default-1']).map(item => item.id), ['default-0']);
});

test('topActivities returns the most-used activities, including defaults', async () => {
  const store = memory({
    [KEYS.SCHEDULES]: schedules([
      { date: '2026-12-01', activityIds: ['default-2', 'default-1'] },
      { date: '2026-12-02', activityIds: ['default-2'] },
      { date: '2026-12-03', activityIds: ['default-2'] },
    ]),
  });
  const top = await topActivities(3, store);
  assert.deepEqual(top.slice(0, 2).map(item => item.id), ['default-2', 'default-1']);
  assert.equal(top[0].name, '놀이 시간');
  assert.equal(top.length, 3);

  const hidden = memory({
    [KEYS.DELETED_DEFAULTS]: JSON.stringify(['default-2']),
    [KEYS.SCHEDULES]: schedules([
      { date: '2026-12-01', activityIds: ['default-2', 'default-2', 'default-1'] },
    ]),
    [KEYS.ACTIVITIES]: JSON.stringify([activity('piano', '피아노')]),
  });
  const next = await topActivities(2, hidden);
  assert.equal(next[0].id, 'default-1');
  assert.ok(next.every(item => item.id !== 'default-2'));

  const custom = memory({
    [KEYS.ACTIVITIES]: JSON.stringify([activity('piano', '피아노')]),
    [KEYS.SCHEDULES]: schedules([
      { date: '2026-12-01', activityIds: ['piano', 'piano'] },
      { date: '2026-12-02', activityIds: ['default-0'] },
    ]),
  });
  assert.equal((await topActivities(1, custom))[0].id, 'piano');
  assert.deepEqual(await topActivities(0, custom), []);
  assert.deepEqual(await topActivities(Number.NaN, custom), []);
});
