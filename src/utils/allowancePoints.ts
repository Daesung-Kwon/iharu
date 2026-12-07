/**
 * 용돈 지급표. Pure. Amounts are won (원). The screen says "용돈" and "원".
 * R is the parent's rate (50 / 100 / 200). Each ledger line keeps rateSnapshot
 * so a later rate change does not rewrite history.
 *
 * Sealing a future date: +1R per counting card, at most 3 unique activities
 * in snapshot order. First completion of a counting card: +2R, once.
 * All counting cards of that day completed: +2R, once. No penalties.
 * A day earns at most 11R (1,100원 at R=100). A Mon–Sun week earns at most 77R.
 *
 * Deleting a counting card writes a new negative plan_card line for that
 * card's stored won. The original line is never edited, and neither is a
 * payout (지급했어요). F8: the reversal checks the whole ledger balance, not
 * that card's own money. When the balance cannot cover the whole card, the
 * correction is skipped (clamped at 0) so the balance cannot go negative.
 * That skip is not forever. A later schedule save reverses the ghost once
 * the whole ledger balance covers it. The ghost stays stuck only once its
 * date has become today, because today and the past are not corrected.
 * Net plan_card won for a date stays at most 3 active cards. A fully
 * reversed card can be earned again, still inside that cap.
 */
import { parseLocalDateString } from './dateUtils';
import { getWeekRange } from './rewardPeriod';
import type { AllowanceEntry, AllowanceKind } from './allowanceLedger';

export const ALLOWANCE_RATES = [50, 100, 200] as const;
export type AllowanceRate = (typeof ALLOWANCE_RATES)[number];
export const DEFAULT_ALLOWANCE_RATE: AllowanceRate = 100;

export const PLAN_CARD_UNITS = 1;
export const ACHIEVE_ITEM_UNITS = 2;
export const DAY_BONUS_UNITS = 2;
export const MAX_COUNTING_CARDS = 3;
/** 3×1R plan + 3×2R achieve + 2R bonus. */
export const MAX_R_PER_DAY = 11;
/** Seven full days. */
export const MAX_R_PER_WEEK = 77;

/** Payouts step by the smallest rate so an R=50 balance can reach zero. */
export const PAYOUT_STEP = 50;
export const ALLOWANCE_NOTE_MAX = 40;

export const ALLOWANCE_TITLE = '용돈';

export interface SealSnapshotItem {
  itemId: string;
  activityId: string;
}

export function isAllowanceRate(value: unknown): value is AllowanceRate {
  return value === 50 || value === 100 || value === 200;
}

