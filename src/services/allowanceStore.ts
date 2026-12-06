/**
 * 용돈 장부 storage. Accrual (seal, completion) is open to the child.
 * setRate, recordPayout, and recordAdjust stay closed until the settings
 * screen is unlocked (PIN, or no PIN set).
 */
import { KEYS } from './storageKeys';
import { subscribeLedger, withLedgerCommit } from './ledgerQueue';
import type { PlanAheadStore } from '../utils/planAhead';
import { isDateSealed, loadPlanSealed } from '../utils/planAhead';
import {
  DEFAULT_ALLOWANCE_RATE, entriesForCompletion, entriesForSeal, isAllowanceRate, AllowanceRate,
  type SealSnapshotItem,
} from '../utils/allowancePoints';
import {
  AllowanceConfig, AllowanceEntry, balanceOf, chooseConfig, defaultAllowanceConfig,
  parseAllowanceConfig, parseAllowanceLedger, planAdjust, planPayout,
} from '../utils/allowanceLedger';
import { toLocalDateString } from '../utils/dateUtils';

const defaultStore: PlanAheadStore = {
  async getItem(key) {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    return AsyncStorage.getItem(key);
  },
  async setItem(key, value) {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.setItem(key, value);
  },
};

let parentGate = false;

/** Settings sets this while the parent area is unlocked, and clears it on leave. */
export function setAllowanceParentGate(open: boolean): void {
  parentGate = open;
}

export function allowanceParentGateOpen(): boolean {
  return parentGate;
}

export { subscribeLedger };

async function readLedger(store: PlanAheadStore): Promise<AllowanceEntry[]> {
  return parseAllowanceLedger(await store.getItem(KEYS.ALLOWANCE_LEDGER));
}

async function writeLedger(store: PlanAheadStore, entries: readonly AllowanceEntry[]): Promise<void> {
  await store.setItem(KEYS.ALLOWANCE_LEDGER, JSON.stringify(entries));
}

async function readConfig(store: PlanAheadStore): Promise<AllowanceConfig> {
  const raw = await store.getItem(KEYS.ALLOWANCE_CONFIG);
  if (raw === null) return defaultAllowanceConfig();
  return parseAllowanceConfig(raw);
}

function newLineId(kind: string): string {
  return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function getBalance(store: PlanAheadStore = defaultStore): Promise<number> {
  return balanceOf(await readLedger(store));
}

export async function getRate(store: PlanAheadStore = defaultStore): Promise<AllowanceRate> {
  return (await readConfig(store)).rate;
}

/** Future accruals only. Stored lines keep their own rateSnapshot. */
export async function setRate(rate: number, store: PlanAheadStore = defaultStore): Promise<boolean> {
  if (!parentGate || !isAllowanceRate(rate)) return false;
  const config: AllowanceConfig = { rate, updatedAt: new Date().toISOString() };
  await store.setItem(KEYS.ALLOWANCE_CONFIG, JSON.stringify(config));
  return true;
}

/**
 * Parent recorded a real-world payout. `amount` is positive won to subtract.
 * Returns false when locked, the memo is empty, the step is wrong, or the
 * balance is too small.
 */
export async function recordPayout(
  amount: number,
  memo: string,
  store: PlanAheadStore = defaultStore,
): Promise<boolean> {
  if (!parentGate) return false;
  return withLedgerCommit(async () => {
    const [entries, config] = await Promise.all([readLedger(store), readConfig(store)]);
    const planned = planPayout(entries, amount, memo, {
      today: toLocalDateString(new Date()),
      nowIso: new Date().toISOString(),
      id: newLineId('payout'),
      rate: config.rate,
    });
    if (!planned.ok) return { result: false, wrote: false };
    await writeLedger(store, [...entries, planned.entry]);
    return { result: true, wrote: true };
  });
}

/** Signed correction. `reason` is required. PIN gate applies. */
export async function recordAdjust(
  amount: number,
  reason: string,
  store: PlanAheadStore = defaultStore,
): Promise<boolean> {
  if (!parentGate) return false;
  return withLedgerCommit(async () => {
    const [entries, config] = await Promise.all([readLedger(store), readConfig(store)]);
    const planned = planAdjust(entries, amount, reason, {
      today: toLocalDateString(new Date()),
      nowIso: new Date().toISOString(),
      id: newLineId('adjust'),
      rate: config.rate,
    });
    if (!planned.ok) return { result: false, wrote: false };
    await writeLedger(store, [...entries, planned.entry]);
    return { result: true, wrote: true };
  });
}

/** Idempotent. Calling twice for the same seal does not pay the cards again. */
export async function accruePlanCards(
  date: string,
  items: readonly SealSnapshotItem[],
  opts: { store?: PlanAheadStore; today?: string; nowIso?: string } = {},
): Promise<number> {
  const store = opts.store ?? defaultStore;
  const today = opts.today ?? toLocalDateString(new Date());
  const nowIso = opts.nowIso ?? new Date().toISOString();
  return withLedgerCommit(async () => {
    const [entries, config] = await Promise.all([readLedger(store), readConfig(store)]);
    const fresh = entriesForSeal(items, date, today, { entries, rate: config.rate, nowIso });
    if (fresh.length === 0) return { result: 0, wrote: false };
    await writeLedger(store, [...entries, ...fresh]);
    return { result: fresh.reduce((sum, entry) => sum + entry.amount, 0), wrote: true };
  });
}

/**
 * First check of sealed snapshot cards, plus the day bonus once.
 * Items that were not in the snapshot earn 0. Re-checks earn 0.
 */
export async function accrueCompletion(
  date: string,
  completedItemIds: readonly string[],
  opts: { store?: PlanAheadStore; nowIso?: string } = {},
): Promise<number> {
  const store = opts.store ?? defaultStore;
  const nowIso = opts.nowIso ?? new Date().toISOString();
  return withLedgerCommit(async () => {
    const file = await loadPlanSealed(store);
    if (!isDateSealed(file, date)) return { result: 0, wrote: false };
    const snapshot = file.dates[date]?.items ?? [];
    if (snapshot.length === 0) return { result: 0, wrote: false };
    const [entries, config] = await Promise.all([readLedger(store), readConfig(store)]);
    const rate = config.rate || DEFAULT_ALLOWANCE_RATE;
    const fresh = entriesForCompletion(snapshot, date, completedItemIds, { entries, rate, nowIso });
    if (fresh.length === 0) return { result: 0, wrote: false };
    await writeLedger(store, [...entries, ...fresh]);
    return { result: fresh.reduce((sum, entry) => sum + entry.amount, 0), wrote: true };
  });
}

export { chooseConfig, parseAllowanceConfig, parseAllowanceLedger };
