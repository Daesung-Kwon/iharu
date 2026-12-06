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
  placedChipLabel,
  placedProgressCopy,
  sealedSummaryCopy,
  showSealControl,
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

  it('explains how many distinct activities are still needed', () => {
    assert.equal(placedProgressCopy(0), '2개 이상 골라요');
    assert.equal(placedProgressCopy(1), '1개 더 골라요');
    assert.equal(placedProgressCopy(2), '좋아요, 1개 더 넣을 수 있어요');
    assert.equal(placedProgressCopy(3), '다 골랐어요');
    assert.equal(placedProgressCopy(4), '다 골랐어요');
    assert.equal(REWARD_COPY.pickZero.includes('·'), false);
    assert.equal(placedChipLabel('책 읽기'), '책 읽기, 누르면 빼기');
    const longName = '아주 긴 활동 이름입니다 잘리지 않고 읽혀요';
    assert.equal(placedChipLabel(longName), `${longName}, 누르면 빼기`);
  });

  it('summarizes a sealed day and hides the seal control until it is unsealed', () => {
    assert.equal(sealedSummaryCopy(3), '내일 준비 끝, 3개');
    assert.equal(sealedSummaryCopy(0), '내일 준비 끝, 0개');
    assert.equal(sealedSummaryCopy(3).includes('·'), false);
    assert.equal(showSealControl(true), false);
    assert.equal(showSealControl(false), true);
    assert.equal(REWARD_COPY.reedit, '다시 고치기');
    assert.equal(REWARD_COPY.close, '닫기');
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

describe('phase-1 label contrast', () => {
  it('keeps the new labels at WCAG AA for normal text', () => {
    // +100원 and N개 넣음: textSecondary on the cream card.
    assert.ok(contrastRatio('#636E72', '#FFF9F0') >= 4.5);
    // 시간 바꾸기 / 활동 만들기: local link ink on the white sheet.
    assert.ok(contrastRatio('#1565C0', '#FFFFFF') >= 4.5);
    // Selected 용돈 chip: ink on the coral fill. White on that fill is 2.78:1.
    assert.ok(contrastRatio('#2D3436', '#FF6B6B') >= 4.5);
    assert.ok(contrastRatio('#FFFFFF', '#FF6B6B') < 4.5);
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
    assert.ok(sheet.includes('placedProgressCopy'));
    assert.ok(sheet.includes('testID="tomorrow-sealed-summary"'));
    assert.ok(sheet.includes('testID="tomorrow-close"'));
    assert.ok(sheet.includes('testID="tomorrow-reedit"'));
    assert.ok(sheet.includes('showSealControl'));
    assert.ok(sheet.includes('tomorrow-placed-${activity.id}'));
    assert.equal(sheet.includes('REWARD_COPY.changeTime'), false);
    assert.equal(sheet.includes('·'), false);
    assert.ok(sheet.includes('sealingRef'));
    assert.ok(sheet.includes('onSeal()'));
    assert.match(sheet, /cardCount:[\s\S]*?fontSize:\s*14/);
    assert.match(sheet, /rate:[\s\S]*?fontSize:\s*14/);
    assert.match(sheet, /fontWeight: Platform\.OS === 'android' \? 'normal' : '600'/);
    assert.ok(sheet.includes("const SHEET_LINK = '#1565C0'"));
    assert.equal(sheet.includes('fontSize: 11'), false);
    assert.equal(sheet.includes('fontSize: 12'), false);
    const profileRate = profile.slice(profile.indexOf('rateChipTextOn'));
    assert.match(profileRate, /color: SoftPopColors\.text/);
    for (const id of ['settings-rate', 'settings-payout']) {
      assert.ok(profile.includes(`testID="${id}"`), id);
    }
    assert.ok(today.includes("from '../utils/planAhead'"));
    assert.ok(today.includes("from '../services/allowanceStore'"));
    assert.ok(today.includes('subscribeLedger'));
    assert.match(today, /seal\(sheetKey, undefined, undefined, sheetItems\)/);
    assert.match(today, /sealed=\{tomorrowSealed === true\}/);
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
