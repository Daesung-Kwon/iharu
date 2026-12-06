/**
 * "내일 준비 끝" — a date is sealed once it was planned ahead.
 *
 * Storage `@iharu.planSealed` (schema v6), always written as:
 *   { version: 1, dates: { "YYYY-MM-DD": { sealedAt, itemCount?, items?, unsealedAt?, resealedAt? } } }
 * `sealedAt` is an ISO timestamp and does not move. `itemCount` is how many
 * schedule items the date had when it was sealed. `items` is the snapshot in
 * schedule order ({ itemId, activityId }). Cards added after the seal are not
 * in the snapshot, so they earn no 용돈.
 *
 * Optional `unsealedAt` is set when a sealed date drops below 2 schedule items.
 * Optional `resealedAt` is set when that date is sealed again; `sealedAt` stays
 * the first seal. Old files omit both and stay sealed. A date with fewer than
 * 2 schedule items cannot be sealed. Only a future date can be sealed.
 * Restore merges by date; the earlier `sealedAt` wins, and the later unseal
 * or re-seal timestamp wins so an undo is not resurrected by an older copy.
 *
 * While a date is sealed, net plan_card won tracks the snapshot counting cards
 * that are still on the schedule (at most 3). Deleting one writes a silent
 * negative plan_card line. Dropping below 2 unseals the date and corrects the
 * cards that left. The notification permission dialog runs only on the first
 * seal, after the seal is saved.
 *
 * UI/UX calls the storage-backed functions (optional store/today are for tests):
 *   isSealed(date) -> Promise<boolean>
 *   seal(date)     -> Promise<boolean>   true when the date is sealed afterward
 *   topActivities(n) -> Promise<Activity[]>
 * Pure helpers below stay free of AsyncStorage.
 */
import type { Activity } from '../types';
import { DEFAULT_ACTIVITIES } from '../constants/defaultActivities';
import { KEYS } from '../services/storageKeys';
import { orderByUsage } from './activityPicker';
import { toLocalDateString } from './dateUtils';
import type { AllowanceEntry } from './allowanceLedger';
import { parseAllowanceLedger } from './allowanceLedger';
import {
  correctionsForRemovedCards,
  countingCards,
  openPlanCards,
  type SealSnapshotItem,
} from './allowancePoints';

export const PLAN_SEALED_VERSION = 1;
/** A date needs at least this many schedule items before it can be sealed. */
export const MIN_ITEMS_TO_SEAL = 2;
/** The tomorrow sheet can place at most this many items. The plan tab is not capped. */
export const SHEET_ITEM_CAP = 3;
export const SHEET_OTHER_ACTIVITY = '다른 활동';
export const SHEET_CAP_HINT = '더 넣고 싶으면 계획 탭에서';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Stable stamp for catalog defaults. Ids match ActivityContext (`default-0`…). */
const CATALOG_STAMP = '1970-01-01T00:00:00.000Z';

export interface PlanSealItem {
  itemId: string;
  activityId: string;
}

export interface PlanSealRecord {
  /** ISO timestamp of the first seal. Re-sealing does not move it. */
  sealedAt: string;
  /** Schedule items on that date at seal time. Omitted only if unknown. */
  itemCount?: number;
  /** Snapshot order. Items added after the seal are absent. */
  items?: PlanSealItem[];
  /** Set when the item count drops below 2. Optional; old records omit it. */
  unsealedAt?: string;
  /** Set when an unsealed date is sealed again. Optional. */
  resealedAt?: string;
}

export interface PlanSealedFile {
  version: typeof PLAN_SEALED_VERSION;
  dates: Record<string, PlanSealRecord>;
}

export interface PlanAheadStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

/** Runs after a new seal is stored. Tests replace it; production asks then schedules. */
export type PlanAheadAfterSeal = () => Promise<void>;

let afterSealForTests: PlanAheadAfterSeal | null = null;
const sealListeners = new Set<() => void>();

/** Test hook. Pass null to restore the real notification follow-up. */
export function setPlanAheadAfterSealForTests(next: PlanAheadAfterSeal | null): void {
  afterSealForTests = next;
}

