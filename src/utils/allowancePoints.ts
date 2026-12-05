/**
 * 용돈 지급표. Pure. Amounts are won (원). The screen says "용돈" and "원".
 * R is the parent's rate (50 / 100 / 200). Each ledger line keeps rateSnapshot
 * so a later rate change does not rewrite history.
 *
 * Sealing a future date: +1R per counting card, at most 3 unique activities
 * in snapshot order. First completion of a counting card: +2R, once.
 * All counting cards of that day completed: +2R, once. No penalties.
 * A day earns at most 11R (1,100원 at R=100). A Mon–Sun week earns at most 77R.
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
 * Plan-card lines for sealing `date`. Empty when `date` is today or earlier,
 * or when those cards were already paid. Does not mutate `entries`.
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
    const entry = accrualEntry('plan_card', date, PLAN_CARD_UNITS, input.rate, input.nowIso, card);
    if (hasId(seen, entry.id)) continue;
    if (!roomFor(seen, date, PLAN_CARD_UNITS)) continue;
    added.push(entry);
    seen.push(entry);
  }
  return added;
}

/**
 * First completion of each counting card (+2R) and, once, the day bonus (+2R)
 * when every counting card is completed. Re-checking or items added after the
 * snapshot pay nothing. Missing (deleted) cards are not completed, so they
 * block the bonus and earn no completion points. Plan points already stored
 * are left alone.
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
