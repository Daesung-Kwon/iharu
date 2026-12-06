import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidAppData, parseBackupData, appDataFromStorage, appDataToStorage } from './backupData';
import type { PlanAheadStore, PlanSealedFile } from '../utils/planAhead';
import { reconcilePlanSeals } from '../utils/planAhead';
import { balanceOf, type AllowanceEntry } from '../utils/allowanceLedger';
import { decidePinStep } from '../utils/pinFlow';

const validAppData = {
  version: '1.0.0',
  userId: 'user-1',
  activities: [{ id: 'activity-1', name: '숙제' }],
  schedules: [{ id: 'schedule-1', date: '2026-08-20', items: [] }],
  deletedDefaultIds: ['default-0'],
  notificationSettings: { 'item-1': true, 'item-2': false },
  notificationsEnabled: false,
  notificationLeadMinutes: 10,
  settingsPin: '1234',
  lastSync: '2026-08-20T00:00:00.000Z',
};

describe('isValidAppData', () => {
  it('accepts a complete backup object', () => {
    assert.equal(isValidAppData(validAppData), true);
  });

  it('rejects non-objects', () => {
    assert.equal(isValidAppData(null), false);
    assert.equal(isValidAppData('{"version":"1.0.0"}'), false);
    assert.equal(isValidAppData([]), false);
  });

  it('rejects missing required fields', () => {
    const { version: _version, ...noVersion } = validAppData;
    const { userId: _userId, ...noUserId } = validAppData;
    const { activities: _activities, ...noActivities } = validAppData;
    const { schedules: _schedules, ...noSchedules } = validAppData;
    const { deletedDefaultIds: _deleted, ...noDeleted } = validAppData;
    const { notificationSettings: _settings, ...noSettings } = validAppData;
    const { notificationsEnabled: _enabled, ...noEnabled } = validAppData;
    const { notificationLeadMinutes: _lead, ...noLead } = validAppData;
    const { settingsPin: _pin, ...noPin } = validAppData;

    assert.equal(isValidAppData(noVersion), false);
    assert.equal(isValidAppData(noUserId), false);
    assert.equal(isValidAppData(noActivities), false);
    assert.equal(isValidAppData(noSchedules), false);
    assert.equal(isValidAppData(noDeleted), false);
    assert.equal(isValidAppData(noSettings), false);
    assert.equal(isValidAppData(noEnabled), false);
    assert.equal(isValidAppData(noLead), false);
    assert.equal(isValidAppData(noPin), false);
  });

  it('rejects wrong field types', () => {
    assert.equal(isValidAppData({ ...validAppData, version: 1 }), false);
    assert.equal(isValidAppData({ ...validAppData, version: '' }), false);
    assert.equal(isValidAppData({ ...validAppData, userId: 123 }), false);
    assert.equal(isValidAppData({ ...validAppData, activities: {} }), false);
    assert.equal(isValidAppData({ ...validAppData, schedules: 'none' }), false);
    assert.equal(isValidAppData({ ...validAppData, deletedDefaultIds: 'default-0' }), false);
    assert.equal(isValidAppData({ ...validAppData, deletedDefaultIds: [1] }), false);
    assert.equal(isValidAppData({ ...validAppData, notificationSettings: [] }), false);
    assert.equal(isValidAppData({ ...validAppData, notificationSettings: { 'item-1': 'yes' } }), false);
    assert.equal(isValidAppData({ ...validAppData, notificationsEnabled: 'true' }), false);
    assert.equal(isValidAppData({ ...validAppData, lastSync: 123 }), false);
    assert.equal(isValidAppData({ ...validAppData, notificationLeadMinutes: 7 }), false);
    assert.equal(isValidAppData({ ...validAppData, notificationLeadMinutes: '5' }), false);
    assert.equal(isValidAppData({ ...validAppData, settingsPin: '12' }), false);
    assert.equal(isValidAppData({ ...validAppData, settingsPin: 'abcd' }), false);
    assert.equal(isValidAppData({ ...validAppData, settingsPin: 1234 }), false);
  });

  it('accepts a null PIN and 0-minute lead', () => {
    assert.equal(isValidAppData({ ...validAppData, settingsPin: null, notificationLeadMinutes: 0 }), true);
  });

  it('rejects garbage nested activities and schedules', () => {
    assert.equal(isValidAppData({ ...validAppData, activities: [{}] }), false);
    assert.equal(isValidAppData({ ...validAppData, activities: [null] }), false);
    assert.equal(isValidAppData({ ...validAppData, activities: [{ id: 1, name: '숙제' }] }), false);
    assert.equal(isValidAppData({ ...validAppData, activities: [{ name: '숙제' }] }), false);
    assert.equal(isValidAppData({ ...validAppData, schedules: [{}] }), false);
    assert.equal(isValidAppData({ ...validAppData, schedules: [null] }), false);
    assert.equal(isValidAppData({ ...validAppData, schedules: [{ date: '2026-08-20' }] }), false);
    assert.equal(isValidAppData({
      ...validAppData,
      schedules: [{ date: '2026-08-20', items: 'nope' }],
    }), false);
    assert.equal(isValidAppData({
      ...validAppData,
      schedules: [{ date: '2026-08-20', items: [null] }],
    }), false);
  });
});

