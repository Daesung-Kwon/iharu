import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BACKUP_READ_KEYS, KEYS, RESET_KEYS } from '../services/storageKeys';
import { toLocalDateString } from './dateUtils';
import { tomorrowKeyFrom } from './planAhead';
import {
  PLAN_AHEAD_COPY,
  PLAN_AHEAD_HORIZON_DAYS,
  PLAN_AHEAD_NOTIFY_HOUR,
  PLAN_AHEAD_NOTIFY_MINUTE,
  planAheadFireAt,
  planAheadIdsToCancel,
  planAheadNotificationId,
  PLAN_AHEAD_SETTINGS_COPY,
  decidePlanAheadPermission,
  effectivePlanAheadToggle,
  normalizeOsNotificationPermission,
  planAheadShowsSettingsLine,
  planAheadToggleAccessibilityLabel,
  planPlanAheadForeground,
  planPlanAheadNotification,
  planPlanAheadToggleOff,
  planPlanAheadToggleOn,
  planPlanAheadToggleOnAfterAsk,
  planPlanAheadToggleTap,
  parsePlanAheadNotificationEnabled,
  type OsNotificationPermission,
  type PlanAheadOsStatus,
  type PlanAheadSwitchPlan,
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
    decidePlanAheadPermission({ status: 'undetermined', canAskAgain: false }, 'enable', false),
    { action: 'request', markPrompted: false },
  );
  assert.deepEqual(
    decidePlanAheadPermission({ status: 'denied', canAskAgain: false }, 'plan', false),
    { action: 'skip', markPrompted: false },
  );
});

const OS_STATUSES: PlanAheadOsStatus[] = ['granted', 'provisional', 'denied', 'undetermined'];

function permission(status: PlanAheadOsStatus, canAskAgain: boolean): OsNotificationPermission {
  return { status, canAskAgain };
}

test('iOS provisional and ephemeral normalize to a grant; a coarse denial does not hide provisional', () => {
  assert.deepEqual(
    normalizeOsNotificationPermission({ status: 'denied', granted: false, canAskAgain: true, ios: 'provisional' }),
    { status: 'provisional', canAskAgain: true },
  );
  assert.deepEqual(
    normalizeOsNotificationPermission({ status: 'provisional', canAskAgain: false }),
    { status: 'provisional', canAskAgain: false },
  );
  assert.deepEqual(
    normalizeOsNotificationPermission({ status: 'granted', granted: true, ios: 'authorized', canAskAgain: false }),
    { status: 'granted', canAskAgain: false },
  );
  assert.deepEqual(
    normalizeOsNotificationPermission({ ios: 'ephemeral', canAskAgain: false }),
    { status: 'granted', canAskAgain: false },
  );
  assert.deepEqual(
    normalizeOsNotificationPermission({ status: 'denied', granted: false, canAskAgain: true }),
    { status: 'denied', canAskAgain: true },
  );
  assert.deepEqual(
    normalizeOsNotificationPermission({ status: 'undetermined', ios: 'undetermined', canAskAgain: true }),
    { status: 'undetermined', canAskAgain: true },
  );
  assert.equal(normalizeOsNotificationPermission({}).canAskAgain, false);
});

test('effective switch is stored intent AND an OS grant; canAskAgain does not change it', () => {
  for (const preference of [true, false]) {
    for (const status of OS_STATUSES) {
      for (const canAskAgain of [true, false]) {
        const perm = permission(status, canAskAgain);
        const granted = status === 'granted' || status === 'provisional';
        assert.equal(
          effectivePlanAheadToggle(preference, perm),
          preference && granted,
          `${preference} ${status} canAskAgain=${canAskAgain}`,
        );
        const settingsLine = preference && status === 'denied' && canAskAgain === false;
        assert.equal(planAheadShowsSettingsLine(preference, perm), settingsLine);
        const label = planAheadToggleAccessibilityLabel(preference, perm);
        if (settingsLine) {
          assert.ok(label.includes(PLAN_AHEAD_SETTINGS_COPY.deniedA11y));
        } else {
          assert.equal(label.includes(PLAN_AHEAD_SETTINGS_COPY.deniedA11y), false);
        }
      }
    }
  }
});

