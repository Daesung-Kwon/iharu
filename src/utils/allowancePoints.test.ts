import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACHIEVE_ITEM_UNITS, activePlanCardCount, ALLOWANCE_TITLE, correctionsForRemovedCards,
  countingCards, DAY_BONUS_UNITS, entriesForCompletion, entriesForSeal, formatAllowanceWon,
  MAX_COUNTING_CARDS, MAX_R_PER_DAY, MAX_R_PER_WEEK, netPlanCardAmount, PLAN_CARD_UNITS,
} from './allowancePoints';
import { balanceOf, chooseConfig, legacyLedgerId, mergeLedger, parseAllowanceLedger, planAdjust, planPayout, AllowanceEntry } from './allowanceLedger';

const today = '2026-12-05';
const tomorrow = '2026-12-06';
const now = '2026-12-05T11:00:00.000Z';
const rate = 100 as const;

const card = (n: number, activity = `act-${n}`) => ({ itemId: `item-${n}`, activityId: activity });

function earned(entries: AllowanceEntry[]) {
  return balanceOf(entries);
}

test('counting cards keep snapshot order, one activity, and a cap of 3', () => {
  const items = [card(1, 'play'), card(2, 'play'), card(3, 'read'), card(4, 'run'), card(5, 'draw')];
  assert.equal(MAX_COUNTING_CARDS, 3);
  assert.deepEqual(countingCards(items).map(item => item.itemId), ['item-1', 'item-3', 'item-4']);
});

test('sealing a future date pays 1R per counting card and nothing for today or the past', () => {
  const items = [card(1), card(2), card(3), card(4)];
  const paid = entriesForSeal(items, tomorrow, today, { entries: [], rate, nowIso: now });
  assert.equal(paid.length, 3);
  assert.deepEqual(paid.map(entry => entry.amount), [PLAN_CARD_UNITS * rate, PLAN_CARD_UNITS * rate, PLAN_CARD_UNITS * rate]);
  assert.equal(paid[0].kind, 'plan_card');
  assert.equal(paid[0].rateSnapshot, 100);
  assert.equal(paid[0].itemId, 'item-1');
  assert.equal(entriesForSeal(items, today, today, { entries: [], rate, nowIso: now }).length, 0);
  assert.equal(entriesForSeal(items, '2026-12-04', today, { entries: [], rate, nowIso: now }).length, 0);
  const again = entriesForSeal(items, tomorrow, today, { entries: paid, rate: 200, nowIso: now });
  assert.deepEqual(again, []);
});

test('first completion pays 2R once, then the day bonus once, and a re-check pays nothing', () => {
  const items = [card(1), card(2)];
  const plan = entriesForSeal(items, tomorrow, today, { entries: [], rate, nowIso: now });
  const first = entriesForCompletion(items, tomorrow, ['item-1'], { entries: plan, rate, nowIso: now });
  assert.deepEqual(first.map(entry => [entry.kind, entry.amount]), [['achieve_item', ACHIEVE_ITEM_UNITS * rate]]);
  const both = entriesForCompletion(items, tomorrow, ['item-1', 'item-2'], {
    entries: [...plan, ...first], rate, nowIso: now,
  });
  assert.deepEqual(both.map(entry => entry.kind), ['achieve_item', 'day_bonus']);
  assert.equal(both[1].amount, DAY_BONUS_UNITS * rate);
  const redo = entriesForCompletion(items, tomorrow, ['item-1', 'item-2'], {
    entries: [...plan, ...first, ...both], rate, nowIso: now,
  });
  assert.deepEqual(redo, []);
});

test('items added after the snapshot and a deleted card earn nothing and block the bonus', () => {
  const snapshot = [card(1), card(2)];
  const withExtra = entriesForCompletion(snapshot, tomorrow, ['item-1', 'item-2', 'item-9'], {
    entries: [], rate, nowIso: now,
  });
  assert.ok(withExtra.every(entry => entry.itemId !== 'item-9'));
  assert.ok(withExtra.some(entry => entry.kind === 'day_bonus'));
  const deleted = entriesForCompletion(snapshot, tomorrow, ['item-1'], { entries: [], rate, nowIso: now });
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].itemId, 'item-1');
  assert.ok(deleted.every(entry => entry.kind !== 'day_bonus'));
});

