import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { PLAN_AHEAD_NOTIFY_HOUR, PLAN_AHEAD_NOTIFY_MINUTE } from './planAheadNotification';
import { emptyPlanSealed, sealDate, unsealDate, type PlanSealedFile } from './planAhead';
import {
  TOMORROW_WIDGET_COLORS,
  TOMORROW_WIDGET_COPY,
  buildTomorrowWidgetSnapshot,
  devPreviewFromUrl,
  devWidgetClockFromLaunch,
  devWidgetPreviewFromLaunch,
  formatPlanAheadClock,
  parseTomorrowWidgetSnapshot,
  planAheadSettingsSubtitle,
  planTomorrowWidgetMirror,
  previewTomorrowWidgetSnapshot,
  serializeTomorrowWidgetSnapshot,
  tomorrowWidgetAppGroupId,
  tomorrowWidgetStatus,
  waitingLine,
  type TomorrowWidgetSnapshot,
} from './tomorrowWidget';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min, 0, 0);

function sealedFile(date: string): PlanSealedFile {
  const result = sealDate(emptyPlanSealed(), date, 2, '2026-12-07T10:00:00.000Z', {
    today: '2026-12-06',
    items: [
      { itemId: 'a', activityId: 'homework' },
      { itemId: 'b', activityId: 'reading' },
    ],
  });
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error('seal');
  return result.sealed;
}

