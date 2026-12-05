import test from 'node:test';
import assert from 'node:assert/strict';
import { CURRENT_SCHEMA_VERSION, Migration, parseSchemaVersion, runMigrations } from './schema';
import { KEYS } from './storageKeys';

const memoryStore = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => { data.set(k, v); },
  };
};

test('parseSchemaVersion: missing or junk means v1 (pre-versioning data)', () => {
  assert.equal(parseSchemaVersion(null), 1);
  assert.equal(parseSchemaVersion('abc'), 1);
  assert.equal(parseSchemaVersion('0'), 1);
  assert.equal(parseSchemaVersion('1.5'), 1);
  assert.equal(parseSchemaVersion('2'), 2);
});

test('existing v1 data goes to the current version without touching other keys', async () => {
  const store = memoryStore({ [KEYS.SCHEDULES]: '[{"date":"2026-10-19","items":[]}]' });
  const r = await runMigrations(store);
  assert.deepEqual(r, { from: 1, to: CURRENT_SCHEMA_VERSION, ran: [2, 3, 4, 5, 6, 7] });
  assert.equal(store.data.get(KEYS.SCHEMA_VERSION), '7');
  assert.equal(store.data.get(KEYS.SCHEDULES), '[{"date":"2026-10-19","items":[]}]');
});

test('runner is idempotent: a second run does nothing', async () => {
  const store = memoryStore();
  await runMigrations(store);
  assert.deepEqual(await runMigrations(store), { from: 7, to: 7, ran: [] });
});

test('data from a newer build is left alone', async () => {
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '8' });
  assert.deepEqual(await runMigrations(store), { from: 8, to: 8, ran: [] });
  assert.equal(store.data.get(KEYS.SCHEMA_VERSION), '8');
});

test('steps run in version order and the version is saved after each step', async () => {
  const calls: string[] = [];
  const store = memoryStore();
  const steps: Migration[] = [
    { to: 3, run: async s => { calls.push(`3@${await s.getItem(KEYS.SCHEMA_VERSION)}`); } },
    { to: 2, run: async s => { calls.push(`2@${await s.getItem(KEYS.SCHEMA_VERSION)}`); } },
  ];
  assert.deepEqual(await runMigrations(store, steps, 3), { from: 1, to: 3, ran: [2, 3] });
  assert.deepEqual(calls, ['2@null', '3@2']);
});

test('a failing step stops the run and keeps the last good version', async () => {
  const store = memoryStore();
  const steps: Migration[] = [
    { to: 2, run: async () => {} },
    { to: 3, run: async () => { throw new Error('boom'); } },
  ];
  await assert.rejects(runMigrations(store, steps, 3));
  assert.equal(store.data.get(KEYS.SCHEMA_VERSION), '2');
  assert.deepEqual(await runMigrations(store, [{ to: 3, run: async () => {} }], 3), { from: 2, to: 3, ran: [3] });
});

test('v3 keeps a valid weekly result list and drops broken rows', async () => {
  const good = {
    id: 'p:2026-10-12', promiseId: 'p', weekStart: '2026-10-12', weekEnd: '2026-10-18', reward: 'r',
    goalPercent: 80, doneDays: 1, countedDays: 1, rate: 100, achieved: true, judgedAt: 'j', seenAt: null,
  };
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '2', [KEYS.WEEKLY_RESULTS]: JSON.stringify([good, { id: 1 }]) });
  assert.deepEqual(await runMigrations(store), { from: 2, to: 7, ran: [3, 4, 5, 6, 7] });
  assert.deepEqual(JSON.parse(store.data.get(KEYS.WEEKLY_RESULTS)!), [good]);
});

test('v3 on a store with no promise data writes nothing new', async () => {
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '2' });
  await runMigrations(store);
  assert.equal(store.data.has(KEYS.WEEKLY_RESULTS), false);
  assert.equal(store.data.has(KEYS.WEEKLY_PROMISES), false);
  assert.equal(store.data.get(KEYS.SCHEMA_VERSION), '7');
});

test('v4 rewrites an unreadable expansion flag as locked and keeps a valid one', async () => {
  const bad = memoryStore({ [KEYS.SCHEMA_VERSION]: '3', [KEYS.REWARD_EXPANSION]: '{oops' });
  assert.deepEqual(await runMigrations(bad), { from: 3, to: 7, ran: [4, 5, 6, 7] });
  assert.equal(JSON.parse(bad.data.get(KEYS.REWARD_EXPANSION)!).unlocked, false);
  const flag = { unlocked: true, source: 'store', productId: 'p', unlockedAt: 'x' };
  const good = memoryStore({ [KEYS.SCHEMA_VERSION]: '3', [KEYS.REWARD_EXPANSION]: JSON.stringify(flag) });
  await runMigrations(good);
  assert.deepEqual(JSON.parse(good.data.get(KEYS.REWARD_EXPANSION)!), flag);
});

test('v4 on a store without the flag writes nothing new', async () => {
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '3' });
  await runMigrations(store);
  assert.equal(store.data.has(KEYS.REWARD_EXPANSION), false);
});

