/**
 * AsyncStorage keys and which of them backup / restore / reset touch.
 * Pure (no AsyncStorage import) so backup code and tests can share it.
 *
 * Adding a new local data key (e.g. rewards, dayConfirms, boxes):
 *   1. add it to KEYS,
 *   2. add one entry to BACKUP_JSON_FIELDS (JSON value) - backup, restore and
 *      reset then all pick it up,
 *   3. add the field to AppData and, if it can be missing in old backups, a
 *      default in parseBackupData (backupData.ts).
 */

export const KEYS = {
  APP_VERSION: '@app_version',
  USER_ID: '@user_id',
  ACTIVITIES: '@daily_schedule_activities',
  SCHEDULES: '@daily_schedule_schedules',
  DELETED_DEFAULTS: '@daily_schedule_deleted_defaults',
  NOTIFICATIONS: '@daily_schedule_notifications',
  NOTIFICATIONS_ENABLED: '@settings.notificationsEnabled',
  NOTIFICATION_LEAD_MINUTES: '@settings.notificationLeadMinutes',
  SETTINGS_PIN: '@settings.pin',
  SETTINGS: '@settings',
  LAST_SYNC: '@last_sync',
  MIGRATED: '@migrated',
  SCHEMA_VERSION: '@iharu.schemaVersion',
  /** 'YYYY-MM-DD' of the last day the all-done celebration showed (not backed up). */
  LAST_CELEBRATED_DAY: '@iharu.lastCelebratedDay',
  /** Legacy single promise (v3/v4). Moved into WEEKLY_PROMISES by the v5 step, then null. */
  WEEKLY_PROMISE: '@iharu.weeklyPromise',
  /** All weekly promises (JSON WeeklyPromise[], stable ids). Since schema v5; replaces WEEKLY_PROMISE. */
  WEEKLY_PROMISES: '@iharu.weeklyPromises',
  /** Judged weeks (JSON WeeklyResult[]). Since schema v3. */
  WEEKLY_RESULTS: '@iharu.weeklyResults',
  /** '보상 확장' unlock (JSON RewardExpansion). Since schema v4. Backed up, kept on reset. */
  REWARD_EXPANSION: '@iharu.rewardExpansion',
  /**
   * Per-date "내일 준비 끝" seals.
   * JSON { version: 1, dates: { 'YYYY-MM-DD': { sealedAt, itemCount?, items?, unsealedAt?, resealedAt? } } }.
   * Since schema v6. Backed up; restore merges by date (earlier sealedAt wins).
   */
  PLAN_SEALED: '@iharu.planSealed',
  /** 용돈 rate. JSON { rate: 50|100|200, updatedAt }. Since schema v7. */
  ALLOWANCE_CONFIG: '@iharu.allowanceConfig',
  /**
   * 용돈 장부. JSON AllowanceEntry[]. Since schema v7.
   * Restore unions by id (device line wins on a shared id). Old lines with no
   * id use legacyLedgerId (kind, date, amount, at, item, activity, note, rate).
   */
  ALLOWANCE_LEDGER: '@iharu.allowanceLedger',
  /**
   * Weekly-result local notification. 'true' | 'false'; missing means on.
   * A settings key only — not part of the backup schema (stays out of AppData).
   */
  WEEKLY_RESULT_NOTIFICATION: '@settings.weeklyResultNotification',
  /**
   * Daily 20:30 "내일 준비하기" reminder. 'true' | 'false'; missing means on.
   * This is intent, not the settings switch. The switch is on only when this
   * is on AND the OS notification permission is granted (iOS provisional counts).
   * A denial does not clear it, so a later grant can schedule again.
   * A settings key only — not part of the backup schema.
   */
  PLAN_AHEAD_NOTIFICATION: '@settings.planAheadNotification',
  /**
   * 'true' after the seal-time permission dialog has been answered.
   * Not set if that dialog is still open or the request throws.
   * Schedule passes never ask. Not backed up.
   */
  PLAN_AHEAD_PERMISSION_ASKED: '@settings.planAheadPermissionAsked',
  /** JSON { notified, pending } so one week is not notified twice. Not backed up. */
  WEEKLY_RESULT_NOTIFICATION_STATE: '@iharu.weeklyResultNotificationState',
} as const;

/** JSON-valued AppData fields, their key, and the value used when the key is empty. */
export const BACKUP_JSON_FIELDS = {
  activities: { key: KEYS.ACTIVITIES, empty: [] as unknown[] },
  schedules: { key: KEYS.SCHEDULES, empty: [] as unknown[] },
  deletedDefaultIds: { key: KEYS.DELETED_DEFAULTS, empty: [] as unknown[] },
  notificationSettings: { key: KEYS.NOTIFICATIONS, empty: {} as Record<string, unknown> },
  weeklyPromise: { key: KEYS.WEEKLY_PROMISE, empty: null },
  weeklyPromises: { key: KEYS.WEEKLY_PROMISES, empty: [] as unknown[] },
  weeklyResults: { key: KEYS.WEEKLY_RESULTS, empty: [] as unknown[] },
  planSealed: { key: KEYS.PLAN_SEALED, empty: { version: 1, dates: {} } as { version: 1; dates: Record<string, unknown> } },
  allowanceConfig: { key: KEYS.ALLOWANCE_CONFIG, empty: { rate: 100, updatedAt: '' } as { rate: number; updatedAt: string } },
  allowanceLedger: { key: KEYS.ALLOWANCE_LEDGER, empty: [] as unknown[] },
} as const;

export type BackupJsonField = keyof typeof BACKUP_JSON_FIELDS;

export const BACKUP_JSON_FIELD_NAMES = Object.keys(BACKUP_JSON_FIELDS) as BackupJsonField[];

/** Scalar keys backup reads and restore writes (handled one by one in backupData.ts). */
export const BACKUP_SCALAR_KEYS = [
  KEYS.USER_ID,
  KEYS.NOTIFICATIONS_ENABLED,
  KEYS.NOTIFICATION_LEAD_MINUTES,
  KEYS.SETTINGS_PIN,
  KEYS.SCHEMA_VERSION,
  KEYS.REWARD_EXPANSION,
] as const;

/** Every key backup reads. */
export const BACKUP_READ_KEYS: string[] = [
  ...BACKUP_JSON_FIELD_NAMES.map(f => BACKUP_JSON_FIELDS[f].key),
  ...BACKUP_SCALAR_KEYS,
];

/**
 * Keys "데이터 초기화" removes. USER_ID, APP_VERSION and the paid
 * REWARD_EXPANSION unlock stay. The schema
 * version goes too: an empty store re-runs the (non-destructive) migrations.
 */
export const RESET_KEYS: string[] = [
  ...BACKUP_JSON_FIELD_NAMES.map(f => BACKUP_JSON_FIELDS[f].key),
  KEYS.NOTIFICATIONS_ENABLED,
  KEYS.NOTIFICATION_LEAD_MINUTES,
  KEYS.SETTINGS_PIN,
  KEYS.SETTINGS,
  KEYS.LAST_SYNC,
  KEYS.SCHEMA_VERSION,
  KEYS.LAST_CELEBRATED_DAY,
  KEYS.WEEKLY_RESULT_NOTIFICATION,
  KEYS.WEEKLY_RESULT_NOTIFICATION_STATE,
  KEYS.PLAN_AHEAD_NOTIFICATION,
  KEYS.PLAN_AHEAD_PERMISSION_ASKED,
];
