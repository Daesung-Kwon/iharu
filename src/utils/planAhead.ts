/**
 * "내일 준비 끝" — a date is sealed once it was planned ahead.
 *
 * Storage `@iharu.planSealed` (schema v6), always written as:
 *   { version: 1, dates: { "YYYY-MM-DD": { sealedAt, itemCount? } } }
 * `sealedAt` is an ISO timestamp. `itemCount` is how many schedule items
 * the date had when it was sealed (so a later points ledger can score
 * "planned cards" without reconstructing a schedule that has since changed).
 *
 * A date with fewer than 2 schedule items cannot be sealed. Sealing again
 * does not move `sealedAt`. Restore merges by date; the earlier seal wins.
 *
 * UI/UX calls the storage-backed functions (optional store is for tests):
 *   isSealed(date) -> Promise<boolean>
 *   seal(date)     -> Promise<boolean>   true when the date is sealed afterward
 *   topActivities(n) -> Promise<Activity[]>
 * Pure helpers below stay free of AsyncStorage.
 *
 * `@iharu.pointsLedger` is not stored. See `PointsLedger` (type stub only).
 */
import type { Activity } from '../types';
import { DEFAULT_ACTIVITIES } from '../constants/defaultActivities';
import { KEYS } from '../services/storageKeys';
import { orderByUsage } from './activityPicker';

export const PLAN_SEALED_VERSION = 1;
/** A date needs at least this many schedule items before it can be sealed. */
export const MIN_ITEMS_TO_SEAL = 2;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Stable stamp for catalog defaults. Ids match ActivityContext (`default-0`…). */
const CATALOG_STAMP = '1970-01-01T00:00:00.000Z';

export interface PlanSealRecord {
  /** ISO timestamp when the date was sealed. */
  sealedAt: string;
  /** Schedule items on that date at seal time. Omitted only if unknown. */
  itemCount?: number;
}

export interface PlanSealedFile {
  version: typeof PLAN_SEALED_VERSION;
  dates: Record<string, PlanSealRecord>;
}

/**
 * Type stub only. Nothing reads or writes `@iharu.pointsLedger`.
 * A later points design adds that key beside `@iharu.planSealed`
 * (entries: date, reason, amount) without migrating seals.
 */
export interface PointsLedgerEntry {
  /** Local YYYY-MM-DD the points apply to. */
  date: string;
  /** Why the points moved, e.g. a planned card or an achievement. */
  reason: string;
  /** Signed points. */
  amount: number;
}

export interface PointsLedger {
  version: 1;
  entries: PointsLedgerEntry[];
}

export interface PlanAheadStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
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

function readRecord(value: unknown): PlanSealRecord | null {
  if (typeof value === 'string') return isIsoTimestamp(value) ? { sealedAt: value } : null;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (!isIsoTimestamp(row.sealedAt)) return null;
  const record: PlanSealRecord = { sealedAt: row.sealedAt };
  if (typeof row.itemCount === 'number' && Number.isInteger(row.itemCount) && row.itemCount >= 0) {
    record.itemCount = row.itemCount;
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
  const allowed = new Set(record.itemCount == null ? ['sealedAt'] : ['sealedAt', 'itemCount']);
  return keys.length === allowed.size && keys.every(key => allowed.has(key));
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
  | { ok: false; reason: 'bad_date' | 'too_few_items' };

/** Pure seal. Already-sealed dates stay as they are, even if items later drop below 2. */
export function sealDate(
  file: PlanSealedFile,
  date: string,
  itemCount: number,
  nowIso: string,
): SealResult {
  if (!isLocalDateKey(date)) return { ok: false, reason: 'bad_date' };
  if (file.dates[date]) return { ok: true, sealed: file, already: true };
  if (!Number.isInteger(itemCount) || itemCount < MIN_ITEMS_TO_SEAL) {
    return { ok: false, reason: 'too_few_items' };
  }
  return {
    ok: true,
    already: false,
    sealed: {
      version: PLAN_SEALED_VERSION,
      dates: { ...file.dates, [date]: { sealedAt: nowIso, itemCount } },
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
 * Seal `date` when it has at least 2 schedule items.
 * Returns true if the date is sealed afterward (including when it already was).
 * A new seal also refreshes the 20:30 reminder so a sealed tomorrow is not pinged.
 */
export async function seal(date: string, store: PlanAheadStore = defaultStore): Promise<boolean> {
  const current = await loadPlanSealed(store);
  if (isDateSealed(current, date)) return true;
  const itemCount = scheduleItemCount(await store.getItem(KEYS.SCHEDULES), date);
  const result = sealDate(current, date, itemCount, new Date().toISOString());
  if (!result.ok) return false;
  await store.setItem(KEYS.PLAN_SEALED, JSON.stringify(result.sealed));
  if (store === defaultStore) {
    void import('../services/planAheadNotification')
      .then(mod => mod.syncPlanAheadNotifications())
      .catch(error => console.error('내일 준비 알림 동기화 실패:', error));
  }
  return true;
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