function contrast(foreground: string, background: string): number {
  const channel = (hex: string, shift: number) => {
    const s = ((parseInt(hex.slice(1), 16) >> shift) & 255) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (hex: string) => (
    0.2126 * channel(hex, 16) + 0.7152 * channel(hex, 8) + 0.0722 * channel(hex, 0)
  );
  const a = lum(foreground);
  const b = lum(background);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

function snap(partial: Partial<TomorrowWidgetSnapshot> & Pick<TomorrowWidgetSnapshot, 'sealedDates' | 'reminderEnabled'>): TomorrowWidgetSnapshot {
  return {
    version: 1,
    hasData: true,
    reminderHour: PLAN_AHEAD_NOTIFY_HOUR,
    reminderMinute: PLAN_AHEAD_NOTIFY_MINUTE,
    updatedAt: 0,
    ...partial,
  };
}

describe('tomorrow widget clock', () => {
  it('formats the configured reminder the way the settings row does', () => {
    assert.equal(formatPlanAheadClock(20, 30), '8:30');
    assert.equal(formatPlanAheadClock(0, 0), '12:00');
    assert.equal(formatPlanAheadClock(12, 5), '12:05');
    assert.equal(formatPlanAheadClock(21, 5), '9:05');
    assert.equal(formatPlanAheadClock(9, 5), '9:05');
    assert.equal(formatPlanAheadClock(24, 0), null);
    assert.equal(formatPlanAheadClock(20, 60), null);
    assert.equal(planAheadSettingsSubtitle(20, 30), '매일 저녁 8:30');
    assert.equal(planAheadSettingsSubtitle(21, 15), '매일 저녁 9:15');
    assert.equal(planAheadSettingsSubtitle(8, 30), '매일 8:30');
    assert.equal(waitingLine('8:30'), '아직이에요, 8:30');
    assert.equal(waitingLine('8:30').includes('\u00B7'), false);
  });
});

describe('tomorrow widget status', () => {
  const evening = at(2026, 12, 7, 21, 0);
  const sealed = snap({ sealedDates: ['2026-12-08'], reminderEnabled: true });

  it('shows the sealed line when tomorrow is sealed', () => {
    const status = tomorrowWidgetStatus(sealed, evening);
    assert.equal(status.state, 'sealed');
    assert.equal(status.line, '내일 준비 끝 ✓');
    assert.equal(status.refreshAt.getTime(), at(2026, 12, 8).getTime());
  });

  it('shows the reminder time when tomorrow is open and the reminder is on', () => {
    const status = tomorrowWidgetStatus(snap({ sealedDates: [], reminderEnabled: true }), evening);
    assert.equal(status.state, 'reminder');
    assert.equal(status.line, '아직이에요, 8:30');
  });

  it('uses the snapshot clock, not a hardcoded 8:30', () => {
    const status = tomorrowWidgetStatus(snap({
      sealedDates: [],
      reminderEnabled: true,
      reminderHour: 21,
      reminderMinute: 5,
    }), evening);
    assert.equal(status.line, '아직이에요, 9:05');
  });

  it('omits the time when the reminder is off', () => {
    const status = tomorrowWidgetStatus(snap({ sealedDates: [], reminderEnabled: false }), evening);
    assert.equal(status.state, 'open');
    assert.equal(status.line, '아직이에요');
  });

  it('omits a bogus time when the clock is not a real hour', () => {
    const status = tomorrowWidgetStatus(snap({
      sealedDates: [],
      reminderEnabled: true,
      reminderHour: 99,
      reminderMinute: 0,
    }), evening);
    assert.equal(status.line, '아직이에요');
  });

  it('stays on the neutral line when there is no snapshot', () => {
    for (const missing of [null, undefined]) {
      const status = tomorrowWidgetStatus(missing, evening);
      assert.equal(status.state, 'empty');
      assert.equal(status.line, TOMORROW_WIDGET_COPY.empty);
      assert.notEqual(status.line, '');
    }
    const unread = tomorrowWidgetStatus(snap({ sealedDates: ['2026-12-08'], reminderEnabled: true, hasData: false }), evening);
    assert.equal(unread.state, 'empty');
    assert.equal(unread.line, '내일 준비를 시작해요');
  });

  it('drops yesterday’s seal at local midnight', () => {
    const before = tomorrowWidgetStatus(sealed, at(2026, 12, 7, 23, 59));
    assert.equal(before.state, 'sealed');
    assert.equal(before.line, '내일 준비 끝 ✓');

    const after = tomorrowWidgetStatus(sealed, at(2026, 12, 8, 0, 1));
    assert.equal(after.state, 'reminder');
    assert.equal(after.line, '아직이에요, 8:30');
    assert.equal(after.refreshAt.getTime(), at(2026, 12, 9).getTime());

    const off = tomorrowWidgetStatus(
      snap({ sealedDates: ['2026-12-08'], reminderEnabled: false }),
      at(2026, 12, 8, 0, 1),
    );
    assert.equal(off.line, '아직이에요');
  });

  it('keeps a seal that is still tomorrow after midnight', () => {
    const status = tomorrowWidgetStatus(
      snap({ sealedDates: ['2026-12-08', '2026-12-09'], reminderEnabled: false }),
      at(2026, 12, 8, 0, 1),
    );
    assert.equal(status.state, 'sealed');
  });

  it('never uses a middle dot in a status line', () => {
    const lines = [
      TOMORROW_WIDGET_COPY.sealed,
      TOMORROW_WIDGET_COPY.waiting,
      TOMORROW_WIDGET_COPY.empty,
      tomorrowWidgetStatus(sealed, evening).line,
      tomorrowWidgetStatus(snap({ sealedDates: [], reminderEnabled: true }), evening).line,
      tomorrowWidgetStatus(null, evening).line,
    ];
    for (const line of lines) assert.equal(line.includes('\u00B7'), false, line);
  });
});

describe('tomorrow widget snapshot', () => {
  it('mirrors sealed dates and the configured clock', () => {
    const file = sealedFile('2026-12-08');
    const built = buildTomorrowWidgetSnapshot({
      seals: file,
      reminderEnabled: true,
      now: at(2026, 12, 7, 12),
    });
    assert.deepEqual(built.sealedDates, ['2026-12-08']);
    assert.equal(built.reminderHour, 20);
    assert.equal(built.reminderMinute, 30);
    assert.equal(built.hasData, true);
    const parsed = parseTomorrowWidgetSnapshot(serializeTomorrowWidgetSnapshot(built));
    assert.deepEqual(parsed?.sealedDates, ['2026-12-08']);
    assert.equal(tomorrowWidgetStatus(parsed, at(2026, 12, 7, 21)).line, '내일 준비 끝 ✓');
  });

  it('treats an unsealed date as open', () => {
    const sealed = sealedFile('2026-12-08');
    const opened = unsealDate(sealed, '2026-12-08', '2026-12-07T18:00:00.000Z');
    const built = buildTomorrowWidgetSnapshot({ seals: opened, reminderEnabled: false });
    assert.deepEqual(built.sealedDates, []);
    assert.equal(tomorrowWidgetStatus(built, at(2026, 12, 7, 21)).line, '아직이에요');
  });

  it('rejects a snapshot the widget should not trust', () => {
    assert.equal(parseTomorrowWidgetSnapshot(null), null);
    assert.equal(parseTomorrowWidgetSnapshot(''), null);
    assert.equal(parseTomorrowWidgetSnapshot('{'), null);
    assert.equal(parseTomorrowWidgetSnapshot('{"version":2,"hasData":true,"sealedDates":[],"reminderEnabled":true,"reminderHour":20,"reminderMinute":30}'), null);
    assert.equal(tomorrowWidgetStatus(parseTomorrowWidgetSnapshot('nope'), at(2026, 12, 7)).line, '내일 준비를 시작해요');
  });

  it('derives the App Group id from the bundle id', () => {
    assert.equal(tomorrowWidgetAppGroupId('com.dailyschedule.app'), 'group.com.dailyschedule.app.widget');
  });

  it('keeps text contrast at 4.5:1 in both schemes', () => {
    assert.ok(contrast(TOMORROW_WIDGET_COLORS.light.text, TOMORROW_WIDGET_COLORS.light.background) >= 4.5);
    assert.ok(contrast(TOMORROW_WIDGET_COLORS.dark.text, TOMORROW_WIDGET_COLORS.dark.background) >= 4.5);
  });
});

describe('tomorrow widget mirror triggers', () => {
  const base = {
    sealedDates: [] as string[],
    reminderEnabled: true,
    reminderHour: 20,
    reminderMinute: 30,
  };

  it('writes on the first read', () => {
    const plan = planTomorrowWidgetMirror({ previous: null, next: base });
    assert.equal(plan.write, true);
    assert.deepEqual(plan.reasons, ['launch']);
  });

  it('writes when a date becomes sealed', () => {
    const plan = planTomorrowWidgetMirror({
      previous: base,
      next: { ...base, sealedDates: ['2026-12-08'] },
    });
    assert.equal(plan.write, true);
    assert.deepEqual(plan.reasons, ['seal']);
  });

  it('writes when a date is unsealed', () => {
    const plan = planTomorrowWidgetMirror({
      previous: { ...base, sealedDates: ['2026-12-08'] },
      next: base,
    });
    assert.equal(plan.write, true);
    assert.deepEqual(plan.reasons, ['unseal']);
  });

  it('writes on restore and reset even when the snapshot matches', () => {
    const restored = planTomorrowWidgetMirror({ previous: base, next: base, restored: true });
    assert.equal(restored.write, true);
    assert.ok(restored.reasons.includes('restore'));
    const reset = planTomorrowWidgetMirror({
      previous: { ...base, sealedDates: ['2026-12-08'] },
      next: base,
      reset: true,
    });
    assert.equal(reset.write, true);
    assert.ok(reset.reasons.includes('reset'));
    assert.ok(reset.reasons.includes('unseal'));
  });

  it('writes when the reminder toggle changes', () => {
    const plan = planTomorrowWidgetMirror({
      previous: base,
      next: { ...base, reminderEnabled: false },
    });
    assert.deepEqual(plan.reasons, ['reminder-toggle']);
  });

  it('writes when the reminder time changes', () => {
    const plan = planTomorrowWidgetMirror({
      previous: base,
      next: { ...base, reminderHour: 21, reminderMinute: 15 },
    });
    assert.equal(plan.write, true);
    assert.deepEqual(plan.reasons, ['reminder-time']);
  });

  it('does not write when nothing that the widget shows has changed', () => {
    const plan = planTomorrowWidgetMirror({
      previous: { ...base, sealedDates: ['2026-12-08'] },
      next: { ...base, sealedDates: ['2026-12-08'] },
    });
    assert.equal(plan.write, false);
    assert.deepEqual(plan.reasons, []);
  });
});

describe('dev widget preview', () => {
  it('maps launch args onto the four states', () => {
    assert.equal(devWidgetPreviewFromLaunch('sealed'), 'sealed');
    assert.equal(devWidgetPreviewFromLaunch(' reminder '), 'reminder');
    assert.equal(devWidgetPreviewFromLaunch('off'), 'off');
    assert.equal(devWidgetPreviewFromLaunch('empty'), 'empty');
    assert.equal(devWidgetPreviewFromLaunch('nope'), null);
    assert.deepEqual(devWidgetClockFromLaunch('20:30'), { hour: 20, minute: 30 });
    assert.deepEqual(devWidgetClockFromLaunch('21:05'), { hour: 21, minute: 5 });
    assert.equal(devWidgetClockFromLaunch('8:30pm'), null);
    const now = at(2026, 12, 7, 21);
    assert.equal(tomorrowWidgetStatus(previewTomorrowWidgetSnapshot('sealed', now), now).line, '내일 준비 끝 ✓');
    assert.equal(tomorrowWidgetStatus(previewTomorrowWidgetSnapshot('reminder', now, { hour: 21, minute: 5 }), now).line, '아직이에요, 9:05');
    assert.equal(tomorrowWidgetStatus(previewTomorrowWidgetSnapshot('off', now), now).line, '아직이에요');
    assert.equal(tomorrowWidgetStatus(previewTomorrowWidgetSnapshot('empty', now), now).line, '내일 준비를 시작해요');
  });

  it('reads a preview query without treating it as production data', () => {
    assert.deepEqual(devPreviewFromUrl('iharu://tomorrow?preview=off'), { kind: 'off', clock: null });
    assert.deepEqual(devPreviewFromUrl('iharu://tomorrow?preview=reminder&time=21:15'), {
      kind: 'reminder',
      clock: { hour: 21, minute: 15 },
    });
    assert.equal(devPreviewFromUrl('iharu://tomorrow'), null);
    assert.equal(devPreviewFromUrl('iharu://plan?preview=sealed'), null);
  });
});

describe('tomorrow widget wiring', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  it('publishes on seal, unseal, restore, reset, and reminder sync', () => {
    const planAhead = read('src/utils/planAhead.ts');
    assert.ok(planAhead.includes('syncTomorrowWidget'));
    assert.ok(planAhead.includes('store === defaultStore'));
    const storage = read('src/services/storage.ts');
    assert.ok(storage.includes('syncTomorrowWidget'));
    assert.ok(storage.includes('publishTomorrowWidget({ restored: true })'));
    assert.ok(storage.includes('publishTomorrowWidget({ reset: true })'));
    const notifications = read('src/services/planAheadNotification.ts');
    assert.ok(notifications.includes('syncTomorrowWidget'));
  });

  it('keeps the native copy and the midnight reload on both platforms', () => {
    const swift = read('widgets/tomorrow/ios/TomorrowWidget.swift');
    const kotlin = read('widgets/tomorrow/android/TomorrowWidgetProvider.kt');
    const plugin = read('plugins/withTomorrowWidget.js');
    for (const source of [swift, kotlin]) {
      assert.ok(source.includes('내일 준비 끝 ✓'));
      assert.ok(source.includes('아직이에요, '));
      assert.ok(source.includes('아직이에요'));
      assert.ok(source.includes('내일 준비를 시작해요'));
      assert.equal(source.includes('\u00B7'), false);
      assert.ok(source.includes('iharu://tomorrow'));
    }
    assert.match(swift, /nextMidnight|startOfDay/);
    assert.match(kotlin, /HOUR_OF_DAY, 0/);
    assert.match(plugin, /group\.\$\{bundleId\}\.widget/);
    assert.ok(plugin.includes('accessoryRectangular'));
    assert.ok(read('app.config.js').includes('./plugins/withTomorrowWidget'));
    assert.ok(read('src/screens/ProfileScreen.tsx').includes('planAheadSettingsSubtitle'));
  });
});