/** Fires after a seal, unseal, or silent plan-card correction is stored. */
export function subscribePlanSeals(listener: () => void): () => void {
  sealListeners.add(listener);
  return () => { sealListeners.delete(listener); };
}

function notifyPlanSeals(): void {
  for (const listener of sealListeners) listener();
}

export type SheetPlaceAction = 'place' | 'remove' | 'blocked';

function placedActivityId(item: { activityId?: string; activity?: { id?: string } }): string | undefined {
  return item.activityId ?? item.activity?.id;
}

/**
 * Sheet tap. A placed activity is removed (undo). A new one is placed until
 * the day holds SHEET_ITEM_CAP items. The same activity is not placed twice.
 */
export function sheetPlaceAction(
  items: readonly { activityId?: string; activity?: { id?: string } }[],
  activityId: string,
): SheetPlaceAction {
  if (items.some(item => placedActivityId(item) === activityId)) return 'remove';
  if (items.length >= SHEET_ITEM_CAP) return 'blocked';
  return 'place';
}

export function emptyPlanSealed(): PlanSealedFile {
  return { version: PLAN_SEALED_VERSION, dates: {} };
}

export function isLocalDateKey(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value));
}

function readItems(value: unknown): PlanSealItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: PlanSealItem[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const itemId = (row as { itemId?: unknown }).itemId;
    const activityId = (row as { activityId?: unknown }).activityId;
    if (typeof itemId !== 'string' || !itemId || typeof activityId !== 'string' || !activityId) continue;
    items.push({ itemId, activityId });
  }
  return items;
}

function readRecord(value: unknown): PlanSealRecord | null {
  if (typeof value === 'string') return isIsoTimestamp(value) ? { sealedAt: value } : null;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (!isIsoTimestamp(row.sealedAt)) return null;
  const record: PlanSealRecord = { sealedAt: row.sealedAt };
  if (typeof row.itemCount === 'number' && Number.isInteger(row.itemCount) && row.itemCount >= 0) {
    record.itemCount = row.itemCount;
  }
  if ('items' in row) {
    const items = readItems(row.items);
    if (items) record.items = items;
  }
  if (isIsoTimestamp(row.unsealedAt)) record.unsealedAt = row.unsealedAt;
  if (isIsoTimestamp(row.resealedAt)) record.resealedAt = row.resealedAt;
  return record;
}

function readDates(value: unknown): Record<string, PlanSealRecord> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const dates: Record<string, PlanSealRecord> = {};
  for (const [date, row] of Object.entries(value as Record<string, unknown>)) {
    if (!isLocalDateKey(date)) continue;
    const record = readRecord(row);
    if (record) dates[date] = record;
  }
  return dates;
}

/**
 * Missing, unreadable, or a flat map (date → ISO string, or date → record)
 * becomes a version-1 file. Bad dates are dropped. Unknown fields are ignored.
 * Optional unsealedAt / resealedAt are kept when they are ISO timestamps.
 */
export function parsePlanSealed(raw: unknown): PlanSealedFile {
  let value = raw;
  if (typeof raw === 'string') {
    if (!raw) return emptyPlanSealed();
    try {
      value = JSON.parse(raw);
    } catch {
      return emptyPlanSealed();
    }
  }
  if (value == null) return emptyPlanSealed();
  if (typeof value !== 'object' || Array.isArray(value)) return emptyPlanSealed();
  const row = value as Record<string, unknown>;
  const dates = ('dates' in row || 'version' in row) ? readDates(row.dates) : readDates(row);
  return { version: PLAN_SEALED_VERSION, dates };
}

function isStoredRecord(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = readRecord(value);
  if (!record) return false;
  const keys = Object.keys(value as object);
  const allowed = new Set<string>(['sealedAt']);
  if (record.itemCount != null) allowed.add('itemCount');
  if (record.items) allowed.add('items');
  if (record.unsealedAt) allowed.add('unsealedAt');
  if (record.resealedAt) allowed.add('resealedAt');
  if (keys.length !== allowed.size || keys.some(key => !allowed.has(key))) return false;
  if (!record.items) return true;
  const rawItems = (value as { items?: unknown }).items;
  if (!Array.isArray(rawItems) || rawItems.length !== record.items.length) return false;
  return rawItems.every((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
    const keysOfItem = Object.keys(row as object);
    const item = row as PlanSealItem;
    return keysOfItem.length === 2
      && keysOfItem.includes('itemId')
      && keysOfItem.includes('activityId')
      && item.itemId === record.items?.[index].itemId
      && item.activityId === record.items?.[index].activityId;
  });
}