describe('parseBackupData', () => {
  it('parses a valid JSON string', () => {
    const parsed = parseBackupData(JSON.stringify(validAppData));
    assert.deepEqual(parsed, {
      ...validAppData, weeklyPromise: null, weeklyPromises: [], weeklyResults: [],
      planSealed: { version: 1, dates: {} },
      allowanceConfig: { rate: 100, updatedAt: '' },
      allowanceLedger: [],
    });
  });

  it('parses a valid object', () => {
    const parsed = parseBackupData(validAppData);
    assert.deepEqual(parsed, {
      ...validAppData, weeklyPromise: null, weeklyPromises: [], weeklyResults: [],
      planSealed: { version: 1, dates: {} },
      allowanceConfig: { rate: 100, updatedAt: '' },
      allowanceLedger: [],
    });
  });

  it('returns null for invalid JSON', () => {
    assert.equal(parseBackupData('{not json'), null);
    assert.equal(parseBackupData(''), null);
  });

  it('returns null when required core fields are missing', () => {
    assert.equal(parseBackupData({}), null);
    assert.equal(parseBackupData({ version: '1.0.0' }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      schedules: [],
    }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
    }), null);
  });

  it('returns null for wrong types', () => {
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: '[]',
      schedules: [],
    }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [],
      deletedDefaultIds: {},
    }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [],
      notificationsEnabled: 'false',
    }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [{ id: 'activity-1' }],
      schedules: [],
    }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [{ id: 'schedule-1', date: '2026-08-20', items: [{}] }],
    }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [],
      notificationLeadMinutes: 3,
    }), null);
    assert.equal(parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [],
      settingsPin: '99',
    }), null);
  });

  it('fills defaults for legacy backups that omit newer keys', () => {
    const parsed = parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [],
    });
    assert.deepEqual(parsed, {
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [],
      deletedDefaultIds: [],
      notificationSettings: {},
      notificationsEnabled: true,
      notificationLeadMinutes: 5,
      settingsPin: null,
      weeklyPromise: null,
      weeklyPromises: [],
      weeklyResults: [],
      planSealed: { version: 1, dates: {} },
      allowanceConfig: { rate: 100, updatedAt: '' },
      allowanceLedger: [],
    });
  });

  it('keeps an explicit 0-minute lead and does not treat it as missing', () => {
    const parsed = parseBackupData({
      version: '1.0.0',
      userId: 'user-1',
      activities: [],
      schedules: [],
      notificationLeadMinutes: 0,
      settingsPin: null,
    });
    assert.equal(parsed?.notificationLeadMinutes, 0);
    assert.equal(parsed?.settingsPin, null);
  });
});

