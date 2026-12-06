/**
 * Backup JSON shape and pure parse/validate helpers (no AsyncStorage).
 */

import { Activity, Schedule } from '../types';
import { NotificationLeadMinutes } from '../utils/dateUtils';
import { BACKUP_JSON_FIELDS, BACKUP_JSON_FIELD_NAMES, KEYS, type BackupJsonField } from './storageKeys';
import { parseSchemaVersion } from './schema';
import { isRewardExpansion, mergeOnRestore, parseStoredExpansion, RewardExpansion } from '../utils/rewardExpansion';
import {
  distinctActivityIds, emptyPlanSealed, isPlanSealedFile, mergePlanSealed, parsePlanSealed, PlanSealedFile,
} from '../utils/planAhead';
import { openPlanCards } from '../utils/allowancePoints';
import {
  AllowanceConfig, AllowanceEntry, chooseConfig, isAllowanceConfig, isAllowanceEntry,
  mergeLedger, parseAllowanceConfig, parseAllowanceLedger,
} from '../utils/allowanceLedger';
import { isWeeklyPromise, isWeeklyResult, WeeklyPromise, WeeklyResult } from '../utils/weeklyPromise';
import { normalizePromises } from '../utils/weeklyPromises';

export interface AppData {
  version: string;
  userId: string;
  activities: Activity[];
  schedules: Schedule[];
  deletedDefaultIds: string[];
  notificationSettings: Record<string, boolean>;
  notificationsEnabled: boolean;
  notificationLeadMinutes: NotificationLeadMinutes;
  settingsPin: string | null;
  /** Weekly reward promise (missing in old backups → null / []). */
  weeklyPromise?: WeeklyPromise | null;
  /** All weekly promises (v5+). Old backups: lifted from weeklyPromise. */
  weeklyPromises?: WeeklyPromise[];
  weeklyResults?: WeeklyResult[];
  /**
   * Plan-ahead seals (missing in old backups → empty version-1 file).
   * Restore merges with seals already on the device.
   */
  planSealed?: PlanSealedFile;
  /** 용돈 rate (missing in old backups → 100, no updatedAt). */
  allowanceConfig?: AllowanceConfig;
  /** 용돈 lines. Restore unions by id so a payout on either side is kept. */
  allowanceLedger?: AllowanceEntry[];
  /** '보상 확장' unlock (missing in old backups → locked). */
  rewardExpansion?: RewardExpansion;
  lastSync?: string;
  /** Local schema version of the data (missing in old backups → 1). */
  schemaVersion?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function isNotificationSettings(value: unknown): value is Record<string, boolean> {
  if (!isRecord(value)) return false;
  return Object.values(value).every(item => typeof item === 'boolean');
}

function isActivityEntry(value: unknown): boolean {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string';
}

function isScheduleItemEntry(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string';
}

function isScheduleEntry(value: unknown): boolean {
  return isRecord(value)
    && typeof value.date === 'string'
    && Array.isArray(value.items)
    && value.items.every(isScheduleItemEntry);
}

function isLeadMinutes(value: unknown): value is NotificationLeadMinutes {
  return value === 0 || value === 5 || value === 10;
}

function isSettingsPin(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && /^\d{4}$/.test(value));
}

/** True only when every AppData field is present with the right JSON types. */
export function isValidAppData(value: unknown): value is AppData {
  if (!isRecord(value)) return false;
  if (typeof value.version !== 'string' || value.version.length === 0) return false;
  if (typeof value.userId !== 'string') return false;
  if (!Array.isArray(value.activities) || !value.activities.every(isActivityEntry)) return false;
  if (!Array.isArray(value.schedules) || !value.schedules.every(isScheduleEntry)) return false;
  if (!isStringArray(value.deletedDefaultIds)) return false;
  if (!isNotificationSettings(value.notificationSettings)) return false;
  if (typeof value.notificationsEnabled !== 'boolean') return false;
  if (!isLeadMinutes(value.notificationLeadMinutes)) return false;
  if (!isSettingsPin(value.settingsPin)) return false;
  if (value.weeklyPromise !== undefined
    && !(value.weeklyPromise === null || isWeeklyPromise(value.weeklyPromise))) return false;
  if (value.weeklyPromises !== undefined
    && !(Array.isArray(value.weeklyPromises) && value.weeklyPromises.every(isWeeklyPromise)
      && new Set(value.weeklyPromises.map(p => (p as WeeklyPromise).id)).size === value.weeklyPromises.length)) return false;
  if (value.weeklyResults !== undefined
    && !(Array.isArray(value.weeklyResults) && value.weeklyResults.every(isWeeklyResult))) return false;
  if (value.planSealed !== undefined && !isPlanSealedFile(value.planSealed)) return false;
  if (value.allowanceConfig !== undefined && !isAllowanceConfig(value.allowanceConfig)) return false;
  if (value.allowanceLedger !== undefined
    && !(Array.isArray(value.allowanceLedger) && value.allowanceLedger.every(isAllowanceEntry)
      && new Set(value.allowanceLedger.map(entry => entry.id)).size === value.allowanceLedger.length)) return false;
  if (value.rewardExpansion !== undefined && !isRewardExpansion(value.rewardExpansion)) return false;
  if (value.lastSync !== undefined && typeof value.lastSync !== 'string') return false;
  if (value.schemaVersion !== undefined
    && !(typeof value.schemaVersion === 'number' && Number.isInteger(value.schemaVersion) && value.schemaVersion >= 1)) return false;
  return true;
}