test('settings display follows wanted and the real permission, and a denied tap opens settings', () => {
  const granted = permission('granted', false);
  const provisional = permission('provisional', true);
  assert.equal(effectivePlanAheadToggle(true, granted), true);
  assert.equal(planAheadShowsSettingsLine(true, granted), false);
  assert.equal(effectivePlanAheadToggle(true, provisional), true);
  assert.equal(planAheadShowsSettingsLine(true, provisional), false);

  const askableDenied = permission('denied', true);
  assert.equal(effectivePlanAheadToggle(true, askableDenied), false);
  assert.equal(planAheadShowsSettingsLine(true, askableDenied), false);
  assert.equal(planPlanAheadToggleTap(true, true, askableDenied), 'turn-on');
  assert.equal(planPlanAheadForeground(true, askableDenied).preferenceWrite, 'keep');

  const blocked = permission('denied', false);
  assert.equal(effectivePlanAheadToggle(true, blocked), false);
  assert.equal(planAheadShowsSettingsLine(true, blocked), true);
  assert.equal(planPlanAheadToggleTap(true, true, blocked), 'open-settings');
  assert.equal(planPlanAheadForeground(true, blocked).preferenceWrite, 'keep');

  const undetermined = permission('undetermined', true);
  assert.equal(effectivePlanAheadToggle(true, undetermined), false);
  assert.equal(planAheadShowsSettingsLine(true, undetermined), false);
  assert.equal(planPlanAheadToggleTap(true, true, undetermined), 'turn-on');

  for (const status of OS_STATUSES) {
    for (const canAskAgain of [true, false]) {
      const perm = permission(status, canAskAgain);
      assert.equal(effectivePlanAheadToggle(false, perm), false);
      assert.equal(planAheadShowsSettingsLine(false, perm), false);
      assert.equal(planPlanAheadToggleTap(true, false, perm), 'turn-on');
      assert.equal(planPlanAheadToggleTap(false, true, perm), 'turn-off');
    }
  }

  assert.equal(PLAN_AHEAD_SETTINGS_COPY.deniedLine, '휴대폰 설정에서 알림이 꺼져 있어요');
  assert.equal(PLAN_AHEAD_SETTINGS_COPY.openSettings, '설정 열기');
  assert.equal(PLAN_AHEAD_SETTINGS_COPY.deniedA11y, '휴대폰 설정에서 꺼짐');
  for (const text of Object.values(PLAN_AHEAD_SETTINGS_COPY)) {
    assert.equal(text.includes('\u00B7'), false);
    assert.equal(text.includes('\u2013'), false);
  }
});

interface SwitchWorld {
  preference: boolean;
  permission: OsNotificationPermission;
  scheduled: boolean;
  requests: number;
}

/** Applies a switch plan the way the service does, including one OS dialog. */
function applyPlan(world: SwitchWorld, plan: PlanAheadSwitchPlan, asked?: OsNotificationPermission): PlanAheadSwitchPlan {
  if (plan.request) {
    world.requests += 1;
    if (!asked) throw new Error('expected a permission result after the dialog');
    world.permission = asked;
    return applyPlan(world, planPlanAheadToggleOnAfterAsk(asked));
  }
  if (plan.preferenceWrite === 'on') world.preference = true;
  else if (plan.preferenceWrite === 'off') world.preference = false;
  if (plan.notifications === 'schedule') world.scheduled = true;
  else if (plan.notifications === 'cancel') world.scheduled = false;
  assert.equal(effectivePlanAheadToggle(world.preference, world.permission), plan.show);
  return plan;
}

test('turning the reminder on requests, schedules, or opens settings for each permission', () => {
  for (const status of OS_STATUSES) {
    for (const canAskAgain of [true, false]) {
      const before = permission(status, canAskAgain);
      const enable = decidePlanAheadPermission(before, 'enable', true);
      const plan = planPlanAheadToggleOn(before);
      assert.equal(plan.request, enable.action === 'request', `${status} ${canAskAgain}`);

      const world: SwitchWorld = { preference: false, permission: before, scheduled: true, requests: 0 };
      if (status === 'granted' || status === 'provisional') {
        const done = applyPlan(world, plan);
        assert.equal(world.requests, 0);
        assert.equal(world.preference, true);
        assert.equal(done.show, true);
        assert.equal(world.scheduled, true);
        assert.equal(planAheadShowsSettingsLine(world.preference, world.permission), false);
        continue;
      }
      if (plan.request) {
        const denied = applyPlan(world, plan, permission('denied', false));
        assert.equal(world.requests, 1);
        assert.equal(world.preference, true);
        assert.equal(denied.show, false);
        assert.equal(world.scheduled, false);
        assert.equal(planAheadShowsSettingsLine(world.preference, world.permission), true);
        assert.equal(planPlanAheadToggleTap(true, world.preference, world.permission), 'open-settings');

        const grantedWorld: SwitchWorld = {
          preference: false,
          permission: before,
          scheduled: false,
          requests: 0,
        };
        const granted = applyPlan(grantedWorld, planPlanAheadToggleOn(before), permission('granted', false));
        assert.equal(grantedWorld.requests, 1);
        assert.equal(granted.show, true);
        assert.equal(grantedWorld.preference, true);
        assert.equal(grantedWorld.scheduled, true);
        assert.equal(planAheadShowsSettingsLine(grantedWorld.preference, grantedWorld.permission), false);

        const provisionalWorld: SwitchWorld = {
          preference: false,
          permission: before,
          scheduled: false,
          requests: 0,
        };
        const provisional = applyPlan(
          provisionalWorld,
          planPlanAheadToggleOn(before),
          permission('provisional', true),
        );
        assert.equal(provisionalWorld.requests, 1);
        assert.equal(provisional.show, true);
        assert.equal(provisionalWorld.scheduled, true);
        continue;
      }
      const blocked = applyPlan(world, plan);
      assert.equal(world.requests, 0);
      assert.equal(world.preference, true);
      assert.equal(blocked.show, false);
      assert.equal(world.scheduled, false);
      assert.equal(blocked.preferenceWrite, 'on');
      assert.equal(planAheadShowsSettingsLine(world.preference, world.permission), true);
    }
  }
});