export function isPlanSealedFile(value: unknown): value is PlanSealedFile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (row.version !== PLAN_SEALED_VERSION) return false;
  if (typeof row.dates !== 'object' || row.dates === null || Array.isArray(row.dates)) return false;
  return Object.entries(row.dates as Record<string, unknown>).every(([date, record]) => (
    isLocalDateKey(date) && isStoredRecord(record)
  ));
}

/** A record with no unsealedAt is sealed. A later resealedAt seals it again. */
export function isRecordSealed(record: PlanSealRecord | undefined): boolean {
  if (!record) return false;
  if (!record.unsealedAt) return true;
  if (!record.resealedAt) return false;
  return Date.parse(record.resealedAt) >= Date.parse(record.unsealedAt);
}

export function isDateSealed(file: PlanSealedFile, date: string): boolean {
  return isLocalDateKey(date) && isRecordSealed(file.dates[date]);
}

/** Dates that currently count as sealed. Unsealed tombstones are left out. */
export function sealedDateKeys(file: PlanSealedFile): string[] {
  return Object.keys(file.dates).filter(date => isDateSealed(file, date));
}

export type SealResult =
  | { ok: true; sealed: PlanSealedFile; already: boolean }
  | { ok: false; reason: 'bad_date' | 'too_few_items' | 'not_future' };

/**
 * Pure seal. An already-sealed date stays as it is, even if items later drop below 2.
 * An unsealed date can be sealed again: `sealedAt` stays, `resealedAt` is now,
 * and the snapshot is replaced. When `today` is set, today and earlier dates
 * are refused (`not_future`).
 */
export function sealDate(
  file: PlanSealedFile,
  date: string,
  itemCount: number,
  nowIso: string,
  opts?: { today?: string; items?: PlanSealItem[] },
): SealResult {
  if (!isLocalDateKey(date)) return { ok: false, reason: 'bad_date' };
  if (opts?.today && isLocalDateKey(opts.today) && date <= opts.today) {
    return { ok: false, reason: 'not_future' };
  }
  const existing = file.dates[date];
  if (existing && isRecordSealed(existing)) return { ok: true, sealed: file, already: true };
  if (!Number.isInteger(itemCount) || itemCount < MIN_ITEMS_TO_SEAL) {
    return { ok: false, reason: 'too_few_items' };
  }
  const record: PlanSealRecord = existing
    ? {
      sealedAt: existing.sealedAt,
      itemCount,
      ...(existing.unsealedAt ? { unsealedAt: existing.unsealedAt } : {}),
      resealedAt: nowIso,
    }
    : { sealedAt: nowIso, itemCount };
  if (opts?.items && opts.items.length > 0) record.items = opts.items.map(item => ({ ...item }));
  return {
    ok: true,
    already: false,
    sealed: {
      version: PLAN_SEALED_VERSION,
      dates: { ...file.dates, [date]: record },
    },
  };
}

/** Mark a sealed date unsealed. `sealedAt` and the snapshot stay. */
export function unsealDate(file: PlanSealedFile, date: string, nowIso: string): PlanSealedFile {
  const record = file.dates[date];
  if (!record || !isRecordSealed(record)) return file;
  return {
    version: PLAN_SEALED_VERSION,
    dates: {
      ...file.dates,
      [date]: { ...record, unsealedAt: nowIso },
    },
  };
}

function earlierRecord(a: PlanSealRecord, b: PlanSealRecord): PlanSealRecord {
  const ta = Date.parse(a.sealedAt);
  const tb = Date.parse(b.sealedAt);
  if (!Number.isFinite(tb)) return a;
  if (!Number.isFinite(ta)) return b;
  return ta <= tb ? a : b;
}

function laterIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isFinite(tb)) return a;
  if (!Number.isFinite(ta)) return b;
  return ta >= tb ? a : b;
}

function mergePair(a: PlanSealRecord, b: PlanSealRecord): PlanSealRecord {
  const winner = earlierRecord(a, b);
  const other = winner === a ? b : a;
  // Records written before unseal stay on the old path, byte for byte.
  if (!a.unsealedAt && !b.unsealedAt && !a.resealedAt && !b.resealedAt) {
    return winner.itemCount == null && other.itemCount != null
      ? { sealedAt: winner.sealedAt, itemCount: other.itemCount }
      : { ...winner };
  }
  const next: PlanSealRecord = { ...winner };
  if (next.itemCount == null && other.itemCount != null) next.itemCount = other.itemCount;
  if (!next.items && other.items) next.items = other.items.map(item => ({ ...item }));
  const unsealedAt = laterIso(a.unsealedAt, b.unsealedAt);
  const resealedAt = laterIso(a.resealedAt, b.resealedAt);
  if (unsealedAt) next.unsealedAt = unsealedAt;
  else delete next.unsealedAt;
  if (resealedAt) next.resealedAt = resealedAt;
  else delete next.resealedAt;
  if (!isRecordSealed(next)) return next;
  const source = [a, b].find(record => record.resealedAt && record.resealedAt === resealedAt);
  if (!source) return next;
  if (source.itemCount != null) next.itemCount = source.itemCount;
  if (source.items) next.items = source.items.map(item => ({ ...item }));
  return next;
}

/**
 * Union by date. The earlier seal wins; itemCount is filled from the other
 * side when missing. When either side was unsealed or re-sealed, the later
 * of those timestamps wins and a re-seal keeps that side's snapshot.
 */
export function mergePlanSealed(local: PlanSealedFile, incoming: PlanSealedFile): PlanSealedFile {
  const dates: Record<string, PlanSealRecord> = {};
  for (const date of new Set([...Object.keys(local.dates), ...Object.keys(incoming.dates)])) {
    const a = local.dates[date];
    const b = incoming.dates[date];
    if (a && b) {
      dates[date] = mergePair(a, b);
    } else if (a) {
      dates[date] = { ...a };
    } else if (b) {
      dates[date] = { ...b };
    }
  }
  return { version: PLAN_SEALED_VERSION, dates };
}

/** Snapshot order: orderIndex, then the order the rows were stored. */
export function snapshotScheduleItems(raw: string | null, date: string): PlanSealItem[] {
  if (!raw || !isLocalDateKey(date)) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const rows: { itemId: string; activityId: string; orderIndex: number; pos: number }[] = [];
    let pos = 0;
    for (const row of parsed) {
      if (!row || typeof row !== 'object' || (row as { date?: unknown }).date !== date) continue;
      const items = (row as { items?: unknown }).items;
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        const index = pos++;
        if (!item || typeof item !== 'object') continue;
        const itemId = (item as { id?: unknown }).id;
        const activityId = (item as { activityId?: unknown }).activityId
          ?? (item as { activity?: { id?: unknown } }).activity?.id;
        const orderIndex = (item as { orderIndex?: unknown }).orderIndex;
        if (typeof itemId !== 'string' || !itemId || typeof activityId !== 'string' || !activityId) continue;
        rows.push({
          itemId,
          activityId,
          orderIndex: typeof orderIndex === 'number' ? orderIndex : index,
          pos: index,
        });
      }
    }
    rows.sort((a, b) => a.orderIndex - b.orderIndex || a.pos - b.pos);
    return rows.map(({ itemId, activityId }) => ({ itemId, activityId }));
  } catch {
    return [];
  }
}

/** Item rows on `date`, summed across duplicate schedule rows. */
export function scheduleItemCount(raw: string | null, date: string): number {
  if (!raw || !isLocalDateKey(date)) return 0;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return 0;
    let count = 0;
    for (const row of parsed) {
      if (!row || typeof row !== 'object') continue;
      if ((row as { date?: unknown }).date !== date) continue;
      const items = (row as { items?: unknown }).items;
      if (Array.isArray(items)) count += items.length;
    }
    return count;
  } catch {
    return 0;
  }
}