test('a full day is 11R and a full week stops at 77R', () => {
  assert.equal(MAX_R_PER_DAY, 3 * 1 + 3 * 2 + 2);
  assert.equal(MAX_R_PER_WEEK, 7 * MAX_R_PER_DAY);
  const items = [card(1), card(2), card(3)];
  const plan = entriesForSeal(items, tomorrow, today, { entries: [], rate, nowIso: now });
  const done = entriesForCompletion(items, tomorrow, ['item-1', 'item-2', 'item-3'], {
    entries: plan, rate, nowIso: now,
  });
  assert.equal(earned([...plan, ...done]) / rate, MAX_R_PER_DAY);
  // Mon 2026-12-07 through Sat 2026-12-12 are full. Sunday already has 10R, so 1R of room is left.
  const filled: AllowanceEntry[] = [];
  for (let day = 7; day <= 12; day++) {
    const date = `2026-12-${String(day).padStart(2, '0')}`;
    filled.push({
      id: `plan_card:${date}:bulk`, at: now, kind: 'plan_card', date, amount: MAX_R_PER_DAY * rate, rateSnapshot: rate,
    });
  }
  const lastDay = '2026-12-13';
  filled.push({
    id: `plan_card:${lastDay}:bulk`, at: now, kind: 'plan_card', date: lastDay, amount: 10 * rate, rateSnapshot: rate,
  });
  const last = entriesForSeal(items, lastDay, today, { entries: filled, rate, nowIso: now });
  assert.equal(last.length, 1);
  assert.equal(last[0].amount, rate);
  const overflow = entriesForCompletion(items, lastDay, ['item-1', 'item-2', 'item-3'], {
    entries: [...filled, ...last], rate, nowIso: now,
  });
  assert.deepEqual(overflow, []);
});

test('payout subtracts a step of 50 up to the balance; adjust needs a reason and cannot go negative', () => {
  const entries: AllowanceEntry[] = [{
    id: 'plan_card:2026-12-06:item-1', at: now, kind: 'plan_card', date: tomorrow,
    amount: 150, rateSnapshot: 50, itemId: 'item-1', activityId: 'act-1',
  }];
  const paid = planPayout(entries, 100, '  현금  ', { today, nowIso: now, id: 'payout-1', rate: 50 });
  assert.equal(paid.ok, true);
  if (!paid.ok) return;
  assert.equal(paid.entry.amount, -100);
  assert.equal(paid.entry.note, '현금');
  assert.equal(paid.entry.kind, 'payout');
  assert.equal(planPayout(entries, 200, '현금', { today, nowIso: now, id: 'payout-2', rate: 50 }).ok, false);
  assert.equal(planPayout(entries, 50, '   ', { today, nowIso: now, id: 'payout-3', rate: 50 }).ok, false);
  assert.equal(planPayout(entries, 30, '현금', { today, nowIso: now, id: 'payout-4', rate: 50 }).ok, false);
  const adjust = planAdjust([...entries, paid.entry], -50, '잘못 적음', { today, nowIso: now, id: 'adjust-1', rate: 50 });
  assert.equal(adjust.ok && adjust.entry.amount, -50);
  assert.equal(planAdjust(entries, -200, '너무 큼', { today, nowIso: now, id: 'adjust-2', rate: 50 }).ok, false);
  assert.equal(planAdjust(entries, 50, '  ', { today, nowIso: now, id: 'adjust-3', rate: 50 }).ok, false);
});

test('R5 restore unions the ledger by id and keeps a payout from either side', () => {
  const acc = (id: string, amount = 100): AllowanceEntry => ({
    id, at: now, kind: 'plan_card', date: today, amount, itemId: id, activityId: 'a', rateSnapshot: 100,
  });
  const payout: AllowanceEntry = {
    id: 'payout-1', at: now, kind: 'payout', date: today, amount: -300, note: '현금', rateSnapshot: 100,
  };
  const local = [acc('a1'), acc('a2'), acc('a3'), payout];
  const backup = [acc('a1'), acc('a2'), acc('a3'), acc('b4'), acc('b5')];
  const merged = mergeLedger(local, backup);
  assert.equal(merged.filter(entry => entry.kind === 'payout').length, 1);
  assert.equal(merged.filter(entry => entry.id === 'payout-1').length, 1);
  assert.equal(balanceOf(local), 0);
  assert.equal(balanceOf(merged), 200);
  const otherWay = mergeLedger(backup, local);
  assert.equal(otherWay.filter(entry => entry.id === 'payout-1').length, 1);
  assert.equal(balanceOf(otherWay), 200);
  assert.equal(new Set(merged.map(entry => entry.id)).size, merged.length);
  const sameId = mergeLedger(
    [{ ...payout, amount: -300 }],
    [{ ...payout, amount: -100 }],
  );
  assert.equal(sameId.length, 1);
  assert.equal(sameId[0].amount, -300);
  const bare = {
    at: now, kind: 'payout', date: today, amount: -100, note: '현금', rateSnapshot: 100,
  };
  const parsed = parseAllowanceLedger([bare, { ...bare }]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, legacyLedgerId({
    kind: 'payout', date: today, amount: -100, at: now, note: '현금', rateSnapshot: 100,
  }));
  assert.equal(mergeLedger(parsed, parseAllowanceLedger([bare])).length, 1);
  assert.deepEqual(
    chooseConfig({ rate: 200, updatedAt: '2026-12-02T00:00:00.000Z' }, { rate: 50, updatedAt: '2026-12-01T00:00:00.000Z' }),
    { rate: 200, updatedAt: '2026-12-02T00:00:00.000Z' },
  );
  assert.deepEqual(
    chooseConfig({ rate: 100, updatedAt: '' }, { rate: 50, updatedAt: '2026-12-01T00:00:00.000Z' }),
    { rate: 50, updatedAt: '2026-12-01T00:00:00.000Z' },
  );
});

