import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_READ_KEYS, KEYS, RESET_KEYS } from '../services/storageKeys';
import {
  PLAN_AHEAD_COPY,
  PLAN_AHEAD_HORIZON_DAYS,
  PLAN_AHEAD_NOTIFY_HOUR,
  PLAN_AHEAD_NOTIFY_MINUTE,
  planAheadFireAt,
  planAheadIdsToCancel,
  planAheadNotificationId,
  decidePlanAheadPermission,
  planPlanAheadNotification,
  parsePlanAheadNotificationEnabled,
} from './planAheadNotification';

const afternoon = new Date(2026, 11, 5, 15, 0, 0, 0);

function plan(over: Partial<Parameters<typeof planPlanAheadNotification>[0]> = {}) {
  return planPlanAheadNotification({
    enabled: true,
    sealedDates: [],
    now: afternoon,
    ...over,
  });
}

test('내일 준비하기 defaults to on and is not part of the backup', () => {
  assert.equal(parsePlanAheadNotificationEnabled(null), true);
  assert.equal(parsePlanAheadNotificationEnabled(undefined), true);
  assert.equal(parsePlanAheadNotificationEnabled('true'), true);
  assert.equal(parsePlanAheadNotificationEnabled(''), true);
  assert.equal(parsePlanAheadNotificationEnabled('false'), false);
  assert.ok(RESET_KEYS.includes(KEYS.PLAN_AHEAD_NOTIFICATION));
  assert.ok(!BACKUP_READ_KEYS.includes(KEYS.PLAN_AHEAD_NOTIFICATION));
  assert.ok(RESET_KEYS.includes(KEYS.PLAN_AHEAD_PERMISSION_ASKED));
  assert.ok(!BACKUP_READ_KEYS.includes(KEYS.PLAN_AHEAD_PERMISSION_ASKED));
});

test('permission: granted schedules, a hard denial never asks', () => {
  assert.deepEqual(
    decidePlanAheadPermission({ status: 'granted', canAskAgain: false }, 'sync', false),
    { action: 'schedule', markPrompted: false },
  );
  assert.deepEqual(
    decidePlanAheadPermission({ status: 'granted', canAskAgain: true }, 'enable', true),
    { action: 'schedule', markPrompted: false },
  );
  assert.deepEqual(
    decidePlanAheadPermission({ status: 'denied', canAskAgain: false }, 'sync', false),
    { action: 'skip', markPrompted: false },
  );
  assert.deepEqual(
    decidePlanAheadPermission({ status: 'denied', canAskAgain: false }, 'enable', false),
    { action: 'skip', markPrompted: false },
  );
});

test('permission: a schedule pass never asks, even when the dialog is still available', () => {
  const askableDenied = { status: 'denied' as const, canAskAgain: true };
  const undetermined = { status: 'undetermined' as const, canAskAgain: true };
  assert.deepEqual(decidePlanAheadPermission(askableDenied, 'sync', false), { action: 'skip', markPrompted: false });
  assert.deepEqual(decidePlanAheadPermission(askableDenied, 'sync', true), { action: 'skip', markPrompted: false });
  assert.deepEqual(decidePlanAheadPermission(undetermined, 'sync', false), { action: 'skip', markPrompted: false });
  assert.deepEqual(
    decidePlanAheadPermission({ status: 'granted', canAskAgain: false }, 'sync', false),
    { action: 'schedule', markPrompted: false },
  );
});

test('permission: the first future seal asks once; the switch asks again while still allowed', () => {
  const askable = { status: 'denied' as const, canAskAgain: true };
  const undetermined = { status: 'undetermined' as const, canAskAgain: true };
  assert.deepEqual(decidePlanAheadPermission(askable, 'plan', false), { action: 'request', markPrompted: true });
  assert.deepEqual(decidePlanAheadPermission(undetermined, 'plan', false), { action: 'request', markPrompted: true });
  assert.deepEqual(decidePlanAheadPermission(askable, 'plan', true), { action: 'skip', markPrompted: false });
  assert.deepEqual(decidePlanAheadPermission(askable, 'enable', true), { action: 'request', markPrompted: false });
  assert.deepEqual(decidePlanAheadPermission(undetermined, 'enable', true), { action: 'request', markPrompted: false });
  assert.deepEqual(
    decidePlanAheadPermission({ status: 'denied', canAskAgain: false }, 'plan', false),
    { action: 'skip', markPrompted: false },
  );
});

test('schedules 20:30 local for the next evenings, asking to plan the next day', () => {
  const next = plan();
  assert.equal(next.schedule.length, PLAN_AHEAD_HORIZON_DAYS);
  const first = next.schedule[0];
  assert.equal(first.id, planAheadNotificationId('2026-12-05'));
  assert.equal(first.eveningDate, '2026-12-05');
  assert.equal(first.targetDate, '2026-12-06');
  assert.equal(first.title, PLAN_AHEAD_COPY.title);
  assert.equal(first.title, '내일 준비하기');
  assert.equal(first.body, '내일 뭐 할래? 1분이면 돼요');
  assert.equal(first.fireAt.getHours(), PLAN_AHEAD_NOTIFY_HOUR);
  assert.equal(first.fireAt.getMinutes(), PLAN_AHEAD_NOTIFY_MINUTE);
  assert.equal(first.fireAt.getSeconds(), 0);
  assert.equal(first.fireAt.getFullYear(), 2026);
  assert.equal(first.fireAt.getMonth(), 11);
  assert.equal(first.fireAt.getDate(), 5);
  assert.equal(planAheadFireAt('2026-12-05').getTime(), first.fireAt.getTime());
  const last = next.schedule[next.schedule.length - 1];
  assert.equal(last.eveningDate, '2026-12-11');
  assert.equal(last.targetDate, '2026-12-12');
});

test('a sealed tomorrow skips that evening only', () => {
  const next = plan({ sealedDates: ['2026-12-06'] });
  assert.ok(next.schedule.every(item => item.targetDate !== '2026-12-06'));
  assert.ok(next.schedule.every(item => item.eveningDate !== '2026-12-05'));
  assert.equal(next.schedule[0].eveningDate, '2026-12-06');
  assert.equal(next.schedule[0].targetDate, '2026-12-07');
  assert.equal(next.schedule.length, PLAN_AHEAD_HORIZON_DAYS - 1);
  assert.equal(plan({ sealedDates: ['2026-12-06'], horizonDays: 1 }).schedule.length, 0);
});

test('after 20:30 the next reminder is tomorrow evening; just before still uses today', () => {
  const at = plan({ now: new Date(2026, 11, 5, 20, 30, 0, 0) });
  assert.equal(at.schedule[0].eveningDate, '2026-12-06');
  assert.equal(at.schedule[0].fireAt.getDate(), 6);
  assert.equal(at.schedule[0].fireAt.getHours(), 20);
  const before = plan({ now: new Date(2026, 11, 5, 20, 29, 59, 0) });
  assert.equal(before.schedule[0].eveningDate, '2026-12-05');
});

test('turning the reminder off schedules nothing', () => {
  assert.deepEqual(plan({ enabled: false }).schedule, []);
});

test('cancel list drops plan-ahead ids that are no longer wanted and leaves other notifications', () => {
  assert.deepEqual(planAheadIdsToCancel(
    ['plan-ahead:2026-12-05', 'plan-ahead:2026-12-06', 'activity-1', 'weekly-result:2026-12-01'],
    ['plan-ahead:2026-12-06'],
  ), ['plan-ahead:2026-12-05']);
});