import { BACKUP_JSON_FIELDS, BACKUP_READ_KEYS, KEYS, RESET_KEYS } from './storageKeys';

describe('backup key list', () => {
  it('reset removes every backed-up JSON key and the schema version, but keeps the user id', () => {
    for (const { key } of Object.values(BACKUP_JSON_FIELDS)) {
      assert.ok(RESET_KEYS.includes(key), key);
      assert.ok(BACKUP_READ_KEYS.includes(key), key);
    }
    assert.ok(RESET_KEYS.includes(KEYS.SCHEMA_VERSION));
    assert.ok(!RESET_KEYS.includes(KEYS.USER_ID));
  });
});

describe('backup round trip', () => {
  const storedSchedules = [{
    id: 'schedule-2026-10-19', userId: 'u', childProfileId: 'c', date: '2026-10-19', dateKind: 'local',
    createdAt: 'c', updatedAt: 'u',
    items: [{
      id: 'item-1', scheduleId: 'schedule-2026-10-19', activityId: 'a', startTime: '09:00', endTime: '09:30',
      status: 'completed', completedAt: '2026-10-19T00:10:00.000Z', orderIndex: 0, createdAt: 'c', updatedAt: 'u',
    }],
  }];
  const values: Record<string, string> = {
    [KEYS.USER_ID]: 'user-1',
    [KEYS.SCHEDULES]: JSON.stringify(storedSchedules),
    [KEYS.ACTIVITIES]: JSON.stringify([{ id: 'activity-1', name: '숙제' }]),
    [KEYS.NOTIFICATIONS_ENABLED]: 'false',
    [KEYS.NOTIFICATION_LEAD_MINUTES]: '10',
    [KEYS.SETTINGS_PIN]: '1234',
    [KEYS.SCHEMA_VERSION]: '2',
  };
  const opts = { appVersion: '1.0.0', fallbackUserId: 'fallback', nowIso: 'NOW' };

  it('export → JSON file → restore keeps completedAt and every stored value', () => {
    const exported = appDataFromStorage(values, opts);
    const file = JSON.stringify(exported);
    const parsed = parseBackupData(file);
    assert.ok(parsed);
    assert.equal(parsed.schedules[0].items[0].completedAt, '2026-10-19T00:10:00.000Z');
    const { set, remove } = appDataToStorage(parsed);
    const restored = Object.fromEntries(set);
    assert.deepEqual(JSON.parse(restored[KEYS.SCHEDULES]), storedSchedules);
    assert.equal(restored[KEYS.SETTINGS_PIN], undefined);
    assert.equal(remove.includes(KEYS.SETTINGS_PIN), false);
    assert.equal(restored[KEYS.NOTIFICATIONS_ENABLED], 'false');
    assert.equal(restored[KEYS.NOTIFICATION_LEAD_MINUTES], '10');
    assert.equal(restored[KEYS.SCHEMA_VERSION], '2');
    assert.equal(restored[KEYS.USER_ID], 'user-1');
    assert.deepEqual(remove, []);
    // Restore leaves the device PIN in place, so a round trip still sees it.
    assert.deepEqual(appDataFromStorage({ ...restored, [KEYS.SETTINGS_PIN]: '1234' }, opts), exported);
  });

  it('empty store exports defaults like before', () => {
    const exported = appDataFromStorage({}, opts);
    assert.equal(exported.userId, 'fallback');
    assert.deepEqual(exported.schedules, []);
    assert.deepEqual(exported.notificationSettings, {});
    assert.equal(exported.notificationsEnabled, true);
    assert.equal(exported.notificationLeadMinutes, 5);
    assert.equal(exported.settingsPin, null);
    assert.equal(exported.schemaVersion, 1);
  });

  it('an old backup without schemaVersion restores as v1 and does not touch the PIN', () => {
    const parsed = parseBackupData({ ...validAppData, settingsPin: null });
    assert.ok(parsed);
    const { set, remove } = appDataToStorage(parsed);
    assert.equal(Object.fromEntries(set)[KEYS.SCHEMA_VERSION], '1');
    assert.equal(remove.includes(KEYS.SETTINGS_PIN), false);
    assert.equal(Object.fromEntries(set)[KEYS.SETTINGS_PIN], undefined);
  });

  it('a lock-off backup does not turn off a device lock, and the same PIN still unlocks', () => {
    const devicePin = '1234';
    const backup = parseBackupData({ ...validAppData, settingsPin: null });
    assert.ok(backup);
    const device = new Map<string, string>([[KEYS.SETTINGS_PIN, devicePin]]);
    const { set, remove } = appDataToStorage(backup);
    for (const [key, value] of set) device.set(key, value);
    for (const key of remove) device.delete(key);
    assert.equal(device.get(KEYS.SETTINGS_PIN), devicePin);
    assert.equal(set.some(([key]) => key === KEYS.SETTINGS_PIN), false);
    const otherPin = parseBackupData({ ...validAppData, settingsPin: '9999' });
    assert.ok(otherPin);
    const overwritten = appDataToStorage(otherPin);
    assert.equal(overwritten.set.some(([key]) => key === KEYS.SETTINGS_PIN), false);
    assert.equal(overwritten.remove.includes(KEYS.SETTINGS_PIN), false);
    assert.deepEqual(
      decidePinStep({ mode: 'unlock', pin: devicePin, storedPin: device.get(KEYS.SETTINGS_PIN) ?? null, pendingPin: '' }),
      { kind: 'unlocked' },
    );
  });

  it('rejects a bad schemaVersion', () => {
    assert.equal(isValidAppData({ ...validAppData, schemaVersion: 0 }), false);
    assert.equal(isValidAppData({ ...validAppData, schemaVersion: '2' }), false);
    assert.equal(isValidAppData({ ...validAppData, schemaVersion: 2 }), true);
  });
});

