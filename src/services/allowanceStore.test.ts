import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYS } from './storageKeys';
import type { PlanAheadStore } from '../utils/planAhead';
import {
  accrueCompletion, accruePlanCards, allowanceParentGateOpen, getBalance, getRate,
  recordAdjust, recordPayout, setAllowanceParentGate, setRate,
} from './allowanceStore';

function memory(initial: Record<string, string> = {}): PlanAheadStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => { data.set(key, value); },
  };
}

test('parent gate, rate snapshot, payout, and adjust', async () => {
  const store = memory();
  assert.equal(await getRate(store), 100);
  assert.equal(await getBalance(store), 0);
  setAllowanceParentGate(false);
  assert.equal(allowanceParentGateOpen(), false);
  assert.equal(await setRate(200, store), false);
  assert.equal(await recordPayout(100, '현금', store), false);
  assert.equal(await recordAdjust(50, '보정', store), false);

  const items = [
    { itemId: 'i1', activityId: 'play' },
    { itemId: 'i2', activityId: 'read' },
  ];
  assert.equal(await accruePlanCards('2026-12-06', items, { store, today: '2026-12-05', nowIso: '2026-12-05T11:00:00.000Z' }), 200);
  await store.setItem(KEYS.PLAN_SEALED, JSON.stringify({
    version: 1,
    dates: { '2026-12-06': { sealedAt: '2026-12-05T11:00:00.000Z', itemCount: 2, items } },
  }));
  setAllowanceParentGate(true);
  assert.equal(await setRate(75, store), false);
  assert.equal(await setRate(50, store), true);
  assert.equal(await getRate(store), 50);
  setAllowanceParentGate(false);
  assert.equal(await accrueCompletion('2026-12-06', ['i1', 'i2'], { store, nowIso: '2026-12-06T10:00:00.000Z' }), 300);
  const ledger = JSON.parse(store.data.get(KEYS.ALLOWANCE_LEDGER)!) as { kind: string; amount: number; rateSnapshot: number }[];
  assert.deepEqual(ledger.filter(entry => entry.kind === 'plan_card').map(entry => entry.rateSnapshot), [100, 100]);
  assert.ok(ledger.some(entry => entry.kind === 'achieve_item' && entry.rateSnapshot === 50 && entry.amount === 100));
  assert.ok(ledger.some(entry => entry.kind === 'day_bonus' && entry.amount === 100));
  assert.equal(await accrueCompletion('2026-12-06', ['i1', 'i2'], { store, nowIso: '2026-12-06T12:00:00.000Z' }), 0);
  setAllowanceParentGate(true);
  assert.equal(await getBalance(store), 500);
  assert.equal(await recordPayout(400, '현금', store), true);
  assert.equal(await getBalance(store), 100);
  assert.equal(await recordPayout(200, '더 줌', store), false);
  assert.equal(await recordAdjust(-100, '맞음', store), true);
  assert.equal(await getBalance(store), 0);
  assert.equal(await recordAdjust(-50, '마이너스', store), false);
  assert.equal(await recordAdjust(50, '   ', store), false);
  setAllowanceParentGate(false);
});

test('an unsealed date does not pay completion', async () => {
  const store = memory();
  const items = [
    { itemId: 'i1', activityId: 'play' },
    { itemId: 'i2', activityId: 'read' },
  ];
  await store.setItem(KEYS.PLAN_SEALED, JSON.stringify({
    version: 1,
    dates: {
      '2026-12-06': {
        sealedAt: '2026-12-05T11:00:00.000Z',
        unsealedAt: '2026-12-05T18:00:00.000Z',
        itemCount: 1,
        items,
      },
    },
  }));
  assert.equal(await accrueCompletion('2026-12-06', ['i1', 'i2'], { store, nowIso: '2026-12-06T10:00:00.000Z' }), 0);
  assert.equal(store.data.has(KEYS.ALLOWANCE_LEDGER), false);
});