/** Same visible set as ActivityContext: defaults (`default-N`) plus custom, minus deleted. */
export function visibleActivities(
  defaults: readonly Activity[],
  custom: readonly Activity[],
  deletedDefaultIds: readonly string[],
): Activity[] {
  const deleted = new Set(deletedDefaultIds);
  const replaced = new Set(custom.map(activity => activity.originalDefaultId || activity.id));
  const filteredDefaults = defaults.filter(activity => !replaced.has(activity.id) && !deleted.has(activity.id));
  return [...filteredDefaults, ...custom];
}

export function defaultActivityCatalog(): Activity[] {
  return DEFAULT_ACTIVITIES.map((activity, index) => ({
    ...activity,
    id: `default-${index}`,
    createdAt: CATALOG_STAMP,
    updatedAt: CATALOG_STAMP,
  }));
}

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

export async function loadPlanSealed(store: PlanAheadStore = defaultStore): Promise<PlanSealedFile> {
  return parsePlanSealed(await store.getItem(KEYS.PLAN_SEALED));
}

/** True when `date` (local YYYY-MM-DD) has a seal. */
export async function isSealed(date: string, store: PlanAheadStore = defaultStore): Promise<boolean> {
  return isDateSealed(await loadPlanSealed(store), date);
}

/**
 * Seal a future `date` when it has at least 2 schedule items.
 * Returns true if the date is sealed afterward (including when it already was).
 * A new seal pays plan cards from the snapshot, then returns. Re-sealing after
 * an unseal pays only cards that are not already active, still at most 3.
 * The permission dialog and the 20:30 reminder run after the first seal only,
 * and do not delay this result. `today` is for tests; production uses the
 * local calendar day.
 */
export async function seal(
  date: string,
  store: PlanAheadStore = defaultStore,
  today = toLocalDateString(new Date()),
): Promise<boolean> {
  const current = await loadPlanSealed(store);
  if (isDateSealed(current, date)) return true;
  const reseal = current.dates[date] != null;
  const raw = await store.getItem(KEYS.SCHEDULES);
  const itemCount = scheduleItemCount(raw, date);
  const items = snapshotScheduleItems(raw, date);
  const nowIso = new Date().toISOString();
  const result = sealDate(current, date, itemCount, nowIso, { today, items });
  if (!result.ok) return false;
  await store.setItem(KEYS.PLAN_SEALED, JSON.stringify(result.sealed));
  const { accruePlanCards } = await import('../services/allowanceStore');
  await accruePlanCards(date, items, { store, today, nowIso });
  // The seal and the +원 lines are already stored. The system dialog must
  // not keep the child waiting, and a denial must not undo them. A re-seal
  // does not ask again.
  if (!reseal) {
    const followUp = afterSealForTests ?? (store === defaultStore ? followUpPlanAhead : null);
    if (followUp) {
      void Promise.resolve()
        .then(followUp)
        .catch(error => console.error('내일 준비 알림 동기화 실패:', error));
    }
  }
  notifyPlanSeals();
  return true;
}

function followUpPlanAhead(): Promise<void> {
  return import('../services/planAheadNotification').then(async mod => {
    await mod.promptPlanAheadForPlanning();
    await mod.syncPlanAheadNotifications();
  });
}

export interface PlanSealSchedule {
  date: string;
  items: readonly { id?: string; activityId?: string; activity?: { id?: string } }[];
}

function rowsForDate(schedules: readonly PlanSealSchedule[], date: string): { count: number; ids: Set<string> } {
  const ids = new Set<string>();
  let count = 0;
  for (const schedule of schedules) {
    if (schedule.date !== date) continue;
    for (const item of schedule.items) {
      count += 1;
      if (typeof item.id === 'string' && item.id) ids.add(item.id);
    }
  }
  return { count, ids };
}

function removedCountingCards(
  record: PlanSealRecord,
  ids: Set<string>,
  entries: readonly AllowanceEntry[],
  date: string,
): SealSnapshotItem[] {
  const source = record.items && record.items.length > 0
    ? countingCards(record.items)
    : openPlanCards(entries, date);
  return source.filter(card => !ids.has(card.itemId));
}