describe('weekly promise backup', () => {
  const promise = {
    id: 'promise-1', kind: 'weekly', endsFrom: null, createdAt: 'c', updatedAt: 'u',
    terms: [{ reward: '게임 재화 100', goalPercent: 80, effectiveFrom: '2026-10-12' }],
  };
  const result = {
    id: 'promise-1:2026-10-12', promiseId: 'promise-1', weekStart: '2026-10-12', weekEnd: '2026-10-18',
    reward: '게임 재화 100', goalPercent: 80, doneDays: 4, countedDays: 5, rate: 80, achieved: true,
    judgedAt: 'j', seenAt: null,
  };
  const opts = { appVersion: '1.0.0', fallbackUserId: 'f', nowIso: 'NOW' };

  it('an old single-promise backup restores into the list with the same id', () => {
    const exported = appDataFromStorage({
      [KEYS.WEEKLY_PROMISE]: JSON.stringify(promise),
      [KEYS.WEEKLY_RESULTS]: JSON.stringify([result]),
      [KEYS.SCHEMA_VERSION]: '3',
    }, opts);
    assert.deepEqual(exported.weeklyPromise, promise);
    const parsed = parseBackupData(JSON.stringify(exported));
    assert.ok(parsed);
    const restored = Object.fromEntries(appDataToStorage(parsed).set);
    assert.deepEqual(JSON.parse(restored[KEYS.WEEKLY_PROMISES]), [promise]);
    assert.equal(restored[KEYS.WEEKLY_PROMISE], 'null');
    assert.deepEqual(JSON.parse(restored[KEYS.WEEKLY_RESULTS]), [result]);
  });

  it('round-trips several promises with stable ids', () => {
    const two = { ...promise, id: 'promise-2', terms: [{ reward: '공원 가기', goalPercent: 60, effectiveFrom: '2026-10-19' }] };
    const exported = appDataFromStorage({
      [KEYS.WEEKLY_PROMISES]: JSON.stringify([promise, two]),
      [KEYS.WEEKLY_RESULTS]: JSON.stringify([result]),
      [KEYS.SCHEMA_VERSION]: '5',
    }, opts);
    const parsed = parseBackupData(JSON.stringify(exported));
    assert.ok(parsed);
    const restored = Object.fromEntries(appDataToStorage(parsed).set);
    assert.deepEqual(JSON.parse(restored[KEYS.WEEKLY_PROMISES]).map((p: { id: string }) => p.id), ['promise-1', 'promise-2']);
    assert.deepEqual(appDataFromStorage(restored, opts), exported);
  });

  it('rejects a backup with a broken promise in the list or duplicate ids', () => {
    const base = { version: '1', userId: 'u', activities: [], schedules: [] };
    assert.equal(parseBackupData({ ...base, weeklyPromises: [promise, { id: 'x' }] }), null);
    assert.equal(isValidAppData({ ...parseBackupData(base)!, weeklyPromises: [promise, promise] }), false);
  });

  it('a backup without a promise restores as none, and the keys are reset', () => {
    const restored = Object.fromEntries(appDataToStorage(appDataFromStorage({}, opts)).set);
    assert.equal(restored[KEYS.WEEKLY_PROMISE], 'null');
    assert.equal(restored[KEYS.WEEKLY_RESULTS], '[]');
    assert.ok(RESET_KEYS.includes(KEYS.WEEKLY_PROMISE));
    assert.ok(RESET_KEYS.includes(KEYS.WEEKLY_PROMISES));
    assert.equal(restored[KEYS.WEEKLY_PROMISES], '[]');
    assert.ok(RESET_KEYS.includes(KEYS.WEEKLY_RESULTS));
  });

  it('rejects a broken promise in a backup', () => {
    assert.equal(parseBackupData({ version: '1', userId: 'u', activities: [], schedules: [],
      weeklyPromise: { id: 'x', kind: 'weekly', terms: [{ reward: 'a', goalPercent: 500, effectiveFrom: '2026-10-12' }],
        endsFrom: null, createdAt: 'c', updatedAt: 'u' } }), null);
  });
});

