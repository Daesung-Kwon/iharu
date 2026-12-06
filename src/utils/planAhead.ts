/**
 * "내일 준비 끝" — a date is sealed once it was planned ahead.
 *
 * Storage `@iharu.planSealed` (schema v6), always written as:
 *   { version: 1, dates: { "YYYY-MM-DD": { sealedAt, itemCount?, items? } } }
 * `sealedAt` is an ISO timestamp. `itemCount` is how many schedule items the
 * date had. `items` is the snapshot in schedule order ({ itemId, activityId }).
 * Cards added after the seal are not in the snapshot, so they earn no 용돈.
 *
 * A date with fewer than 2 schedule items cannot be sealed. Only a future
 * date can be sealed. Sealing again does not move `sealedAt` or the snapshot.
 * Restore merges by date; the earlier seal wins.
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

export const PLAN_SEALED_VERSION = 1;
/** A date needs at least this many schedule items before it can be sealed. */
export const MIN_ITEMS_TO_SEAL = 2;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Stable stamp for catalog defaults. Ids match ActivityContext (`default-0`…). */
const CATALOG_STAMP = '1970-01-01T00:00:00.000Z';

export interface PlanSealItem {
  itemId: string;
  activityId: string;
}

export interface PlanSealRecord {
  /** ISO timestamp when the date was sealed. */
  sealedAt: string;
  /** Schedule items on that date at seal time. Omitted only if unknown. */
  itemCount?: number;
  /** Snapshot order. Items added after the seal are absent. */
  items?: PlanSealItem[];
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

/** Test hook. Pass null to restore the real notification follow-up. */
export function setPlanAheadAfterSealForTests(next: PlanAheadAfterSeal | null): void {
  afterSealForTests = next;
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
 * becomes a version-1 file. Bad dates are dropped. Unknown future fields
 * other than sealedAt / itemCount are ignored.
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

export function isDateSealed(file: PlanSealedFile, date: string): boolean {
  return isLocalDateKey(date) && file.dates[date] != null;
}

export type SealResult =
  | { ok: true; sealed: PlanSealedFile; already: boolean }
  | { ok: false; reason: 'bad_date' | 'too_few_items' | 'not_future' };

/**
 * Pure seal. Already-sealed dates stay as they are, even if items later drop below 2.
 * When `today` is set, today and earlier dates are refused (`not_future`).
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
  if (file.dates[date]) return { ok: true, sealed: file, already: true };
  if (!Number.isInteger(itemCount) || itemCount < MIN_ITEMS_TO_SEAL) {
    return { ok: false, reason: 'too_few_items' };
  }
  const record: PlanSealRecord = { sealedAt: nowIso, itemCount };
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

function earlierRecord(a: PlanSealRecord, b: PlanSealRecord): PlanSealRecord {
  const ta = Date.parse(a.sealedAt);
  const tb = Date.parse(b.sealedAt);
  if (!Number.isFinite(tb)) return a;
  if (!Number.isFinite(ta)) return b;
  return ta <= tb ? a : b;
}

/** Union by date. The earlier seal wins; itemCount is filled from the other side when missing. */
export function mergePlanSealed(local: PlanSealedFile, incoming: PlanSealedFile): PlanSealedFile {
  const dates: Record<string, PlanSealRecord> = {};
  for (const date of new Set([...Object.keys(local.dates), ...Object.keys(incoming.dates)])) {
    const a = local.dates[date];
    const b = incoming.dates[date];
    if (a && b) {
      const winner = earlierRecord(a, b);
      const other = winner === a ? b : a;
      dates[date] = winner.itemCount == null && other.itemCount != null
        ? { sealedAt: winner.sealedAt, itemCount: other.itemCount }
        : { ...winner };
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
 * A new seal pays plan cards from the snapshot, then returns. The permission
 * dialog and the 20:30 reminder run afterwards and do not delay this result.
 * `today` is for tests; production uses the local calendar day.
 */
export async function seal(
  date: string,
  store: PlanAheadStore = defaultStore,
  today = toLocalDateString(new Date()),
): Promise<boolean> {
  const current = await loadPlanSealed(store);
  if (isDateSealed(current, date)) return true;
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
  // not keep the child waiting, and a denial must not undo them.
  const followUp = afterSealForTests ?? (store === defaultStore ? followUpPlanAhead : null);
  if (followUp) {
    void Promise.resolve()
      .then(followUp)
      .catch(error => console.error('내일 준비 알림 동기화 실패:', error));
  }
  return true;
}

function followUpPlanAhead(): Promise<void> {
  return import('../services/planAheadNotification').then(async mod => {
    await mod.promptPlanAheadForPlanning();
    await mod.syncPlanAheadNotifications();
  });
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