/** "1,100원" / "-500원". The currency sign is not used. */
export function formatAllowanceWon(amount: number): string {
  const won = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const sign = won < 0 ? '-' : '';
  const body = String(Math.abs(won)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${body}원`;
}

/**
 * First item of each activityId, in snapshot order, then at most 3.
 * A repeated activity ("놀이" three times) counts once. The 4th activity does not.
 */
export function countingCards(items: readonly SealSnapshotItem[]): SealSnapshotItem[] {
  const seen = new Set<string>();
  const cards: SealSnapshotItem[] = [];
  for (const item of items) {
    if (!item.itemId || !item.activityId) continue;
    if (seen.has(item.activityId)) continue;
    seen.add(item.activityId);
    cards.push({ itemId: item.itemId, activityId: item.activityId });
    if (cards.length === MAX_COUNTING_CARDS) break;
  }
  return cards;
}

const ACCRUAL: ReadonlySet<AllowanceKind> = new Set(['plan_card', 'achieve_item', 'day_bonus']);

function earnedUnits(entries: readonly AllowanceEntry[], match: (entry: AllowanceEntry) => boolean): number {
  let units = 0;
  for (const entry of entries) {
    if (!ACCRUAL.has(entry.kind) || !match(entry)) continue;
    if (!Number.isFinite(entry.rateSnapshot) || entry.rateSnapshot <= 0) continue;
    units += entry.amount / entry.rateSnapshot;
  }
  return units;
}

function roomFor(entries: readonly AllowanceEntry[], date: string, units: number): boolean {
  if (units <= 0) return false;
  if (earnedUnits(entries, entry => entry.date === date) + units > MAX_R_PER_DAY) return false;
  const week = getWeekRange(parseLocalDateString(date));
  const inWeek = earnedUnits(entries, entry => entry.date >= week.start && entry.date <= week.end);
  return inWeek + units <= MAX_R_PER_WEEK;
}

function hasId(entries: readonly AllowanceEntry[], id: string): boolean {
  return entries.some(entry => entry.id === id);
}

function ledgerBalance(entries: readonly AllowanceEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.amount, 0);
}

/** Won still attached to one plan card (positive lines plus corrections). */
export function planCardItemNet(entries: readonly AllowanceEntry[], date: string, itemId: string): number {
  let net = 0;
  for (const entry of entries) {
    if (entry.kind !== 'plan_card' || entry.date !== date || entry.itemId !== itemId) continue;
    net += entry.amount;
  }
  return net;
}

/** Won still attached to one activity (every plan_card line for that activityId). */
export function planCardActivityNet(entries: readonly AllowanceEntry[], date: string, activityId: string): number {
  let net = 0;
  for (const entry of entries) {
    if (entry.kind !== 'plan_card' || entry.date !== date || entry.activityId !== activityId) continue;
    net += entry.amount;
  }
  return net;
}

/**
 * Activities on `date` whose plan_card net is still positive.
 * A repeated activity counts once. Lines with no activityId count by itemId.
 */
export function activePlanCardCount(entries: readonly AllowanceEntry[], date: string): number {
  const net = new Map<string, number>();
  for (const entry of entries) {
    if (entry.kind !== 'plan_card' || entry.date !== date) continue;
    const key = entry.activityId || entry.itemId;
    if (!key) continue;
    net.set(key, (net.get(key) ?? 0) + entry.amount);
  }
  let count = 0;
  for (const amount of net.values()) if (amount > 0) count += 1;
  return count;
}

/** Sum of plan_card lines for `date`, after corrections. */
export function netPlanCardAmount(entries: readonly AllowanceEntry[], date: string): number {
  let net = 0;
  for (const entry of entries) {
    if (entry.kind === 'plan_card' && entry.date === date) net += entry.amount;
  }
  return net;
}

/**
 * Counting cards that still have a positive plan_card net, in first-seen order.
 * Used when a seal has no item snapshot.
 */
export function openPlanCards(entries: readonly AllowanceEntry[], date: string): SealSnapshotItem[] {
  const net = new Map<string, { activityId: string; amount: number; order: number }>();
  let order = 0;
  for (const entry of entries) {
    if (entry.kind !== 'plan_card' || entry.date !== date || !entry.itemId) continue;
    const prev = net.get(entry.itemId);
    if (!prev) {
      net.set(entry.itemId, { activityId: entry.activityId ?? '', amount: entry.amount, order });
      order += 1;
    } else {
      prev.amount += entry.amount;
      if (entry.activityId) prev.activityId = entry.activityId;
    }
  }
  return [...net.entries()]
    .filter(([, row]) => row.amount > 0)
    .sort((a, b) => a[1].order - b[1].order)
    .map(([itemId, row]) => ({ itemId, activityId: row.activityId }));
}

function unusedId(entries: readonly AllowanceEntry[], base: string): string {
  if (!hasId(entries, base)) return base;
  let n = 2;
  while (hasId(entries, `${base}:${n}`)) n += 1;
  return `${base}:${n}`;
}

function positiveRate(entries: readonly AllowanceEntry[], date: string, itemId: string): number | null {
  for (const entry of entries) {
    if (entry.kind !== 'plan_card' || entry.date !== date || entry.itemId !== itemId) continue;
    if (entry.amount > 0 && Number.isInteger(entry.rateSnapshot) && entry.rateSnapshot > 0) {
      return entry.rateSnapshot;
    }
  }
  return null;
}

function accrualEntry(
  kind: 'plan_card' | 'achieve_item' | 'day_bonus',
  date: string,
  units: number,
  rate: AllowanceRate,
  nowIso: string,
  item?: SealSnapshotItem,
): AllowanceEntry {
  const id = kind === 'day_bonus' ? `day_bonus:${date}` : `${kind}:${date}:${item?.itemId}`;
  return {
    id,
    at: nowIso,
    kind,
    date,
    amount: units * rate,
    ...(item ? { itemId: item.itemId, activityId: item.activityId } : {}),
    rateSnapshot: rate,
  };
}

export interface AccrualInput {
  entries: readonly AllowanceEntry[];
  rate: AllowanceRate;
  nowIso: string;
}

/**
 * Plan-card lines for sealing `date`. Empty when `date` is today or earlier.
 * An activity that still has a positive net is not paid again, even when the
 * schedule item id changed. After a full reversal that activity can earn once
 * more. A date never holds more than 3 active plan cards. Does not mutate
 * `entries`.
 */
export function entriesForSeal(
  items: readonly SealSnapshotItem[],
  date: string,
  today: string,
  input: AccrualInput,
): AllowanceEntry[] {
  if (!date || date <= today) return [];
  const added: AllowanceEntry[] = [];
  const seen = [...input.entries];
  for (const card of countingCards(items)) {
    if (card.activityId && planCardActivityNet(seen, date, card.activityId) > 0) continue;
    if (planCardItemNet(seen, date, card.itemId) > 0) continue;
    if (activePlanCardCount(seen, date) >= MAX_COUNTING_CARDS) continue;
    if (!roomFor(seen, date, PLAN_CARD_UNITS)) continue;
    const entry = accrualEntry('plan_card', date, PLAN_CARD_UNITS, input.rate, input.nowIso, card);
    entry.id = unusedId(seen, entry.id);
    added.push(entry);
    seen.push(entry);
  }
  return added;
}

/**
 * Silent reversals for counting cards that left the schedule.
 * One new negative plan_card per card, for the won still on that card.
 * Skips a card when the whole ledger balance cannot cover all of it
 * (clamp at 0), not when the card's own lines would. A skipped card is
 * retried on the next schedule save while the date is still in the future.
 * Does not edit payout lines or any existing amount. Does not mutate `entries`.
 */
export function correctionsForRemovedCards(
  entries: readonly AllowanceEntry[],
  date: string,
  removed: readonly SealSnapshotItem[],
  nowIso: string,
): AllowanceEntry[] {
  const added: AllowanceEntry[] = [];
  const seen = [...entries];
  for (const card of removed) {
    if (!card.itemId) continue;
    const net = planCardItemNet(seen, date, card.itemId);
    if (net <= 0) continue;
    if (ledgerBalance(seen) < net) continue;
    const rateSnapshot = positiveRate(seen, date, card.itemId);
    if (rateSnapshot == null) continue;
    const entry: AllowanceEntry = {
      id: unusedId(seen, `plan_card:${date}:${card.itemId}:undo`),
      at: nowIso,
      kind: 'plan_card',
      date,
      amount: -net,
      itemId: card.itemId,
      activityId: card.activityId,
      rateSnapshot,
    };
    added.push(entry);
    seen.push(entry);
  }
  return added;
}

/**
 * First completion of each counting card (+2R) and, once, the day bonus (+2R)
 * when every counting card is completed. Re-checking pays nothing. The
 * snapshot passed in is the current sealed items, so a card that was deleted
 * is not required for the day bonus. Plan points already stored are left alone.
 */
export function entriesForCompletion(
  snapshot: readonly SealSnapshotItem[],
  date: string,
  completedItemIds: readonly string[],
  input: AccrualInput,
): AllowanceEntry[] {
  const cards = countingCards(snapshot);
  if (cards.length === 0) return [];
  const done = new Set(completedItemIds);
  const added: AllowanceEntry[] = [];
  const seen = [...input.entries];
  for (const card of cards) {
    if (!done.has(card.itemId)) continue;
    const entry = accrualEntry('achieve_item', date, ACHIEVE_ITEM_UNITS, input.rate, input.nowIso, card);
    if (hasId(seen, entry.id)) continue;
    if (!roomFor(seen, date, ACHIEVE_ITEM_UNITS)) continue;
    added.push(entry);
    seen.push(entry);
  }
  const allDone = cards.every(card => done.has(card.itemId));
  if (allDone) {
    const bonus = accrualEntry('day_bonus', date, DAY_BONUS_UNITS, input.rate, input.nowIso);
    if (!hasId(seen, bonus.id) && roomFor(seen, date, DAY_BONUS_UNITS)) added.push(bonus);
  }
  return added;
}
