import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SealButtonColors, SoftPopColors } from '../constants/theme';
import { MAX_COUNTING_CARDS } from './allowancePoints';
import {
  PLAN_DATE_CHANGED_TOAST_MS,
  REWARD_COPY,
  sealedReadSummary,
  showCountingCapHelper,
  showTodayAllowanceRow,
  showTomorrowLink,
  tomorrowPrepSurface,
  tomorrowSheetBody,
} from './tomorrowPlan';
import {
  claimDateToastShow,
  PLAN_DATE_CHANGED_TOAST,
  requestPlanDateChangedToast,
  resetPlanDateToastForTests,
  sealFailureSuppressedByDateChange,
  subscribePlanDateChangedToast,
} from './planDateToast';
import { parseUiPreviewParams, resetUiPreviewForTests } from './uiPreview';

const at = (hour: number, minute = 0) => new Date(2026, 11, 7, hour, minute);
const done = (status: string) => ({ status });

function contrastRatio(foreground: string, background: string): number {
  const channel = (hex: string, shift: number) => {
    const value = parseInt(hex.slice(1), 16) >> shift & 255;
    const unit = value / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string) => (
    0.2126 * channel(hex, 16) + 0.7152 * channel(hex, 8) + 0.0722 * channel(hex, 0)
  );
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

const read = (path: string) => readFileSync(join(__dirname, '..', '..', path), 'utf8');

describe('tomorrow link visibility', () => {
  it('shows the quiet link in the morning, at lunch, on a first run, and with no schedules', () => {
    for (const now of [at(8, 5), at(12, 0), at(15, 30)]) {
      assert.equal(showTomorrowLink({ now, todayItems: [], tomorrowSealed: false }), true);
      assert.equal(showTomorrowLink({ now, todayItems: [done('planned')], tomorrowSealed: false }), true);
      assert.equal(tomorrowPrepSurface({ now, todayItems: [], sealedCount: 0 }), 'link');
    }
  });

  it('hides the link when the coral card is up or tomorrow is sealed', () => {
    assert.equal(showTomorrowLink({
      now: at(18, 0),
      todayItems: [done('planned')],
      tomorrowSealed: false,
    }), false);
    assert.equal(showTomorrowLink({
      now: at(9, 0),
      todayItems: [done('completed'), done('completed')],
      tomorrowSealed: false,
    }), false);
    assert.equal(showTomorrowLink({
      now: at(9, 0),
      todayItems: [],
      tomorrowSealed: true,
    }), false);
    assert.equal(tomorrowPrepSurface({
      now: at(9, 0),
      todayItems: [],
      sealedCount: 2,
    }), 'line');
  });
});

describe('today allowance row', () => {
  it('hides 0원 only while the ledger is empty, and keeps a real 0원 after a payout', () => {
    assert.equal(showTodayAllowanceRow(null), false);
    assert.equal(showTodayAllowanceRow(0), false);
    assert.equal(showTodayAllowanceRow(1), true);
    assert.equal(showTodayAllowanceRow(4), true);
    assert.equal(showTodayAllowanceRow(1.5), false);
  });
});

describe('counting cap helper and read summary', () => {
  it('shows the helper only above 3 and does not cap the read count', () => {
    assert.equal(showCountingCapHelper(3), false);
    assert.equal(showCountingCapHelper(4), true);
    assert.equal(showCountingCapHelper(5), true);
    assert.equal(REWARD_COPY.countingCap, '용돈은 3개까지 붙어요');
    assert.equal(REWARD_COPY.countingCap.includes('·'), false);
    assert.equal(sealedReadSummary(3), '내일 준비 끝, 3개');
    assert.equal(sealedReadSummary(5), `5개 준비, ${MAX_COUNTING_CARDS}개에 +용돈`);
    assert.equal(sealedReadSummary(7), '7개 준비, 3개에 +용돈');
    assert.equal(sealedReadSummary(5).includes('·'), false);
    assert.equal(sealedReadSummary(5).startsWith('3개'), false);
  });
});

describe('empty tomorrow sheet', () => {
  it('is empty only for a ready catalog with nothing to pick', () => {
    assert.equal(tomorrowSheetBody({
      catalogCount: 0,
      catalogReady: true,
      sealed: false,
      reedit: false,
    }), 'empty');
    assert.equal(tomorrowSheetBody({
      catalogCount: 0,
      catalogReady: false,
      sealed: false,
      reedit: false,
    }), 'edit');
    assert.equal(tomorrowSheetBody({
      catalogCount: 2,
      catalogReady: true,
      sealed: false,
      reedit: false,
    }), 'edit');
    assert.equal(tomorrowSheetBody({
      catalogCount: 0,
      catalogReady: true,
      sealed: true,
      reedit: false,
    }), 'read');
    assert.equal(REWARD_COPY.emptyActivities, '아직 활동이 없어요');
    // One name everywhere: Today button, 계획 button and the sheet title.
    assert.equal(REWARD_COPY.tomorrowLink, '내일 준비');
    assert.equal(REWARD_COPY.tomorrowLink, REWARD_COPY.tomorrowCard);
  });
});

describe('disabled seal contrast', () => {
  it('keeps the disabled label at least 4.5:1 without opacity', () => {
    assert.ok(contrastRatio(SealButtonColors.disabledLabel, SealButtonColors.disabledFill) >= 4.5);
    assert.ok(contrastRatio(SoftPopColors.textSecondary, SoftPopColors.background) >= 4.5);
    assert.equal(SealButtonColors.disabledLabel, SoftPopColors.text);
    assert.equal(SealButtonColors.disabledFill, '#F7F9F9');
    const sheet = read('src/components/TomorrowSheet.tsx');
    assert.equal(sheet.includes('opacity: 0.4'), false);
    assert.ok(sheet.includes('SealButtonColors.disabledFill'));
    assert.ok(sheet.includes('SealButtonColors.disabledLabel'));
    const helperStart = sheet.indexOf('capHelper:');
    const helper = sheet.slice(helperStart, helperStart + 360);
    assert.ok(helper.includes('color: SoftPopColors.textSecondary'), helper);
    assert.ok(helper.includes('backgroundColor: SoftPopColors.background'), helper);
  });
});

describe('date-change toast', () => {
  it('uses the date copy instead of the unexplained seal failure', () => {
    resetPlanDateToastForTests();
    assert.equal(PLAN_DATE_CHANGED_TOAST, '날짜가 바뀌었어요. 고른 건 오늘 일정에 있어요');
    assert.equal(PLAN_DATE_CHANGED_TOAST_MS, 3000);
    assert.equal(PLAN_DATE_CHANGED_TOAST.includes('·'), false);
    assert.notEqual(PLAN_DATE_CHANGED_TOAST, REWARD_COPY.sealFailed);
    const phases: string[] = [];
    const stop = subscribePlanDateChangedToast(phase => {
      phases.push(phase);
      return false;
    });
    requestPlanDateChangedToast();
    assert.equal(sealFailureSuppressedByDateChange(), true);
    assert.deepEqual(phases, ['close', 'show']);
    assert.equal(claimDateToastShow(), true);
    assert.equal(claimDateToastShow(), false);
    stop();
    resetPlanDateToastForTests();
  });

  it('lets a screen that has the sheet claim the close', () => {
    resetPlanDateToastForTests();
    const phases: string[] = [];
    const stop = subscribePlanDateChangedToast(phase => {
      phases.push(phase);
      return phase === 'close';
    });
    requestPlanDateChangedToast();
    assert.deepEqual(phases, ['close']);
    stop();
    resetPlanDateToastForTests();
  });
});

describe('dev preview params', () => {
  it('maps launch and url values without touching the clock', () => {
    resetUiPreviewForTests();
    assert.deepEqual(parseUiPreviewParams({ surface: 'link' }), {
      surface: 'link',
      ledger: undefined,
      sheet: undefined,
      open: false,
      time: false,
      toast: false,
    });
    assert.equal(parseUiPreviewParams({ sheet: 'time' }).time, true);
    assert.equal(parseUiPreviewParams({ sheet: 'time' }).open, true);
    assert.equal(parseUiPreviewParams({ sheet: 'over-cap' }).sheet, 'over-cap');
    assert.equal(parseUiPreviewParams({ ledger: 'empty' }).ledger, 'empty');
    assert.equal(parseUiPreviewParams({ ledger: 'zero' }).ledger, 'zero');
    assert.equal(parseUiPreviewParams({ toast: '1' }).toast, true);
    assert.equal(parseUiPreviewParams({ surface: 'nope' }).surface, undefined);
  });
});

describe('1.2.1 UI wiring', () => {
  it('places the new testIDs and keeps time editing inside one sheet', () => {
    const today = read('src/screens/TodayScreen.tsx');
    const sheet = read('src/components/TomorrowSheet.tsx');
    const plan = read('src/screens/PlanScheduleScreen.tsx');
    const profile = read('src/screens/ProfileScreen.tsx');
    const pin = read('src/components/PinLockModal.tsx');
    const parent = read('src/components/ParentCheckModal.tsx');
    const payout = read('src/components/PayoutSheet.tsx');
    const timeSheet = read('src/components/AddActivitySheet.tsx');
    assert.ok(read('src/components/today/TomorrowPrepCard.tsx').includes('testID="today-tomorrow-prep-card"'));
    assert.ok(today.includes('<TodayDialBoard'));
    assert.ok(today.includes('plan-date-toast'));
    assert.ok(today.includes('prepSheetHost(sheet)'));
    assert.ok(today.includes('<AddActivitySheet'));
    const marker = today.indexOf('prepSheetHost(sheet)');
    const host = today.slice(today.lastIndexOf('<Modal', marker), today.indexOf('AllowanceHistorySheet', marker));
    assert.equal(host.match(/<Modal/g)?.length, 1);
    assert.ok(sheet.includes('testID="tomorrow-allowance-cap"'));
    assert.ok(sheet.includes('testID="tomorrow-empty"'));
    assert.ok(sheet.includes('testID="tomorrow-empty-create"'));
    assert.ok(timeSheet.includes('testID="tomorrow-time-back"'));
    assert.ok(timeSheet.includes('tomorrow-time-title'));
    assert.ok(timeSheet.includes('tomorrow-time-save'));
    assert.ok(timeSheet.includes('시간 정하기'));
    assert.ok(sheet.includes('sealedReadSummary'));
    assert.ok(plan.includes('testID="plan-tomorrow-chip"') || plan.includes('<PlanTomorrowChip'));
    assert.ok(profile.includes('testID="settings-notification"'));
    assert.ok(profile.includes('accessibilityRole="switch"'));
    assert.ok(profile.includes('accessibilityLabel="알림"'));
    assert.ok(profile.includes('accessibilityState={{ checked: notificationEnabled }}'));
    for (const file of [pin, parent, payout]) {
      assert.equal(file.includes('keyboardType="number-pad"'), false);
      assert.ok(file.includes('NumericKeypad'));
    }
    assert.ok(pin.includes('testID="pin-keypad"'));
    assert.ok(parent.includes('testID="parent-keypad"'));
    assert.ok(payout.includes('testID="payout-keypad"'));
    assert.ok(payout.includes('testID="payout-amount"'));
    assert.equal(sheet.includes('·'), false);
    assert.equal(REWARD_COPY.tomorrowLink.includes('·'), false);
  });
});