test('undetermined then tap then granted stores wanted and shows the toggle on', () => {
  for (const before of [
    permission('undetermined', true),
    permission('undetermined', false),
    // Android 13+ before the first prompt: denied, but the dialog can still show.
    permission('denied', true),
  ]) {
    assert.equal(effectivePlanAheadToggle(true, before), false);
    assert.equal(planAheadShowsSettingsLine(true, before), false);
    assert.equal(planPlanAheadToggleTap(true, true, before), 'turn-on');
    const opening = planPlanAheadToggleOn(before);
    assert.equal(opening.request, true);
    assert.equal(opening.show, false);
    assert.equal(opening.preferenceWrite, 'keep');
    const world: SwitchWorld = { preference: true, permission: before, scheduled: false, requests: 0 };
    const done = applyPlan(world, opening, permission('granted', false));
    assert.equal(world.requests, 1);
    assert.equal(world.preference, true);
    assert.equal(done.show, true);
    assert.equal(world.scheduled, true);
    assert.equal(planAheadShowsSettingsLine(world.preference, world.permission), false);
    assert.equal(planAheadToggleAccessibilityLabel(world.preference, world.permission).includes('휴대폰 설정에서 꺼짐'), false);
  }
});

test('undetermined then tap then denied stores wanted and shows the denied state', () => {
  const before = permission('undetermined', true);
  assert.equal(planAheadShowsSettingsLine(true, before), false);
  const world: SwitchWorld = { preference: false, permission: before, scheduled: true, requests: 0 };
  const done = applyPlan(world, planPlanAheadToggleOn(before), permission('denied', false));
  assert.equal(world.requests, 1);
  assert.equal(world.preference, true);
  assert.equal(done.show, false);
  assert.equal(world.scheduled, false);
  assert.equal(done.preferenceWrite, 'on');
  assert.equal(planAheadShowsSettingsLine(world.preference, world.permission), true);
  assert.equal(planPlanAheadToggleTap(true, world.preference, world.permission), 'open-settings');
  assert.ok(planAheadToggleAccessibilityLabel(world.preference, world.permission).includes('휴대폰 설정에서 꺼짐'));
  assert.equal(planPlanAheadForeground(world.preference, world.permission).preferenceWrite, 'keep');
  assert.equal(planPlanAheadForeground(world.preference, world.permission).request, false);
});

test('denied with canAskAgain false opens settings and keeps the stored wanted value', () => {
  const denied = permission('denied', false);
  assert.equal(effectivePlanAheadToggle(true, denied), false);
  assert.equal(planAheadShowsSettingsLine(true, denied), true);
  assert.equal(planPlanAheadToggleTap(true, true, denied), 'open-settings');
  assert.ok(planAheadToggleAccessibilityLabel(true, denied).includes('휴대폰 설정에서 꺼짐'));
  const plan = planPlanAheadToggleOn(denied);
  assert.equal(plan.request, false);
  assert.equal(plan.show, false);
  assert.equal(plan.preferenceWrite, 'on');
  assert.equal(plan.notifications, 'cancel');
  const world: SwitchWorld = { preference: true, permission: denied, scheduled: true, requests: 0 };
  applyPlan(world, planPlanAheadForeground(true, denied));
  assert.equal(world.requests, 0);
  assert.equal(world.preference, true);
  assert.equal(world.scheduled, false);
});