/**
 * Parse a backup JSON string or object.
 * Legacy files may omit the newer keys; those default so restore still works.
 */
export function parseBackupData(input: string | unknown): AppData | null {
  let value: unknown = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      return null;
    }
  }
  if (!isRecord(value)) return null;

  // A broken promise rejects the file (never silently drop a reward).
  if (value.weeklyPromise != null && !isWeeklyPromise(value.weeklyPromise)) return null;
  if (value.weeklyPromises !== undefined
    && !(Array.isArray(value.weeklyPromises) && value.weeklyPromises.every(isWeeklyPromise))) return null;
  // A non-object seal map is corrupt. An object is normalized (bad dates dropped).
  if (value.planSealed !== undefined
    && (typeof value.planSealed !== 'object' || value.planSealed === null || Array.isArray(value.planSealed))) {
    return null;
  }
  if (value.allowanceLedger !== undefined && !Array.isArray(value.allowanceLedger)) return null;
  if (value.allowanceConfig !== undefined
    && (typeof value.allowanceConfig !== 'object' || value.allowanceConfig === null || Array.isArray(value.allowanceConfig))) {
    return null;
  }

  const normalized = {
    ...value,
    deletedDefaultIds: value.deletedDefaultIds ?? [],
    notificationSettings: value.notificationSettings ?? {},
    notificationsEnabled: value.notificationsEnabled ?? true,
    notificationLeadMinutes: value.notificationLeadMinutes ?? 5,
    settingsPin: value.settingsPin === undefined ? null : value.settingsPin,
    // Old single promise moves into the list (same id), so results still match.
    weeklyPromise: null,
    weeklyPromises: Array.isArray(value.weeklyPromises)
      ? normalizePromises([...value.weeklyPromises, ...(value.weeklyPromise ? [value.weeklyPromise] : [])])
      : normalizePromises(value.weeklyPromise ?? null),
    weeklyResults: value.weeklyResults ?? [],
    planSealed: parsePlanSealed(value.planSealed),
    allowanceConfig: parseAllowanceConfig(value.allowanceConfig),
    allowanceLedger: parseAllowanceLedger(value.allowanceLedger),
  };
  return isValidAppData(normalized) ? normalized : null;
}

/* ── Storage <-> AppData (pure; storage.ts does the AsyncStorage calls) ─── */

export function parseStoredLeadMinutes(stored: string | null): NotificationLeadMinutes {
  const parsed = stored ? Number(stored) : 5;
  return isLeadMinutes(parsed) ? parsed : 5;
}

export function parseStoredPin(stored: string | null): string | null {
  return stored && /^\d{4}$/.test(stored) ? stored : null;
}

/** Build a backup from raw stored values (key → string | null). */
export function appDataFromStorage(
  values: Record<string, string | null | undefined>,
  opts: { appVersion: string; fallbackUserId: string; nowIso: string },
): AppData {
  const get = (key: string): string | null => values[key] ?? null;
  const json = {} as Record<string, unknown>;
  for (const field of BACKUP_JSON_FIELD_NAMES) {
    const raw = get(BACKUP_JSON_FIELDS[field].key);
    if (field === 'planSealed') {
      json[field] = parsePlanSealed(raw);
      continue;
    }
    if (field === 'allowanceConfig') {
      json[field] = parseAllowanceConfig(raw);
      continue;
    }
    if (field === 'allowanceLedger') {
      json[field] = parseAllowanceLedger(raw);
      continue;
    }
    json[field] = raw ? JSON.parse(raw) : BACKUP_JSON_FIELDS[field].empty;
  }
  const enabled = get(KEYS.NOTIFICATIONS_ENABLED);
  return {
    version: opts.appVersion,
    userId: get(KEYS.USER_ID) || opts.fallbackUserId,
    ...(json as Pick<AppData, 'activities' | 'schedules' | 'deletedDefaultIds' | 'notificationSettings' | 'weeklyPromise' | 'weeklyPromises' | 'weeklyResults' | 'planSealed' | 'allowanceConfig' | 'allowanceLedger'>),
    notificationsEnabled: enabled === null ? true : enabled === 'true',
    notificationLeadMinutes: parseStoredLeadMinutes(get(KEYS.NOTIFICATION_LEAD_MINUTES)),
    settingsPin: parseStoredPin(get(KEYS.SETTINGS_PIN)),
    rewardExpansion: parseStoredExpansion(get(KEYS.REWARD_EXPANSION)),
    schemaVersion: parseSchemaVersion(get(KEYS.SCHEMA_VERSION)),
    lastSync: opts.nowIso,
  };
}

type RestoreSchedule = {
  date: string;
  items: readonly { activityId?: string; activity?: { id?: string } }[];
};

