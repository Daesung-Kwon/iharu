import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KEYS } from '../services/storageKeys';
import type { Activity } from '../types';
import { balanceOf, type AllowanceEntry } from './allowanceLedger';
import { accrueCompletion } from '../services/allowanceStore';
import { activePlanCardCount, netPlanCardAmount } from './allowancePoints';
import { toLocalDateString } from './dateUtils';
import { DATE_ROLLED_TOAST, guardPlanClock, runPrepRolloverEffect } from './prepSheet';
import {
  emptyPlanSealed, isDateSealed, isLocalDateKey, isPlanSealedFile, isSealed, mergePlanSealed,
  distinctActivityIds, isPlanTargetStale, MIN_ITEMS_TO_SEAL, parsePlanSealed, PLAN_SEALED_VERSION,
  reconcilePlanSeals, scheduleItemCount, seal, sealDate, setPlanAheadAfterSealForTests,
  SHEET_CAP_HINT, SHEET_ITEM_CAP, sheetPlaceAction, tomorrowKeyFrom, topActivities,
  visibleActivities, PlanAheadStore,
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
    [KEYS.SCHEDULES]: JSON.stringify([{
      date: '2026-12-06',
      items: [
        { id: 'a', activityId: 'play' },
        { id: 'b', activityId: 'read' },
      ],
    }]),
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

test('seal uses the rows it is given when storage is still one card behind', async () => {
  const store = memory({
    [KEYS.SCHEDULES]: JSON.stringify([{
      date: '2026-12-06',
      items: [{ id: 'i1', activityId: 'play', orderIndex: 0 }],
    }]),
  });
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), false);
    const ok = await seal('2026-12-06', store, '2026-12-05', [
      { id: 'i1', activityId: 'play', orderIndex: 0 },
      { id: 'i2', activityId: 'read', orderIndex: 1 },
    ]);
    assert.equal(ok, true);
    const snap = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED)).dates['2026-12-06'];
    assert.equal(snap.itemCount, 2);
    assert.deepEqual(snap.items, [
      { itemId: 'i1', activityId: 'play' },
      { itemId: 'i2', activityId: 'read' },
    ]);
    assert.equal(balanceOf(ledgerOf(store)), 200);
    // Sealed read-only, and 다시 고치기 while the date stays sealed: a new
    // row list must not replace the snapshot or pay again.
    const locked = store.data.get(KEYS.ALLOWANCE_LEDGER);
    assert.equal(await seal('2026-12-06', store, '2026-12-05', [
      { id: 'n1', activityId: 'music', orderIndex: 0 },
      { id: 'n2', activityId: 'draw', orderIndex: 1 },
    ]), true);
    assert.deepEqual(parsePlanSealed(store.data.get(KEYS.PLAN_SEALED)).dates['2026-12-06'].items, [
      { itemId: 'i1', activityId: 'play' },
      { itemId: 'i2', activityId: 'read' },
    ]);
    assert.equal(store.data.get(KEYS.ALLOWANCE_LEDGER), locked);
    // Re-edit that unseals, then seal again, uses the rows now on screen.
    const opened = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    opened.dates['2026-12-06'].unsealedAt = '2026-12-05T18:00:00.000Z';
    await store.setItem(KEYS.PLAN_SEALED, JSON.stringify(opened));
    assert.equal(await seal('2026-12-06', store, '2026-12-05', [
      { id: 'n1', activityId: 'music', orderIndex: 0 },
      { id: 'n2', activityId: 'draw', orderIndex: 1 },
    ]), true);
    const resealed = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED)).dates['2026-12-06'];
    assert.deepEqual(resealed.items, [
      { itemId: 'n1', activityId: 'music' },
      { itemId: 'n2', activityId: 'draw' },
    ]);
    assert.equal(resealed.itemCount, 2);
    const src = readFileSync('src/utils/planAhead.ts', 'utf8');
    assert.match(src, /flushScheduleSaves/);
    const today = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
    assert.match(today, /seal\(sheetKey, undefined, undefined, sheetItems\)/);
    assert.match(today, /subscribeLedger/);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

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

const row = (id: string, activityId: string) => ({ id, activityId, orderIndex: 0 });