describe('reward expansion backup', () => {
  const base = {
    [KEYS.USER_ID]: 'user-1', [KEYS.SCHEDULES]: '[]', [KEYS.ACTIVITIES]: '[]',
  };
  const opts = { appVersion: '1.0.0', fallbackUserId: 'f', nowIso: 'NOW' };
  const bought = { unlocked: true, source: 'store' as const, productId: 'p', unlockedAt: 'x' };
  const locked = { unlocked: false, source: null, productId: null, unlockedAt: null };
  const flagWrite = (set: [string, string][]) => set.find(([k]) => k === KEYS.REWARD_EXPANSION);

  it('is exported and read back from the file', () => {
    const exported = appDataFromStorage({ ...base, [KEYS.REWARD_EXPANSION]: JSON.stringify(bought) }, opts);
    const parsed = parseBackupData(JSON.stringify(exported))!;
    assert.deepEqual(parsed.rewardExpansion, bought);
    const { set } = appDataToStorage(parsed, { rewardExpansion: locked });
    assert.deepEqual(JSON.parse(flagWrite(set)![1]), bought);
  });

  it('restoring an old or locked backup never removes a purchase', () => {
    const old = parseBackupData(JSON.stringify(appDataFromStorage(base, opts)))!;
    assert.deepEqual(old.rewardExpansion, locked);
    assert.equal(flagWrite(appDataToStorage(old, { rewardExpansion: bought }).set), undefined);
    assert.equal(flagWrite(appDataToStorage(old, { rewardExpansion: locked }).set), undefined);
  });

  it('is backed up but kept on reset', () => {
    assert.ok(BACKUP_READ_KEYS.includes(KEYS.REWARD_EXPANSION));
    assert.ok(!RESET_KEYS.includes(KEYS.REWARD_EXPANSION));
  });

  it('rejects a broken flag in a backup', () => {
    const exported = appDataFromStorage(base, opts);
    assert.equal(isValidAppData({ ...exported, rewardExpansion: { unlocked: 'yes' } }), false);
  });
});