function paidActivityIds(ledger: readonly AllowanceEntry[], date: string): Set<string> {
  const ids = new Set<string>();
  for (const card of openPlanCards(ledger, date)) {
    if (card.activityId) ids.add(card.activityId);
  }
  return ids;
}

function scheduleActivityIds(rows: readonly RestoreSchedule[]): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    for (const id of distinctActivityIds(row.items)) ids.add(id);
  }
  return ids;
}

/**
 * Backup schedules replace the device, except a day the merged seal file
 * still has money on. Reconcile rewrites future plan cards from the schedule
 * it is given. Dropping a paid activity here would make that rewrite take
 * the money back. When the device day still has those activities, that day
 * is kept. Today and earlier are left to the backup: reconcile does not
 * touch their plan cards. `today` empty protects every paid day.
 */
export function mergeSchedulesOnRestore<T extends RestoreSchedule>(
  local: readonly T[],
  incoming: readonly T[],
  seals: PlanSealedFile,
  ledger: readonly AllowanceEntry[],
  today = '',
): T[] {
  const keep = new Set<string>();
  for (const date of Object.keys(seals.dates)) {
    if (today && date <= today) continue;
    const paid = paidActivityIds(ledger, date);
    if (paid.size === 0) continue;
    const incomingIds = scheduleActivityIds(incoming.filter(row => row.date === date));
    const missing = [...paid].filter(id => !incomingIds.has(id));
    if (missing.length === 0) continue;
    const localIds = scheduleActivityIds(local.filter(row => row.date === date));
    if (missing.every(id => localIds.has(id))) keep.add(date);
  }
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const row of incoming) {
    if (!keep.has(row.date)) {
      merged.push(row);
      continue;
    }
    if (seen.has(row.date)) continue;
    seen.add(row.date);
    for (const localRow of local) {
      if (localRow.date === row.date) merged.push(localRow);
    }
  }
  for (const date of keep) {
    if (seen.has(date)) continue;
    for (const localRow of local) {
      if (localRow.date === date) merged.push(localRow);
    }
  }
  return merged;
}

/**
 * What restoring `data` writes. The schema version comes from the backup
 * (old backups → 1) so the migration runner upgrades restored data.
 * The ledger is the union by id. Seals stay a per-date merge. Schedules
 * follow the backup except a future day whose paid activities would vanish.
 */
export function appDataToStorage(
  data: AppData,
  current: {
    rewardExpansion?: RewardExpansion;
    planSealed?: PlanSealedFile;
    allowanceConfig?: AllowanceConfig;
    allowanceLedger?: AllowanceEntry[];
    schedules?: readonly RestoreSchedule[];
    /** Local YYYY-MM-DD. Empty protects every paid sealed day. */
    today?: string;
  } = {},
): { set: [string, string][]; remove: string[] } {
  const mergedSeals = mergePlanSealed(
    current.planSealed ?? emptyPlanSealed(),
    data.planSealed ?? emptyPlanSealed(),
  );
  const chosenLedger = mergeLedger(current.allowanceLedger ?? [], data.allowanceLedger ?? []);
  const chosenConfig = chooseConfig(
    current.allowanceConfig ?? parseAllowanceConfig(null),
    data.allowanceConfig ?? parseAllowanceConfig(null),
  );
  const schedules = mergeSchedulesOnRestore<RestoreSchedule>(
    current.schedules ?? [],
    data.schedules ?? [],
    mergedSeals,
    chosenLedger,
    current.today ?? '',
  );
  const storedValue = (field: BackupJsonField): unknown => {
    if (field === 'planSealed') return mergedSeals;
    if (field === 'allowanceLedger') return chosenLedger;
    if (field === 'allowanceConfig') return chosenConfig;
    if (field === 'schedules') return schedules;
    return data[field] ?? BACKUP_JSON_FIELDS[field].empty;
  };
  const set: [string, string][] = BACKUP_JSON_FIELD_NAMES.map(field => [
    BACKUP_JSON_FIELDS[field].key,
    JSON.stringify(storedValue(field)),
  ]);
  set.push(
    [KEYS.USER_ID, data.userId],
    [KEYS.APP_VERSION, data.version],
    [KEYS.NOTIFICATIONS_ENABLED, data.notificationsEnabled ? 'true' : 'false'],
    [KEYS.NOTIFICATION_LEAD_MINUTES, String(data.notificationLeadMinutes)],
    [KEYS.SCHEMA_VERSION, String(data.schemaVersion ?? 1)],
  );
  // Never take a purchase away; only bring one back.
  const now = current.rewardExpansion ?? parseStoredExpansion(null);
  const merged = mergeOnRestore(now, data.rewardExpansion);
  if (merged !== now) set.push([KEYS.REWARD_EXPANSION, JSON.stringify(merged)]);
  // The settings lock stays on this device. A backup may still carry
  // settingsPin (export reads it), but restore neither writes nor removes
  // @settings.pin. An old lock-off file must not turn the parent lock off.
  const remove: string[] = [];
  return { set, remove };
}