const legacyPromise = {
  id: 'promise-1', kind: 'weekly', terms: [{ reward: '게임 재화', goalPercent: 80, effectiveFrom: '2026-10-12' }],
  endsFrom: null, createdAt: 'c', updatedAt: 'u',
};

test('v5 moves the single v3/v4 promise into the list with the same id', async () => {
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '4', [KEYS.WEEKLY_PROMISE]: JSON.stringify(legacyPromise) });
  assert.deepEqual(await runMigrations(store), { from: 4, to: 7, ran: [5, 6, 7] });
  assert.deepEqual(JSON.parse(store.data.get(KEYS.WEEKLY_PROMISES)!), [legacyPromise]);
  assert.equal(store.data.get(KEYS.WEEKLY_PROMISE), 'null');
});

test('v5 keeps an existing list, skips duplicate ids, and drops a broken legacy value', async () => {
  const other = { ...legacyPromise, id: 'promise-2' };
  const store = memoryStore({
    [KEYS.SCHEMA_VERSION]: '4',
    [KEYS.WEEKLY_PROMISES]: JSON.stringify([legacyPromise, other]),
    [KEYS.WEEKLY_PROMISE]: JSON.stringify(legacyPromise),
  });
  await runMigrations(store);
  assert.deepEqual(JSON.parse(store.data.get(KEYS.WEEKLY_PROMISES)!).map((p: { id: string }) => p.id), ['promise-1', 'promise-2']);
  const broken = memoryStore({ [KEYS.SCHEMA_VERSION]: '4', [KEYS.WEEKLY_PROMISE]: '{oops' });
  await runMigrations(broken);
  assert.equal(broken.data.get(KEYS.WEEKLY_PROMISES), '[]');
});

test('v6 rewrites seals into versioned records and drops junk', async () => {
  const store = memoryStore({
    [KEYS.SCHEMA_VERSION]: '5',
    [KEYS.PLAN_SEALED]: JSON.stringify({
      '2026-12-06': '2026-12-05T11:30:00.000Z',
      '2026-02-31': '2026-12-05T11:30:00.000Z',
      nope: { sealedAt: '2026-12-05T11:30:00.000Z' },
      '2026-12-07': { sealedAt: '2026-12-05T12:00:00.000Z', itemCount: 3, extra: true },
    }),
  });
  assert.deepEqual(await runMigrations(store), { from: 5, to: 7, ran: [6, 7] });
  assert.deepEqual(JSON.parse(store.data.get(KEYS.PLAN_SEALED)!), {
    version: 1,
    dates: {
      '2026-12-06': { sealedAt: '2026-12-05T11:30:00.000Z' },
      '2026-12-07': { sealedAt: '2026-12-05T12:00:00.000Z', itemCount: 3 },
    },
  });
});

test('v6 on a store without seals writes nothing new', async () => {
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '5' });
  await runMigrations(store);
  assert.equal(store.data.has(KEYS.PLAN_SEALED), false);
  assert.equal(store.data.get(KEYS.SCHEMA_VERSION), '7');
});

test('v6 turns unreadable seals into an empty versioned file', async () => {
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '5', [KEYS.PLAN_SEALED]: '{oops' });
  await runMigrations(store);
  assert.deepEqual(JSON.parse(store.data.get(KEYS.PLAN_SEALED)!), { version: 1, dates: {} });
});

test('v7 rewrites the allowance ledger and drops a bad line', async () => {
  const good = {
    id: 'plan_card:2026-12-06:item-1', at: '2026-12-05T11:00:00.000Z', kind: 'plan_card',
    date: '2026-12-06', amount: 100, itemId: 'item-1', activityId: 'act-1', rateSnapshot: 100,
  };
  const store = memoryStore({
    [KEYS.SCHEMA_VERSION]: '6',
    [KEYS.ALLOWANCE_LEDGER]: JSON.stringify([good, { id: 1 }, good]),
    [KEYS.ALLOWANCE_CONFIG]: JSON.stringify({ rate: 75, updatedAt: '2026-12-01T00:00:00.000Z' }),
  });
  assert.deepEqual(await runMigrations(store), { from: 6, to: 7, ran: [7] });
  assert.deepEqual(JSON.parse(store.data.get(KEYS.ALLOWANCE_LEDGER)!), [good]);
  assert.deepEqual(JSON.parse(store.data.get(KEYS.ALLOWANCE_CONFIG)!), { rate: 100, updatedAt: '2026-12-01T00:00:00.000Z' });
});

test('v7 on a store without allowance data writes nothing new', async () => {
  const store = memoryStore({ [KEYS.SCHEMA_VERSION]: '6' });
  await runMigrations(store);
  assert.equal(store.data.has(KEYS.ALLOWANCE_LEDGER), false);
  assert.equal(store.data.has(KEYS.ALLOWANCE_CONFIG), false);
  assert.equal(store.data.get(KEYS.SCHEMA_VERSION), '7');
});
