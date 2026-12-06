import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALLOWANCE_TITLE, formatAllowanceWon } from './allowancePoints';
import {
  REWARD_COPY,
  allTodayItemsDone,
  balanceLine,
  canFinishTomorrow,
  formatRateBadge,
  isEveningOrLater,
  nextAppendStart,
  parsePayoutAmount,
  shouldShowTomorrowCard,
} from './tomorrowPlan';

const at = (hour: number, minute: number, second = 0) => new Date(2026, 11, 5, hour, minute, second);

const done = (status: string) => ({ status });

describe('tomorrow card visibility', () => {
  it('stays hidden before 18:00 when today is not finished', () => {
    assert.equal(isEveningOrLater(at(17, 59, 59)), false);
    assert.equal(shouldShowTomorrowCard({
      now: at(17, 59, 59),
      todayItems: [done('completed'), done('planned')],
      tomorrowSealed: false,
    }), false);
  });

  it('shows at 18:00 even when items remain', () => {
    assert.equal(isEveningOrLater(at(18, 0, 0)), true);
    assert.equal(shouldShowTomorrowCard({
      now: at(18, 0, 0),
      todayItems: [done('planned')],
      tomorrowSealed: false,
    }), true);
    assert.equal(shouldShowTomorrowCard({
      now: at(21, 5),
      todayItems: [],
      tomorrowSealed: false,
    }), true);
  });

  it('shows before 18:00 once every item is completed', () => {
    assert.equal(allTodayItemsDone([done('completed'), done('completed')]), true);
    assert.equal(shouldShowTomorrowCard({
      now: at(10, 0),
      todayItems: [done('completed'), done('completed')],
      tomorrowSealed: false,
    }), true);
  });

  it('does not treat an empty day or a skipped item as all done', () => {
    assert.equal(allTodayItemsDone([]), false);
    assert.equal(allTodayItemsDone([done('skipped')]), false);
    assert.equal(allTodayItemsDone([done('completed'), done('skipped')]), false);
    assert.equal(shouldShowTomorrowCard({
      now: at(9, 0),
      todayItems: [],
      tomorrowSealed: false,
    }), false);
    assert.equal(shouldShowTomorrowCard({
      now: at(9, 0),
      todayItems: [done('completed'), done('in_progress')],
      tomorrowSealed: false,
    }), false);
  });

  it('hides the card once tomorrow is sealed, with no stand-in', () => {
    assert.equal(shouldShowTomorrowCard({
      now: at(19, 0),
      todayItems: [done('completed')],
      tomorrowSealed: true,
    }), false);
    assert.equal(shouldShowTomorrowCard({
      now: at(12, 0),
      todayItems: [done('completed')],
      tomorrowSealed: true,
    }), false);
  });
});

describe('tomorrow sheet seal button', () => {
  it('stays disabled below 2 placed items and enables at 2', () => {
    assert.equal(canFinishTomorrow(0), false);
    assert.equal(canFinishTomorrow(1), false);
    assert.equal(canFinishTomorrow(2), true);
    assert.equal(canFinishTomorrow(5), true);
    assert.equal(canFinishTomorrow(1.5), false);
  });

  it('explains a single placed card instead of a dead end', () => {
    assert.equal(canFinishTomorrow(1), false);
    assert.equal(REWARD_COPY.needTwo, '2개 이상 고르면 끝낼 수 있어요');
  });

  it('appends after the previous item, starting at 07:00 on an empty day', () => {
    assert.equal(nextAppendStart([], 30), 7 * 60);
    assert.equal(nextAppendStart([{ startTime: '07:00', endTime: '07:30' }], 30), 7 * 60 + 30);
    assert.equal(nextAppendStart([{ startTime: '23:40', endTime: '23:50' }], 30), null);
  });
});

describe('won copy', () => {
  it('uses formatAllowanceWon and the 용돈 title, never the won symbol', () => {
    assert.equal(ALLOWANCE_TITLE, '용돈');
    assert.equal(formatAllowanceWon(100), '100원');
    assert.equal(formatAllowanceWon(4200), '4,200원');
    assert.equal(formatRateBadge(100), '+100원');
    assert.equal(balanceLine(4200), '모은 용돈 4,200원');
    assert.equal(balanceLine(4200).includes('₩'), false);
    assert.equal(formatRateBadge(200).includes('₩'), false);
  });

  it('keeps the phase-1 strings short and exact', () => {
    assert.equal(REWARD_COPY.tomorrowCard, '내일 준비하기');
    assert.equal(REWARD_COPY.seal, '내일 준비 끝');
    assert.equal(REWARD_COPY.changeTime, '시간 바꾸기');
    assert.equal(REWARD_COPY.createActivity, '활동 만들기');
    assert.equal(REWARD_COPY.payout, '지급했어요');
    assert.equal(REWARD_COPY.noMoneyMoves, '앱에서 돈이 오가지 않아요');
    assert.equal(Object.values(REWARD_COPY).some(line => line.includes('반만 해도 인정')), false);
  });

  it('reads a payout amount as a multiple of 50 won', () => {
    assert.equal(parsePayoutAmount('100'), 100);
    assert.equal(parsePayoutAmount('4,200원'), 4200);
    assert.equal(parsePayoutAmount(''), null);
    assert.equal(parsePayoutAmount('0'), null);
    assert.equal(parsePayoutAmount('75'), null);
  });
});

describe('phase-1 UI wiring', () => {
  const read = (path: string) => readFileSync(join(__dirname, '..', '..', path), 'utf8');

  it('places the required testIDs and calls the real plan-ahead and allowance APIs', () => {
    const today = read('src/screens/TodayScreen.tsx');
    const sheet = read('src/components/TomorrowSheet.tsx');
    const profile = read('src/screens/ProfileScreen.tsx');
    for (const id of ['today-tomorrow-card', 'today-balance-line']) {
      assert.ok(today.includes(`testID="${id}"`), id);
    }
    for (const id of ['tomorrow-sheet', 'tomorrow-seal']) {
      assert.ok(sheet.includes(`testID="${id}"`), id);
    }
    assert.ok(sheet.includes('tomorrow-card-${index}'));
    assert.ok(sheet.includes('REWARD_COPY.needTwo'));
    assert.ok(sheet.includes('sealingRef'));
    assert.ok(sheet.includes('onSeal()'));
    for (const id of ['settings-rate', 'settings-payout']) {
      assert.ok(profile.includes(`testID="${id}"`), id);
    }
    assert.ok(today.includes("from '../utils/planAhead'"));
    assert.ok(today.includes("from '../services/allowanceStore'"));
    assert.ok(profile.includes('setAllowanceParentGate'));
    assert.ok(profile.includes("from '../services/allowanceStore'"));
    assert.match(today, /const showPromise = false/);
    assert.equal(today.includes('rewardPhase1Shim'), false);
    assert.equal(profile.includes('rewardPhase1Shim'), false);
    assert.equal(today.includes('WEEKLY_PROMISE_UI_ENABLED'), false);
    assert.equal(today.includes('₩'), false);
    assert.equal(sheet.includes('₩'), false);
    assert.equal(profile.includes('반만 해도 인정'), false);
    assert.equal(today.includes('RemainingTimeRing'), false);
  });
});