test('granted shows the toggle on with no settings line and does not ask', () => {
  for (const perm of [permission('granted', false), permission('granted', true), permission('provisional', true)]) {
    assert.equal(effectivePlanAheadToggle(true, perm), true);
    assert.equal(planAheadShowsSettingsLine(true, perm), false);
    assert.equal(planPlanAheadToggleTap(true, false, perm), 'turn-on');
    const plan = planPlanAheadToggleOn(perm);
    assert.equal(plan.request, false);
    assert.equal(plan.show, true);
    assert.equal(plan.preferenceWrite, 'on');
    assert.equal(plan.notifications, 'schedule');
    const world: SwitchWorld = { preference: false, permission: perm, scheduled: false, requests: 0 };
    const done = applyPlan(world, plan);
    assert.equal(world.requests, 0);
    assert.equal(world.preference, true);
    assert.equal(done.show, true);
    assert.equal(world.scheduled, true);
    assert.equal(planAheadShowsSettingsLine(world.preference, world.permission), false);
  }
});

test('turning the reminder off cancels it and stores intent off without asking', () => {
  const world: SwitchWorld = {
    preference: true,
    permission: permission('granted', false),
    scheduled: true,
    requests: 0,
  };
  const plan = applyPlan(world, planPlanAheadToggleOff());
  assert.equal(world.requests, 0);
  assert.equal(world.preference, false);
  assert.equal(world.scheduled, false);
  assert.equal(plan.show, false);
  assert.equal(planAheadShowsSettingsLine(world.preference, world.permission), false);
  assert.deepEqual(planPlanAheadToggleOff(), {
    request: false,
    show: false,
    preferenceWrite: 'off',
    notifications: 'cancel',
  });
});

test('foreground recheck schedules a grant, cancels a revoke, and never requests', () => {
  for (const preference of [true, false]) {
    for (const status of OS_STATUSES) {
      for (const canAskAgain of [true, false]) {
        for (const alreadyAsked of [true, false]) {
          const perm = permission(status, canAskAgain);
          const sync = decidePlanAheadPermission(perm, 'sync', alreadyAsked);
          assert.notEqual(sync.action, 'request');
          assert.equal(sync.markPrompted, false);
          const plan = planPlanAheadForeground(preference, perm);
          assert.equal(plan.request, false);
          assert.equal(plan.preferenceWrite, 'keep');
          const world: SwitchWorld = {
            preference,
            permission: perm,
            scheduled: true,
            requests: 0,
          };
          applyPlan(world, plan);
          assert.equal(world.requests, 0);
          assert.equal(world.preference, preference);
          const granted = status === 'granted' || status === 'provisional';
          assert.equal(plan.show, preference && granted);
          assert.equal(world.scheduled, preference && granted);
        }
      }
    }
  }

  const granted = planPlanAheadForeground(true, permission('granted', false));
  assert.equal(granted.show, true);
  assert.equal(granted.notifications, 'schedule');
  const provisional = planPlanAheadForeground(true, permission('provisional', true));
  assert.equal(provisional.show, true);
  assert.equal(provisional.notifications, 'schedule');
  const revoked = planPlanAheadForeground(true, permission('denied', false));
  assert.equal(revoked.show, false);
  assert.equal(revoked.notifications, 'cancel');
  assert.equal(revoked.preferenceWrite, 'keep');
  assert.equal(
    decidePlanAheadPermission(permission('provisional', false), 'plan', false).action,
    'schedule',
  );
});