describe('plan sealed backup', () => {
  const opts = { appVersion: '1.0.0', fallbackUserId: 'f', nowIso: 'NOW' };
  const file = (dates: PlanSealedFile['dates']): PlanSealedFile => ({ version: 1, dates });
  const seal = (sealedAt: string, itemCount?: number) => (
    itemCount == null ? { sealedAt } : { sealedAt, itemCount }
  );

  it('round-trips versioned seals and resets with the other JSON keys', () => {
    const stored = file({ '2026-12-06': seal('2026-12-05T11:00:00.000Z', 3) });
    const exported = appDataFromStorage({ [KEYS.PLAN_SEALED]: JSON.stringify(stored) }, opts);
    assert.deepEqual(exported.planSealed, stored);
    const parsed = parseBackupData(JSON.stringify(exported));
    assert.ok(parsed);
    const restored = Object.fromEntries(appDataToStorage(parsed).set);
    assert.deepEqual(JSON.parse(restored[KEYS.PLAN_SEALED]), stored);
    assert.ok(BACKUP_READ_KEYS.includes(KEYS.PLAN_SEALED));
    assert.ok(RESET_KEYS.includes(KEYS.PLAN_SEALED));
    assert.deepEqual(appDataFromStorage({}, opts).planSealed, file({}));
  });

  it('restore merges by date and keeps the earlier seal', () => {
    const backup = file({
      '2026-12-06': seal('2026-12-05T11:00:00.000Z', 2),
      '2026-12-07': seal('2026-12-06T11:00:00.000Z', 4),
    });
    const local = file({
      '2026-12-06': seal('2026-12-04T11:00:00.000Z'),
      '2026-12-08': seal('2026-12-07T11:00:00.000Z', 2),
    });
    const parsed = parseBackupData({ ...validAppData, planSealed: backup });
    assert.ok(parsed);
    const restored = Object.fromEntries(appDataToStorage(parsed, { planSealed: local }).set);
    assert.deepEqual(JSON.parse(restored[KEYS.PLAN_SEALED]), file({
      '2026-12-06': seal('2026-12-04T11:00:00.000Z', 2),
      '2026-12-08': seal('2026-12-07T11:00:00.000Z', 2),
      '2026-12-07': seal('2026-12-06T11:00:00.000Z', 4),
    }));
  });

  it('an old backup without seals does not wipe seals already on the device', () => {
    const local = file({ '2026-12-06': seal('2026-12-05T11:00:00.000Z', 2) });
    const parsed = parseBackupData(validAppData);
    assert.ok(parsed);
    assert.deepEqual(parsed.planSealed, file({}));
    const restored = Object.fromEntries(appDataToStorage(parsed, { planSealed: local }).set);
    assert.deepEqual(JSON.parse(restored[KEYS.PLAN_SEALED]), local);
  });

  it('rejects a non-object seal map and lifts a flat map', () => {
    assert.equal(parseBackupData({ ...validAppData, planSealed: 'nope' }), null);
    assert.equal(parseBackupData({ ...validAppData, planSealed: [] }), null);
    assert.equal(isValidAppData({ ...validAppData, planSealed: { version: 2, dates: {} } }), false);
    const parsed = parseBackupData({
      ...validAppData,
      planSealed: { '2026-12-06': '2026-12-05T11:00:00.000Z', bad: 1 },
    });
    assert.deepEqual(parsed?.planSealed, file({ '2026-12-06': seal('2026-12-05T11:00:00.000Z') }));
  });
});