function writeSchedules(
  store: PlanAheadStore & { data: Map<string, string> },
  items: { id: string; activityId: string }[],
  date = '2026-12-06',
) {
  store.data.set(KEYS.SCHEDULES, JSON.stringify([{
    date,
    items: items.map((item, index) => ({ ...item, orderIndex: index })),
  }]));
}

function ledgerOf(store: { data: Map<string, string> }): AllowanceEntry[] {
  const raw = store.data.get(KEYS.ALLOWANCE_LEDGER);
  return raw ? JSON.parse(raw) as AllowanceEntry[] : [];
}

test('the sheet places at most 3 items and a second tap undoes the same activity', () => {
  assert.equal(SHEET_ITEM_CAP, 3);
  // Points at the uncapped path, never back at the same sheet.
  assert.equal(SHEET_CAP_HINT, '3개까지예요. 더 넣으려면 계획 탭에서 내일 날짜로 가요');
  assert.equal(SHEET_CAP_HINT.includes("'내일 준비'"), false);
  const items: { activityId: string }[] = [];
  assert.equal(sheetPlaceAction(items, 'play'), 'place');
  items.push({ activityId: 'play' });
  assert.equal(sheetPlaceAction(items, 'play'), 'remove');
  assert.equal(sheetPlaceAction(items, 'read'), 'place');
  items.push({ activityId: 'read' }, { activityId: 'draw' });
  assert.equal(items.length, 3);
  assert.equal(sheetPlaceAction(items, 'music'), 'blocked');
  assert.equal(sheetPlaceAction(items, 'play'), 'remove');
  assert.equal(sheetPlaceAction([{ activity: { id: 'play' } }], 'play'), 'remove');
});

test('tomorrow sheet opens a tap-only list and keeps the create link at its end', () => {
  const sheet = readFileSync('src/components/TomorrowSheet.tsx', 'utf8');
  assert.ok(sheet.includes('testID="tomorrow-other-activity"'));
  assert.ok(sheet.includes('testID="tomorrow-activity-list"'));
  assert.ok(sheet.includes('testID="tomorrow-cap-hint"'));
  assert.ok(sheet.includes('testID={`tomorrow-activity-${activity.id}`}'));
  assert.equal(sheet.includes('TextInput'), false);
  assert.ok(sheet.includes('SHEET_CAP_HINT'));
  assert.ok(sheet.includes('SHEET_OTHER_ACTIVITY'));
  const listAt = sheet.indexOf('tomorrow-activity-list');
  const createAt = sheet.indexOf('tomorrow-create-activity');
  assert.ok(listAt > 0 && createAt > listAt);
  assert.equal(sheet.includes('onSeal()'), true);
});