test('settings foreground recheck reads permission and does not request it', () => {
  const screen = readFileSync('src/screens/ProfileScreen.tsx', 'utf8');
  const service = readFileSync('src/services/planAheadNotification.ts', 'utf8');
  const context = readFileSync('src/contexts/ScheduleContext.tsx', 'utf8');

  const today = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
  assert.ok(screen.includes('testID="settings-plan-ahead"'));
  assert.ok(screen.includes('testID="settings-plan-ahead-hint"'));
  assert.ok(screen.includes('testID="settings-plan-ahead-open-settings"'));
  assert.ok(screen.includes('testID="settings-plan-ahead-toggle"'));
  assert.ok(screen.includes('PLAN_AHEAD_SETTINGS_COPY.deniedLine'));
  assert.ok(screen.includes('PLAN_AHEAD_SETTINGS_COPY.openSettings'));
  assert.ok(screen.includes("color: '#1565C0'"));
  assert.ok(screen.includes('minHeight: 44'));
  assert.ok(screen.includes('Linking.openSettings()'));
  assert.ok(screen.includes("planPlanAheadToggleTap(value, snap.preference, snap.permission) === 'open-settings'"));
  assert.ok(screen.includes('key={planAheadOn ? \'plan-ahead-on\' : \'plan-ahead-off\'}'));
  assert.equal(screen.includes('알림 권한이 없어 보내지 못해요'), false);
  assert.equal(today.includes('휴대폰 설정에서 알림이 꺼져 있어요'), false);
  assert.equal(today.includes('settings-plan-ahead'), false);
  assert.ok(screen.includes('turnPlanAheadOn'));
  assert.ok(screen.includes('turnPlanAheadOff'));
  assert.ok(screen.includes('loadPlanAheadToggleState'));

  const toggleAt = screen.indexOf('const handlePlanAheadToggle');
  const toggle = screen.slice(toggleAt, screen.indexOf('const handleLeadMinutes'));
  assert.equal(toggle.includes('Alert.alert'), false);

  const listenerAt = screen.indexOf("AppState.addEventListener('change'");
  const listener = screen.slice(listenerAt, screen.indexOf('sub.remove()', listenerAt));
  assert.match(listener, /next === 'active'/);
  assert.ok(listener.includes('refreshPlanAhead()'));
  assert.equal(listener.includes('requestPermissions'), false);
  assert.equal(listener.includes('turnPlanAheadOn'), false);
  assert.equal(listener.includes('requestOsPermission'), false);

  const refreshAt = screen.indexOf('const refreshPlanAhead');
  const refresh = screen.slice(refreshAt, screen.indexOf('useEffect', refreshAt));
  assert.ok(refresh.includes('loadPlanAheadToggleState'));
  assert.equal(refresh.includes('requestPermissions'), false);

  const loadAt = service.indexOf('export async function loadPlanAheadToggleState');
  const load = service.slice(loadAt, service.indexOf('async function applySwitchPlan'));
  assert.ok(load.includes('readOsPermission'));
  assert.equal(load.includes('requestPermissions'), false);
  assert.equal(load.includes('requestOsPermission'), false);

  const turnAt = service.indexOf('export async function turnPlanAheadOn');
  const turn = service.slice(turnAt, service.indexOf('export async function turnPlanAheadOff'));
  assert.ok(turn.indexOf('if (!plan.request)') < turn.indexOf('requestOsPermission()'));

  const ensureAt = service.indexOf('async function ensurePermission');
  const ensure = service.slice(ensureAt, service.indexOf('async function ensureAndroidChannel'));
  const scheduleAt = ensure.indexOf("decision.action === 'schedule'");
  const skipAt = ensure.indexOf("decision.action === 'skip'");
  const requestAt = ensure.indexOf('requestOsPermission()');
  assert.ok(scheduleAt >= 0 && skipAt > scheduleAt && requestAt > skipAt);
  assert.ok(service.includes("ensurePermission('sync')"));
  assert.ok(service.includes("ensurePermission('plan')"));
  assert.equal(service.includes('requestNotificationPermissions'), false);

  const activeAt = context.indexOf("if (state !== 'active') return;");
  const active = context.slice(activeAt, activeAt + 240);
  assert.ok(active.includes('syncPlanAheadNotifications()'));
  assert.equal(context.includes('requestPermissions'), false);
  assert.equal(context.includes('requestOsPermission'), false);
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

test('a sealed tomorrow skips only that evening, and unsealing before 20:30 restores it', () => {
  const morning = new Date(2026, 11, 5, 9, 0, 0);
  const today = toLocalDateString(morning);
  const tomorrow = tomorrowKeyFrom(today)!;
  const sealed = plan({ now: morning, sealedDates: [tomorrow] });
  assert.ok(sealed.schedule.every(item => item.eveningDate !== today));
  assert.ok(sealed.schedule.length >= 1);
  assert.equal(sealed.schedule[0].eveningDate, tomorrow);
  assert.notEqual(sealed.schedule[0].targetDate, tomorrow);
  const beforeCutoff = new Date(2026, 11, 5, 20, 29, 59);
  const restored = plan({ now: beforeCutoff, sealedDates: [] });
  assert.equal(restored.schedule[0].eveningDate, toLocalDateString(beforeCutoff));
  assert.equal(restored.schedule[0].targetDate, tomorrow);
  const afterCutoff = new Date(2026, 11, 5, 20, 30, 0);
  const late = plan({ now: afterCutoff, sealedDates: [] });
  assert.notEqual(late.schedule[0].eveningDate, today);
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