test('display is 용돈 and 원, never the currency sign', () => {
  assert.equal(ALLOWANCE_TITLE, '용돈');
  assert.equal(formatAllowanceWon(1100), '1,100원');
  assert.equal(formatAllowanceWon(-50), '-50원');
  assert.equal(formatAllowanceWon(7700), '7,700원');
  const src = [
    'src/utils/allowancePoints.ts',
    'src/utils/allowanceLedger.ts',
    'src/services/allowanceStore.ts',
  ].map(path => readFileSync(path, 'utf8')).join('\n');
  assert.equal(src.includes('₩'), false);
  assert.equal(src.includes('\\u20A9'), false);
});

test('a reversed plan card can be earned again and the date still stops at 3', () => {
  const first = [card(1), card(2), card(3)];
  const paid = entriesForSeal(first, tomorrow, today, { entries: [], rate, nowIso: now });
  const reversed = correctionsForRemovedCards(paid, tomorrow, first, now);
  assert.equal(reversed.length, 3);
  assert.deepEqual(reversed.map(entry => entry.amount), [-100, -100, -100]);
  assert.equal(paid[0].amount, 100);
  const againItems = [card(4), card(5), card(6), card(7)];
  const again = entriesForSeal(againItems, tomorrow, today, {
    entries: [...paid, ...reversed], rate, nowIso: now,
  });
  assert.equal(again.length, 3);
  assert.equal(activePlanCardCount([...paid, ...reversed, ...again], tomorrow), 3);
  assert.equal(netPlanCardAmount([...paid, ...reversed, ...again], tomorrow), 3 * rate);
  const fourth = entriesForSeal(againItems, tomorrow, today, {
    entries: [...paid, ...reversed, ...again], rate, nowIso: now,
  });
  assert.deepEqual(fourth, []);
});

test('corrections come only out of the unpaid balance and clamp at 0', () => {
  const cards = [card(1), card(2), card(3)];
  const paid = entriesForSeal(cards, tomorrow, today, { entries: [], rate, nowIso: now });
  const payout: AllowanceEntry = {
    id: 'payout-1', at: now, kind: 'payout', date: today, amount: -300, note: '현금', rateSnapshot: rate,
  };
  assert.deepEqual(correctionsForRemovedCards([...paid, payout], tomorrow, cards, now), []);
  assert.equal(payout.amount, -300);
  assert.equal(balanceOf([...paid, payout]), 0);

  const partial: AllowanceEntry = { ...payout, id: 'payout-2', amount: -150 };
  const corrected = correctionsForRemovedCards([...paid, partial], tomorrow, cards, now);
  assert.equal(corrected.length, 1);
  assert.equal(corrected[0].amount, -100);
  assert.equal(corrected[0].kind, 'plan_card');
  assert.equal(corrected[0].itemId, 'item-1');
  assert.equal(balanceOf([...paid, partial, ...corrected]), 50);
  assert.equal(partial.amount, -150);
  assert.ok(balanceOf([...paid, partial, ...corrected]) >= 0);

  const exact = correctionsForRemovedCards(paid, tomorrow, [card(1)], now);
  assert.equal(exact.length, 1);
  assert.equal(balanceOf([...paid, ...exact]), 200);
});

test('Mon–Fri repeat and copy do not seal or accrue', () => {
  const src = readFileSync('src/contexts/ScheduleContext.tsx', 'utf8');
  const add = src.slice(src.indexOf('const addScheduleItem'), src.indexOf('const updateScheduleItem'));
  const copy = src.slice(src.indexOf('const copyScheduleToDate'), src.indexOf('const resetSchedules'));
  for (const block of [add, copy]) {
    assert.equal(block.includes('seal('), false);
    assert.equal(block.includes('accrue'), false);
    assert.equal(block.includes('allowance'), false);
  }
});