describe('allowance backup', () => {
  const opts = { appVersion: '1.0.0', fallbackUserId: 'f', nowIso: 'NOW' };
  const line = (id: string, amount = 100) => ({
    id,
    at: '2026-12-05T11:00:00.000Z',
    kind: 'plan_card' as const,
    date: '2026-12-06',
    amount,
    itemId: id,
    activityId: 'act',
    rateSnapshot: 100,
  });

  it('round-trips the rate and the ledger and resets both keys', () => {
    const stored = {
      [KEYS.ALLOWANCE_CONFIG]: JSON.stringify({ rate: 200, updatedAt: '2026-12-02T00:00:00.000Z' }),
      [KEYS.ALLOWANCE_LEDGER]: JSON.stringify([line('a')]),
    };
    const exported = appDataFromStorage(stored, opts);
    assert.deepEqual(exported.allowanceConfig, { rate: 200, updatedAt: '2026-12-02T00:00:00.000Z' });
    const parsed = parseBackupData(JSON.stringify(exported));
    assert.ok(parsed);
    const restored = Object.fromEntries(appDataToStorage(parsed).set);
    assert.deepEqual(JSON.parse(restored[KEYS.ALLOWANCE_LEDGER]), [line('a')]);
    assert.deepEqual(JSON.parse(restored[KEYS.ALLOWANCE_CONFIG]), exported.allowanceConfig);
    assert.ok(BACKUP_READ_KEYS.includes(KEYS.ALLOWANCE_LEDGER));
    assert.ok(BACKUP_READ_KEYS.includes(KEYS.ALLOWANCE_CONFIG));
    assert.ok(RESET_KEYS.includes(KEYS.ALLOWANCE_LEDGER));
    assert.ok(RESET_KEYS.includes(KEYS.ALLOWANCE_CONFIG));
  });

  it('restore unions ledger ids and keeps a payout from either side once', () => {
    const payout = { ...line('payout-1', -100), kind: 'payout' as const, note: '현금', itemId: undefined };
    const local = [line('a'), line('b'), payout];
    const longer = parseBackupData({ ...validAppData, allowanceLedger: [line('a'), line('c'), line('d')] });
    assert.ok(longer);
    const taken = JSON.parse(Object.fromEntries(appDataToStorage(longer, { allowanceLedger: local }).set)[KEYS.ALLOWANCE_LEDGER]);
    assert.deepEqual(taken.map((entry: { id: string }) => entry.id), ['a', 'b', 'payout-1', 'c', 'd']);

    const withPayout = parseBackupData({ ...validAppData, allowanceLedger: [line('a'), line('b'), line('c'), payout] });
    assert.ok(withPayout);
    const fromBackup = JSON.parse(Object.fromEntries(appDataToStorage(withPayout, { allowanceLedger: [line('a'), line('b')] }).set)[KEYS.ALLOWANCE_LEDGER]);
    assert.equal(fromBackup.filter((entry: { id: string }) => entry.id === 'payout-1').length, 1);
    const both = JSON.parse(Object.fromEntries(appDataToStorage(withPayout, { allowanceLedger: local }).set)[KEYS.ALLOWANCE_LEDGER]);
    assert.equal(both.filter((entry: { id: string }) => entry.id === 'payout-1').length, 1);
  });

  it('a paid future day survives restore so reconcile does not take the payout back', async () => {
    const today = '2026-12-05';
    const future = '2026-12-06';
    const past = '2026-12-04';
    const plan = (id: string, activityId: string, date: string): AllowanceEntry => ({
      id: `plan_card:${date}:${id}`,
      at: '2026-12-05T11:00:00.000Z',
      kind: 'plan_card',
      date,
      amount: 100,
      itemId: id,
      activityId,
      rateSnapshot: 100,
    });
    const payout: AllowanceEntry = {
      id: 'payout-1', at: '2026-12-05T12:00:00.000Z', kind: 'payout', date: today,
      amount: -50, note: '현금', rateSnapshot: 100,
    };
    const localLedger = [plan('i1', 'play', future), plan('i2', 'read', future), payout];
    const backupLedger = [
      plan('i1', 'play', future), plan('i2', 'read', future),
      plan('e1', 'music', '2026-12-07'), plan('e2', 'draw', '2026-12-07'), plan('e3', 'cook', '2026-12-07'),
    ];
    const futureItems = [
      { id: 'i1', activityId: 'play', orderIndex: 0 },
      { id: 'i2', activityId: 'read', orderIndex: 1 },
    ];
    const localSchedules = [
      { id: 'past', date: past, items: [{ id: 'old', activityId: 'play', orderIndex: 0 }] },
      { id: 'future', date: future, items: futureItems },
    ];
    const localSeals: PlanSealedFile = {
      version: 1,
      dates: {
        [future]: {
          sealedAt: '2026-12-05T11:00:00.000Z',
          itemCount: 2,
          items: [
            { itemId: 'i1', activityId: 'play' },
            { itemId: 'i2', activityId: 'read' },
          ],
        },
      },
    };
    const backup = parseBackupData({
      ...validAppData,
      schedules: [{ id: 'past-new', date: past, items: [{ id: 'new', activityId: 'read', orderIndex: 0 }] }],
      allowanceLedger: backupLedger,
      planSealed: { version: 1, dates: {} },
    });
    assert.ok(backup);
    const stored = Object.fromEntries(appDataToStorage(backup, {
      schedules: localSchedules,
      planSealed: localSeals,
      allowanceLedger: localLedger,
      today,
    }).set);
    const schedules = JSON.parse(stored[KEYS.SCHEDULES]) as { date: string; items: { id: string }[] }[];
    assert.deepEqual(schedules.find(row => row.date === past)?.items.map(item => item.id), ['new']);
    assert.deepEqual(schedules.find(row => row.date === future)?.items.map(item => item.id), ['i1', 'i2']);
    const ledger = JSON.parse(stored[KEYS.ALLOWANCE_LEDGER]) as AllowanceEntry[];
    assert.equal(ledger.filter(entry => entry.id === 'payout-1').length, 1);
    assert.equal(balanceOf(ledger), 450);
    const memory: PlanAheadStore & { data: Map<string, string> } = {
      data: new Map(Object.entries(stored)),
      getItem: async key => memory.data.get(key) ?? null,
      setItem: async (key, value) => { memory.data.set(key, value); },
    };
    await reconcilePlanSeals(schedules, memory, '2026-12-05T13:00:00.000Z', today);
    const after = JSON.parse(memory.data.get(KEYS.ALLOWANCE_LEDGER) ?? '[]') as AllowanceEntry[];
    assert.equal(after.some(entry => entry.id.includes(':undo')), false);
    assert.equal(after.some(entry => entry.id === 'payout-1'), true);
    assert.equal(balanceOf(after), 450);
  });

  it('an old backup without a ledger does not wipe a longer device ledger', () => {
    const local = [line('a')];
    const parsed = parseBackupData(validAppData);
    assert.ok(parsed);
    assert.deepEqual(parsed.allowanceLedger, []);
    const restored = JSON.parse(Object.fromEntries(appDataToStorage(parsed, { allowanceLedger: local }).set)[KEYS.ALLOWANCE_LEDGER]);
    assert.deepEqual(restored, local);
  });

  it('rejects a non-array ledger, drops a bad line, and coerces a bad rate to 100', () => {
    assert.equal(parseBackupData({ ...validAppData, allowanceLedger: 'nope' }), null);
    assert.equal(isValidAppData({
      ...validAppData,
      allowanceConfig: { rate: 100, updatedAt: '' },
      allowanceLedger: [line('a'), line('a')],
    }), false);
    const parsed = parseBackupData({
      ...validAppData,
      allowanceConfig: { rate: 75, updatedAt: '2026-12-01T00:00:00.000Z' },
      allowanceLedger: [line('a'), { id: 1 }],
    });
    assert.deepEqual(parsed?.allowanceConfig, { rate: 100, updatedAt: '2026-12-01T00:00:00.000Z' });
    assert.deepEqual(parsed?.allowanceLedger, [line('a')]);
  });
});