test('dropping below 2 unseals, a partial delete tracks the cards that remain, and reseal earns within 3', async () => {
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw'), row('i3b', 'draw')]);
  let prompts = 0;
  setPlanAheadAfterSealForTests(async () => { prompts += 1; });
  try {
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
    assert.equal(prompts, 1);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);

    // The extra "draw" was never a counting card. Removing it changes nothing.
    await reconcilePlanSeals(
      [{ date: '2026-12-06', items: [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw')] }],
      store,
      '2026-12-05T12:00:00.000Z',
      '2026-12-05',
    );
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);
    assert.equal(parsePlanSealed(store.data.get(KEYS.PLAN_SEALED)).dates['2026-12-06'].itemCount, 3);

    // Still 2 distinct activities: stay sealed, reverse only the activity that left.
    await reconcilePlanSeals(
      [{ date: '2026-12-06', items: [row('i1', 'play'), row('i2', 'read')] }],
      store,
      '2026-12-05T12:10:00.000Z',
      '2026-12-05',
    );
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 200);
    const still = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    assert.equal(still.dates['2026-12-06'].unsealedAt, undefined);
    assert.equal(still.dates['2026-12-06'].sealedAt.length > 0, true);
    assert.equal(still.dates['2026-12-06'].itemCount, 2);
    assert.deepEqual(still.dates['2026-12-06'].items?.map(item => item.itemId), ['i1', 'i2']);

    // Below 2 distinct activities: unseal, reverse the deleted card, keep the one that remains.
    await reconcilePlanSeals(
      [{ date: '2026-12-06', items: [row('i1', 'play')] }],
      store,
      '2026-12-05T12:20:00.000Z',
      '2026-12-05',
    );
    assert.equal(await isSealed('2026-12-06', store), false);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 100);
    assert.equal(balanceOf(ledgerOf(store)), 100);
    const opened = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    assert.ok(opened.dates['2026-12-06'].unsealedAt);
    assert.equal(opened.dates['2026-12-06'].sealedAt, still.dates['2026-12-06'].sealedAt);

    prompts = 0;
    writeSchedules(store, [row('i1', 'play'), row('i4', 'music'), row('i5', 'run'), row('i6', 'cook')]);
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
    assert.equal(prompts, 0);
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);
    const resealed = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    assert.equal(resealed.dates['2026-12-06'].sealedAt, opened.dates['2026-12-06'].sealedAt);
    assert.ok(resealed.dates['2026-12-06'].resealedAt);
    assert.deepEqual(resealed.dates['2026-12-06'].items?.map(item => item.itemId), ['i1', 'i4', 'i5', 'i6']);
    const before = store.data.get(KEYS.ALLOWANCE_LEDGER);
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
    assert.equal(store.data.get(KEYS.ALLOWANCE_LEDGER), before);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('a payout clamps the correction at 0 and a reseal does not pass 3 active cards', async () => {
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw')]);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
    const paid = ledgerOf(store);
    const payout: AllowanceEntry = {
      id: 'payout-1', at: ISO, kind: 'payout', date: '2026-12-05', amount: -300, note: '현금', rateSnapshot: 100,
    };
    store.data.set(KEYS.ALLOWANCE_LEDGER, JSON.stringify([...paid, payout]));
    await reconcilePlanSeals(
      [{ date: '2026-12-06', items: [] }],
      store,
      '2026-12-05T12:00:00.000Z',
      '2026-12-05',
    );
    const after = ledgerOf(store);
    assert.equal(await isSealed('2026-12-06', store), false);
    assert.equal(netPlanCardAmount(after, '2026-12-06'), 300);
    assert.equal(balanceOf(after), 0);
    assert.equal(after.find(entry => entry.id === 'payout-1')?.amount, -300);
    assert.equal(after.some(entry => entry.id.includes(':undo')), false);

    writeSchedules(store, [row('n1', 'play'), row('n2', 'read'), row('n3', 'draw')]);
    assert.equal(await seal('2026-12-06', store, '2026-12-05'), true);
    const resealed = ledgerOf(store);
    assert.equal(netPlanCardAmount(resealed, '2026-12-06'), 300);
    assert.equal(balanceOf(resealed), 0);
    assert.equal(resealed.filter(entry => entry.amount > 0 && entry.kind === 'plan_card').length, 3);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('merge keeps an unseal and a later reseal, and old records still load', () => {
  const items = [{ itemId: 'i1', activityId: 'play' }, { itemId: 'i2', activityId: 'read' }];
  const local = parsePlanSealed({
    version: 1,
    dates: {
      '2026-12-06': { sealedAt: ISO, itemCount: 3, items, unsealedAt: LATER },
      '2026-12-08': { sealedAt: ISO, itemCount: 2 },
    },
  });
  const incoming = parsePlanSealed({
    version: 1,
    dates: {
      '2026-12-06': { sealedAt: ISO, itemCount: 3 },
    },
  });
  const merged = mergePlanSealed(local, incoming);
  assert.equal(isDateSealed(merged, '2026-12-06'), false);
  assert.equal(merged.dates['2026-12-06'].sealedAt, ISO);
  assert.equal(merged.dates['2026-12-06'].unsealedAt, LATER);
  assert.equal(merged.dates['2026-12-06'].itemCount, 3);
  assert.equal(isDateSealed(merged, '2026-12-08'), true);
  assert.equal(JSON.stringify(local), JSON.stringify(parsePlanSealed(JSON.stringify(local))));

  const resealed = parsePlanSealed({
    version: 1,
    dates: {
      '2026-12-06': {
        sealedAt: ISO,
        unsealedAt: LATER,
        resealedAt: '2026-12-05T20:00:00.000Z',
        itemCount: 2,
        items,
      },
    },
  });
  const olderUnseal = parsePlanSealed({
    version: 1,
    dates: { '2026-12-06': { sealedAt: ISO, unsealedAt: LATER, itemCount: 4 } },
  });
  const broughtBack = mergePlanSealed(olderUnseal, resealed);
  assert.equal(isDateSealed(broughtBack, '2026-12-06'), true);
  assert.equal(broughtBack.dates['2026-12-06'].sealedAt, ISO);
  assert.equal(broughtBack.dates['2026-12-06'].itemCount, 2);
  assert.deepEqual(broughtBack.dates['2026-12-06'].items, items);

  const flat = parsePlanSealed({ '2026-12-06': ISO });
  assert.equal(isDateSealed(flat, '2026-12-06'), true);
  assert.equal(flat.dates['2026-12-06'].unsealedAt, undefined);
  const round = parsePlanSealed(JSON.stringify(resealed));
  assert.equal(isPlanSealedFile(round), true);
  assert.equal(isPlanSealedFile({
    version: 1,
    dates: { '2026-12-06': { sealedAt: ISO, unsealedAt: 1 } },
  }), false);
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

const TODAY = '2026-12-05';
const reconcileOn = (
  store: PlanAheadStore,
  items: { id: string; activityId: string }[],
  nowIso: string,
) => reconcilePlanSeals([{ date: '2026-12-06', items }], store, nowIso, TODAY);

test('deleting the counting item keeps its points when a duplicate activity remains', async () => {
  const store = memory();
  writeSchedules(store, [
    row('ex', 'exercise'),
    row('hw1', 'homework'),
    row('book', 'reading'),
    row('hw2', 'homework'),
  ]);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, TODAY), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);
    await reconcileOn(store, [row('hw1', 'homework'), row('book', 'reading'), row('hw2', 'homework')], '2026-12-05T12:00:00.000Z');
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 200);
    await reconcileOn(store, [row('book', 'reading'), row('hw2', 'homework')], '2026-12-05T12:10:00.000Z');
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 200);
    const file = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    assert.equal(file.dates['2026-12-06'].itemCount, 2);
    assert.deepEqual(file.dates['2026-12-06'].items, [
      { itemId: 'book', activityId: 'reading' },
      { itemId: 'hw2', activityId: 'homework' },
    ]);
    assert.equal(ledgerOf(store).some(entry => entry.itemId === 'hw1' && entry.amount < 0), false);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('activities added after the seal earn up to 3 and a copy reconciles to that formula', async () => {
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read')]);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, TODAY), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 200);
    await reconcileOn(store, [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw')], '2026-12-05T12:00:00.000Z');
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);
    await reconcileOn(
      store,
      [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw'), row('i4', 'music')],
      '2026-12-05T12:05:00.000Z',
    );
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);

    await reconcileOn(store, [row('n1', 'play'), row('n2', 'read'), row('n3', 'draw')], '2026-12-05T12:10:00.000Z');
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);
    assert.equal(ledgerOf(store).some(entry => entry.amount < 0), false);
    assert.deepEqual(
      parsePlanSealed(store.data.get(KEYS.PLAN_SEALED)).dates['2026-12-06'].items?.map(item => item.itemId),
      ['n1', 'n2', 'n3'],
    );

    await reconcileOn(store, [row('m1', 'music'), row('m2', 'run'), row('m3', 'cook')], '2026-12-05T12:20:00.000Z');
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), '2026-12-06'), 300);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('the day bonus uses the current items after a partial delete', async () => {
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw')]);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, TODAY), true);
    await reconcileOn(store, [row('i1', 'play'), row('i2', 'read')], '2026-12-05T12:00:00.000Z');
    assert.equal(await accrueCompletion('2026-12-06', ['i1', 'i2'], {
      store,
      nowIso: '2026-12-06T10:00:00.000Z',
    }), 600);
    assert.equal(ledgerOf(store).some(entry => entry.kind === 'day_bonus'), true);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('today reconcile keeps the night-before snapshot and does not absorb new rows', async () => {
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw'), row('i4', 'music')]);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, TODAY), true);
    await reconcilePlanSeals(
      [{
        date: '2026-12-06',
        items: [
          row('i1', 'play'),
          row('i2', 'read'),
          row('i3', 'draw'),
          row('i4', 'music'),
          row('i5', 'cook'),
          row('i6', 'run'),
        ],
      }],
      store,
      '2026-12-06T08:00:00.000Z',
      '2026-12-06',
    );
    const file = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    assert.deepEqual(file.dates['2026-12-06'].items?.map(item => item.itemId), ['i1', 'i2', 'i3', 'i4']);
    assert.equal(file.dates['2026-12-06'].items?.some(item => item.itemId === 'i5' || item.itemId === 'i6'), false);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('a sealed date that has become today is not unsealed', async () => {
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read')]);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, TODAY), true);
    const beforeSeal = store.data.get(KEYS.PLAN_SEALED);
    const beforeLedger = store.data.get(KEYS.ALLOWANCE_LEDGER);
    await reconcilePlanSeals(
      [{ date: '2026-12-06', items: [] }],
      store,
      '2026-12-06T01:00:00.000Z',
      '2026-12-06',
    );
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(store.data.get(KEYS.ALLOWANCE_LEDGER), beforeLedger);
    const pruned = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    assert.equal(pruned.dates['2026-12-06'].unsealedAt, undefined);
    assert.equal(pruned.dates['2026-12-06'].itemCount, 0);
    assert.deepEqual(pruned.dates['2026-12-06'].items, []);
    assert.notEqual(store.data.get(KEYS.PLAN_SEALED), beforeSeal);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('a duplicate row does not use up a sheet slot', () => {
  const items = [{ activityId: 'play' }, { activityId: 'play' }, { activityId: 'read' }];
  assert.equal(distinctActivityIds(items).length, 2);
  assert.equal(sheetPlaceAction(items, 'draw'), 'place');
  assert.equal(sheetPlaceAction(items, 'play'), 'remove');
  assert.equal(sheetPlaceAction([...items, { activityId: 'draw' }], 'music'), 'blocked');
});

test('deleting one item on a sealed day that is now today still pays the day bonus once', async () => {
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read'), row('i3', 'draw')]);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal('2026-12-06', store, TODAY), true);
    const beforeLedger = store.data.get(KEYS.ALLOWANCE_LEDGER);
    await reconcilePlanSeals(
      [{ date: '2026-12-06', items: [row('i1', 'play'), row('i2', 'read')] }],
      store,
      '2026-12-06T08:00:00.000Z',
      '2026-12-06',
    );
    assert.equal(await isSealed('2026-12-06', store), true);
    assert.equal(store.data.get(KEYS.ALLOWANCE_LEDGER), beforeLedger);
    const file = parsePlanSealed(store.data.get(KEYS.PLAN_SEALED));
    assert.equal(file.dates['2026-12-06'].itemCount, 2);
    assert.deepEqual(file.dates['2026-12-06'].items?.map(item => item.itemId), ['i1', 'i2']);
    assert.equal(await accrueCompletion('2026-12-06', ['i1', 'i2'], {
      store,
      nowIso: '2026-12-06T10:00:00.000Z',
    }), 600);
    assert.equal(await accrueCompletion('2026-12-06', ['i1', 'i2'], {
      store,
      nowIso: '2026-12-06T11:00:00.000Z',
    }), 0);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('two copies of one activity cannot seal', async () => {
  const store = memory();
  writeSchedules(store, [row('a', 'play'), row('b', 'play')]);
  assert.equal(await seal('2026-12-06', store, TODAY), false);
  assert.equal(await isSealed('2026-12-06', store), false);
  assert.deepEqual(distinctActivityIds([{ activityId: 'play' }, { activityId: 'play' }, { activityId: 'read' }]), ['play', 'read']);
});

test('the sheet target expires when the calendar day changes', () => {
  assert.equal(tomorrowKeyFrom('2026-12-05'), '2026-12-06');
  assert.equal(tomorrowKeyFrom('2026-02-31'), null);
  assert.equal(isPlanTargetStale('2026-12-06', '2026-12-05'), false);
  assert.equal(isPlanTargetStale('2026-12-06', '2026-12-06'), true);
});

test('off-card picks are chips and a removed activity can be placed again', () => {
  const picked = [
    { activityId: 'exercise' },
    { activityId: 'homework' },
    { activityId: 'reading' },
  ];
  assert.deepEqual(distinctActivityIds(picked), ['exercise', 'homework', 'reading']);
  assert.equal(sheetPlaceAction(picked, 'exercise'), 'remove');
  assert.equal(sheetPlaceAction(picked.slice(1), 'exercise'), 'place');
  const sheet = readFileSync('src/components/TomorrowSheet.tsx', 'utf8');
  const today = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
  assert.ok(sheet.includes('onLongPress'));
  assert.ok(sheet.includes("flexWrap: 'wrap'"));
  assert.ok(sheet.includes("maxWidth: '100%'"));
  assert.equal(sheet.includes('horizontal'), false);
  assert.ok(sheet.includes('numberOfLines={1}'));
  assert.equal(sheet.includes('allActivities.length < 3'), false);
  assert.ok(today.includes('runPrepRolloverEffect'));
  assert.ok(today.includes('saveTimeEdit'));
  assert.ok(today.includes('AddActivitySheet'));
  assert.ok(today.includes('timeOnly'));
  assert.equal(today.includes('onChangeTime'), false);
  assert.ok(today.includes('testID="tomorrow-time-back"') || readFileSync('src/components/AddActivitySheet.tsx', 'utf8').includes('testID="tomorrow-time-back"'));
  const timeSheet = readFileSync('src/components/AddActivitySheet.tsx', 'utf8');
  assert.ok(timeSheet.includes("'시간 저장'"));
  assert.ok(timeSheet.includes('timeOnly ? false : weekdays'));
});

test('sealing in the morning works and still prompts only after the first seal', async () => {
  const morning = new Date(2026, 11, 5, 8, 15, 0);
  const today = toLocalDateString(morning);
  const tomorrow = tomorrowKeyFrom(today);
  assert.ok(tomorrow);
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read')], tomorrow!);
  let prompts = 0;
  setPlanAheadAfterSealForTests(async () => { prompts += 1; });
  const restoreClock = installClock({ at: morning });
  try {
    assert.equal(morning.getHours(), 8);
    assert.equal(await seal(tomorrow!, store), true);
    assert.equal(await isSealed(tomorrow!, store), true);
    assert.equal(prompts, 1);
    assert.equal(await seal(tomorrow!, store), true);
    assert.equal(prompts, 1);
    assert.equal(await seal(today, store), false);
  } finally {
    restoreClock();
    setPlanAheadAfterSealForTests(null);
  }
});

test('morning seal, later edits, five activities, and a ghost card stay within 3R', async () => {
  const morning = new Date(2026, 11, 5, 8, 0, 0);
  const today = toLocalDateString(morning);
  const date = tomorrowKeyFrom(today)!;
  const store = memory();
  const five = [
    row('i1', 'play'),
    row('i2', 'read'),
    row('i3', 'draw'),
    row('i4', 'music'),
    row('i5', 'run'),
  ];
  writeSchedules(store, five.slice(0, 2), date);
  setPlanAheadAfterSealForTests(async () => {});
  try {
    assert.equal(await seal(date, store, today), true);
    assert.equal(netPlanCardAmount(ledgerOf(store), date), 200);
    await reconcilePlanSeals(
      [{ date, items: five }],
      store,
      '2026-12-05T18:00:00.000Z',
      today,
    );
    assert.equal(activePlanCardCount(ledgerOf(store), date), 3);
    assert.equal(netPlanCardAmount(ledgerOf(store), date), 300);
    const payout: AllowanceEntry = {
      id: 'payout-1', at: ISO, kind: 'payout', date: today, amount: -300, note: '현금', rateSnapshot: 100,
    };
    store.data.set(KEYS.ALLOWANCE_LEDGER, JSON.stringify([...ledgerOf(store), payout]));
    await reconcilePlanSeals(
      [{ date, items: five.slice(1) }],
      store,
      '2026-12-05T19:00:00.000Z',
      today,
    );
    const after = ledgerOf(store);
    assert.equal(balanceOf(after), 0);
    assert.equal(netPlanCardAmount(after, date), 300);
    assert.equal(activePlanCardCount(after, date), 3);
    assert.equal(after.some(entry => entry.kind === 'plan_card' && entry.amount < 0), false);
    assert.equal(await isSealed(date, store), true);

    store.data.set(KEYS.ALLOWANCE_LEDGER, JSON.stringify([
      ...after,
      { id: 'adjust-1', at: ISO, kind: 'adjust', date: today, amount: 100, note: '채움', rateSnapshot: 100 },
    ]));
    await reconcilePlanSeals(
      [{ date, items: five.slice(1) }],
      store,
      '2026-12-05T20:00:00.000Z',
      today,
    );
    const covered = ledgerOf(store);
    assert.ok(covered.some(entry => entry.itemId === 'i1' && entry.amount < 0));
    assert.ok(netPlanCardAmount(covered, date) <= 300);
    assert.ok(activePlanCardCount(covered, date) <= 3);
    assert.equal(balanceOf(covered) >= 0, true);

    await reconcilePlanSeals(
      [{ date, items: five.slice(2) }],
      store,
      '2026-12-06T08:00:00.000Z',
      date,
    );
    assert.equal(netPlanCardAmount(ledgerOf(store), date), netPlanCardAmount(covered, date));
    assert.equal(ledgerOf(store).some(entry => entry.itemId === 'i2' && entry.amount < 0), false);
    assert.equal(await isSealed(date, store), true);
  } finally {
    setPlanAheadAfterSealForTests(null);
  }
});

test('a 23:59:59 seal survives midnight and the sheet-close effect runs', async () => {
  const clock = { at: new Date(2026, 11, 5, 23, 59, 59) };
  const today = toLocalDateString(clock.at);
  const tomorrow = tomorrowKeyFrom(today)!;
  const store = memory();
  writeSchedules(store, [row('i1', 'play'), row('i2', 'read')], tomorrow);
  setPlanAheadAfterSealForTests(async () => {});
  const restoreClock = installClock(clock);
  try {
    const before = guardPlanClock({ targetKey: tomorrow, screenTodayKey: today });
    assert.equal(before.ok, true);
    const pending = seal(tomorrow, store);
    clock.at = new Date(2026, 11, 6, 0, 0, 1);
    assert.equal(await pending, true);
    assert.equal(await isSealed(tomorrow, store), true);

    const liveToday = toLocalDateString(new Date());
    assert.notEqual(liveToday, today);
    let sheet: { kind: 'tomorrow' } | null = { kind: 'tomorrow' };
    let target: string | null = tomorrow;
    const effect = runPrepRolloverEffect(
      { sheet, targetKey: target, todayKey: liveToday },
      () => { sheet = null; },
      () => { target = null; },
    );
    assert.equal(effect.closed, true);
    assert.equal(sheet, null);
    assert.equal(target, null);
    const after = guardPlanClock({ targetKey: tomorrow, screenTodayKey: today });
    assert.equal(after.ok, false);
    if (!after.ok) assert.equal(after.toast, DATE_ROLLED_TOAST);

    const stillOpen = runPrepRolloverEffect(
      { sheet: { kind: 'tomorrow' }, targetKey: tomorrow, todayKey: today },
      () => { throw new Error('closed before midnight'); },
      () => { throw new Error('cleared before midnight'); },
    );
    assert.equal(stillOpen.closed, false);
  } finally {
    restoreClock();
    setPlanAheadAfterSealForTests(null);
  }
});

/** `new Date()` reads `clock.at`. Other constructions stay real local dates. */
function installClock(clock: { at: Date }): () => void {
  const RealDate = Date;
  function Mock(this: Date, ...args: unknown[]): Date {
    const date = args.length === 0
      ? new RealDate(clock.at.getTime())
      : Reflect.construct(RealDate, args, RealDate) as Date;
    Object.setPrototypeOf(date, new.target?.prototype ?? Mock.prototype);
    return date;
  }
  Mock.prototype = Object.create(RealDate.prototype);
  Object.defineProperty(Mock.prototype, 'constructor', { value: Mock });
  Mock.now = () => clock.at.getTime();
  Mock.parse = RealDate.parse;
  Mock.UTC = RealDate.UTC;
  globalThis.Date = Mock as unknown as DateConstructor;
  return () => { globalThis.Date = RealDate; };
}