/**
 * After the schedule is saved: while a date is sealed, net plan_card won
 * follows the snapshot counting cards that are still on that date (at most 3).
 * A deleted counting card gets a silent negative plan_card line when the
 * unpaid balance can cover it. Non-counting rows (a duplicate activity, or a
 * card past the reward cap) change nothing. Dropping below MIN_ITEMS_TO_SEAL
 * unseals the date and corrects the cards that left. A card that is still
 * there keeps its points, so a later seal does not pay it again. New items
 * added while the date stays sealed are not paid until the next seal.
 * Does not toast and does not ask for notification permission.
 */
export async function reconcilePlanSeals(
  schedules: readonly PlanSealSchedule[],
  store: PlanAheadStore = defaultStore,
  nowIso = new Date().toISOString(),
): Promise<void> {
  const file = await loadPlanSealed(store);
  const dates = Object.keys(file.dates);
  if (dates.length === 0) return;
  const ledger = parseAllowanceLedger(await store.getItem(KEYS.ALLOWANCE_LEDGER));
  let next = file;
  let running = ledger;
  const corrections: AllowanceEntry[] = [];
  let unsealed = false;
  for (const date of dates) {
    const record = next.dates[date];
    if (!record) continue;
    const rows = rowsForDate(schedules, date);
    if (isRecordSealed(record) && rows.count < MIN_ITEMS_TO_SEAL) {
      const unsealedFile = unsealDate(next, date, nowIso);
      if (unsealedFile !== next) {
        next = unsealedFile;
        unsealed = true;
      }
    }
    const removed = removedCountingCards(record, rows.ids, running, date);
    const fresh = correctionsForRemovedCards(running, date, removed, nowIso);
    if (fresh.length > 0) {
      corrections.push(...fresh);
      running = [...running, ...fresh];
    }
  }
  if (next !== file) await store.setItem(KEYS.PLAN_SEALED, JSON.stringify(next));
  if (corrections.length > 0) await store.setItem(KEYS.ALLOWANCE_LEDGER, JSON.stringify(running));
  if (next !== file || corrections.length > 0) notifyPlanSeals();
  if (unsealed && store === defaultStore) {
    void import('../services/planAheadNotification')
      .then(mod => mod.syncPlanAheadNotifications())
      .catch(error => console.error('내일 준비 알림 동기화 실패:', error));
  }
}

type UsageSchedule = { date: string; items: { activityId?: string; activity?: { id: string } }[] };

function parseActivities(raw: string | null): Activity[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is Activity => (
      !!row && typeof row === 'object'
      && typeof (row as Activity).id === 'string'
      && typeof (row as Activity).name === 'string'
    ));
  } catch {
    return [];
  }
}

function parseDeletedIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function parseUsageSchedules(raw: string | null): UsageSchedule[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap(row => {
      if (!row || typeof row !== 'object') return [];
      const date = (row as { date?: unknown }).date;
      const items = (row as { items?: unknown }).items;
      if (typeof date !== 'string' || !Array.isArray(items)) return [];
      return [{ date, items: items as UsageSchedule['items'] }];
    });
  } catch {
    return [];
  }
}

/**
 * The n most-used activities (orderByUsage: count, then most recent use,
 * then original order). Unused activities fill the rest of the ranking,
 * so a short history still returns up to n cards. n <= 0 returns [].
 */
export async function topActivities(n: number, store: PlanAheadStore = defaultStore): Promise<Activity[]> {
  const limit = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  if (limit === 0) return [];
  const [activitiesRaw, deletedRaw, schedulesRaw] = await Promise.all([
    store.getItem(KEYS.ACTIVITIES),
    store.getItem(KEYS.DELETED_DEFAULTS),
    store.getItem(KEYS.SCHEDULES),
  ]);
  const visible = visibleActivities(
    defaultActivityCatalog(),
    parseActivities(activitiesRaw),
    parseDeletedIds(deletedRaw),
  );
  return orderByUsage(visible, parseUsageSchedules(schedulesRaw)).slice(0, limit);
}
