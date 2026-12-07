import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mergePlanSealed, parsePlanSealed } from './planAhead';
import {
  ALLOWANCE_TITLE,
  DEFAULT_ALLOWANCE_RATE,
  MAX_COUNTING_CARDS,
  PLAN_CARD_UNITS,
  formatAllowanceWon,
} from './allowancePoints';
import { SoftPopColors } from '../constants/theme';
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
  liveSealItemCount,
  sealedCardCount,
  shouldShowTomorrowCard,
  storedSealItemCount,
  tomorrowPrepSurface,
} from './tomorrowPlan';

const at = (hour: number, minute: number, second = 0) => new Date(2026, 11, 5, hour, minute, second);

const done = (status: string) => ({ status });

describe('tomorrow card visibility', () => {
  it('stays hidden in the morning before today is finished', () => {
    assert.equal(isEveningOrLater(at(17, 59, 59)), false);
    assert.equal(shouldShowTomorrowCard({
      now: at(8, 0),
      todayItems: [done('planned')],
      tomorrowSealed: false,
    }), false);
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
    assert.equal(
      Object.values(REWARD_COPY).some(line => typeof line === 'string' && line.includes('반만 해도 인정')),
      false,
    );
  });

  it('states the plan-card reward: at most 3 cards, one rate each', () => {
    for (const rate of [50, 100, 200] as const) {
      assert.equal(
        REWARD_COPY.tomorrowReward(rate),
        `최대 ${MAX_COUNTING_CARDS}장, 장당 ${formatAllowanceWon(PLAN_CARD_UNITS * rate)}`,
      );
      assert.equal(REWARD_COPY.tomorrowReward(rate).includes('₩'), false);
    }
    assert.equal(REWARD_COPY.tomorrowReward(DEFAULT_ALLOWANCE_RATE), '최대 3장, 장당 100원');
    assert.equal(REWARD_COPY.tomorrowReward(50), '최대 3장, 장당 50원');
    assert.equal(REWARD_COPY.tomorrowReward(200), '최대 3장, 장당 200원');
  });

  it('names the sealed line and the lock-on row', () => {
    assert.equal(REWARD_COPY.sealedLine(2), '내일 준비 끝, 2개');
    assert.equal(REWARD_COPY.sealedLine(3), `${REWARD_COPY.seal}, 3개`);
    assert.equal(REWARD_COPY.enableLock, '설정 잠금 켜기');
    assert.equal(REWARD_COPY.sealedLine(4).includes('₩'), false);
  });

  it('shows the quiet line for a valid seal at any hour, and the link outside the card gate', () => {
    const open = { now: at(18, 0), todayItems: [done('planned')] };
    assert.equal(tomorrowPrepSurface({ ...open, sealedCount: 2 }), 'line');
    assert.equal(tomorrowPrepSurface({ ...open, sealedCount: 5 }), 'line');
    assert.equal(tomorrowPrepSurface({ now: at(8, 0), todayItems: [done('planned')], sealedCount: 2 }), 'line');
    assert.equal(tomorrowPrepSurface({ now: at(10, 0), todayItems: [done('completed'), done('completed')], sealedCount: 2 }), 'line');
    assert.equal(tomorrowPrepSurface({ ...open, sealedCount: 1 }), 'card');
    assert.equal(tomorrowPrepSurface({ ...open, sealedCount: 0 }), 'card');
    assert.equal(tomorrowPrepSurface({ ...open, sealedCount: 1.5 }), 'card');
    assert.equal(tomorrowPrepSurface({ now: at(17, 59), todayItems: [done('planned')], sealedCount: 3 }), 'line');
    assert.equal(tomorrowPrepSurface({ now: at(8, 0), todayItems: [], sealedCount: 4 }), 'line');
    assert.equal(tomorrowPrepSurface({ now: at(9, 0), todayItems: [], sealedCount: 0 }), 'link');
    assert.equal(tomorrowPrepSurface({ now: at(12, 30), todayItems: [done('planned')], sealedCount: 0 }), 'link');
    assert.equal(tomorrowPrepSurface({ now: at(9, 0), todayItems: [done('completed')], sealedCount: 3 }), 'line');
    assert.equal(tomorrowPrepSurface({ ...open, sealedCount: null }), 'hidden');
  });

  it('re-reads the stored seal count after unseal or reseal so the line is not stale', () => {
    const date = '2026-12-07';
    const before = { [date]: { items: [{ activityId: 'a' }, { activityId: 'b' }, { activityId: 'c' }] } };
    assert.equal(storedSealItemCount(before, date), 3);
    assert.equal(REWARD_COPY.sealedLine(storedSealItemCount(before, date) ?? 0), '내일 준비 끝, 3개');

    const resealed = { [date]: { items: [{ activityId: 'a' }, { activityId: 'b' }] } };
    assert.equal(storedSealItemCount(resealed, date), 2);
    assert.equal(REWARD_COPY.sealedLine(storedSealItemCount(resealed, date) ?? 0), '내일 준비 끝, 2개');
    assert.notEqual(storedSealItemCount(resealed, date), storedSealItemCount(before, date));

    assert.equal(storedSealItemCount({}, date), null);
    assert.equal(storedSealItemCount({ [date]: {} }, date), null);
    assert.equal(storedSealItemCount({ [date]: { itemCount: 9 } }, date), null);

    const today = readFileSync(join(__dirname, '..', 'screens', 'TodayScreen.tsx'), 'utf8');
    const marker = today.indexOf('return subscribePlanSeals(refresh)');
    assert.ok(marker >= 0);
    const refreshStart = today.lastIndexOf('const refresh = () => {', marker);
    const refresh = today.slice(refreshStart, marker);
    assert.ok(refresh.includes('loadPlanSealed()'), refresh);
    assert.ok(refresh.includes('setSealedItemCount(storedSealItemCount(file.dates, tomorrowKey, tomorrowLiveRef.current))'), refresh);
    assert.equal(refresh.includes('subscribeLedger'), false);
  });

  it('counts distinct activities on the sealed line, matching the sealed sheet', () => {
    const date = '2026-12-07';
    const rows = [
      { activityId: 'read' },
      { activityId: 'play' },
      { activityId: 'play' },
      { activityId: 'homework' },
    ];
    const stored = { [date]: { itemCount: 4, items: rows } };
    assert.equal(storedSealItemCount(stored, date), 3);
    assert.equal(liveSealItemCount(rows), 3);
    assert.equal(sealedCardCount(true, storedSealItemCount(stored, date), liveSealItemCount(rows)), 3);
    assert.equal(sealedCardCount(true, null, liveSealItemCount(rows)), 3);
    assert.equal(REWARD_COPY.sealedLine(3), '내일 준비 끝, 3개');
    assert.equal(sealedSummaryCopy(3), REWARD_COPY.sealedLine(3));
    assert.equal(REWARD_COPY.sealedLine(3).includes('·'), false);

    const today = readFileSync(join(__dirname, '..', 'screens', 'TodayScreen.tsx'), 'utf8');
    assert.ok(today.includes('liveSealItemCount(tomorrowItems)'));
    assert.ok(today.includes('storedSealItemCount(file.dates, tomorrowKey, tomorrowLiveRef.current)'));
  });

  it('falls back to the live distinct count when the snapshot has no activity ids', () => {
    const date = '2026-12-07';
    const live = [
      { activityId: 'play' },
      { activityId: 'play' },
      { activity: { id: 'read' } },
      {},
    ];
    assert.equal(storedSealItemCount({ [date]: { itemCount: 9 } }, date, live), 2);
    const merged = mergePlanSealed(
      parsePlanSealed({
        version: 1,
        dates: { [date]: { sealedAt: '2026-12-05T11:00:00.000Z', itemCount: 4 } },
      }),
      parsePlanSealed({
        version: 1,
        dates: { [date]: { sealedAt: '2026-12-05T12:00:00.000Z' } },
      }),
    );
    assert.equal(merged.dates[date].items, undefined);
    assert.equal(storedSealItemCount(merged.dates, date, live), 2);
    assert.equal(storedSealItemCount({
      [date]: { itemCount: 5, items: [{}, { activity: {} }] },
    }, date, live), 2);
    assert.equal(storedSealItemCount({
      [date]: { itemCount: 5, items: [{ activityId: 'play' }, {}] },
    }, date, live), 1);
  });

  it('treats an unsealed day and a short seal as not a line', () => {
    assert.equal(sealedCardCount(false, 3, 3), 0);
    assert.equal(sealedCardCount(true, 3, 1), 3);
    assert.equal(sealedCardCount(true, 1, 4), 1);
    assert.equal(sealedCardCount(true, null, 4), 4);
    assert.equal(sealedCardCount(true, undefined, 0), 0);
    assert.equal(tomorrowPrepSurface({
      now: at(20, 0),
      todayItems: [],
      sealedCount: sealedCardCount(false, 3, 3),
    }), 'card');
    assert.equal(tomorrowPrepSurface({
      now: at(20, 0),
      todayItems: [],
      sealedCount: sealedCardCount(true, 1, 4),
    }), 'card');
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

  it('keeps tomorrow-card ink on the coral fill, and rejects white or gray there', () => {
    // Title, hint, and star use SoftPopColors.text. Gray is 1.89:1 on this fill.
    assert.ok(contrastRatio(SoftPopColors.text, SoftPopColors.primary) >= 4.5);
    assert.ok(contrastRatio(SoftPopColors.white, SoftPopColors.primary) < 4.5);
    assert.ok(contrastRatio(SoftPopColors.textSecondary, SoftPopColors.primary) < 4.5);
    // Quiet sealed line: muted ink on the cream screen.
    assert.ok(contrastRatio(SoftPopColors.textSecondary, SoftPopColors.background) >= 4.5);
    // Settings lock row: ink on the white section.
    assert.ok(contrastRatio(SoftPopColors.text, SoftPopColors.white) >= 4.5);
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
    assert.ok(sheet.includes('tomorrow-sealed-summary'));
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
    assert.match(today, /tomorrowSealed === true/);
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

  it('fills the tomorrow card and shows the real reward line', () => {
    const today = read('src/screens/TodayScreen.tsx');
    const cardStart = today.indexOf('tomorrowCard: {');
    const cardEnd = today.indexOf('tomorrowCardPressed:', cardStart);
    const card = today.slice(cardStart, cardEnd);
    assert.ok(card.includes('backgroundColor: SoftPopColors.primary'), card);
    assert.equal(card.includes('SoftPopColors.white'), false);
    assert.ok(card.includes('minHeight: 64'));
    assert.ok(today.includes('name="nightlight"'));
    assert.equal(today.includes('chevron-right'), false);
    assert.ok(today.includes('REWARD_COPY.tomorrowReward(allowanceRate)'));
    assert.ok(today.includes('useReducedMotion()'));
    assert.ok(today.includes('useReduceMotion()'));
    assert.ok(today.includes('ReduceMotion.System'));
    assert.equal(today.includes('withRepeat'), false);
    const hintStart = today.indexOf('tomorrowCardHint: {');
    const hintEnd = today.indexOf('balanceLine:', hintStart);
    const hint = today.slice(hintStart, hintEnd);
    assert.ok(hint.includes('color: SoftPopColors.text'), hint);
    assert.equal(hint.includes('textSecondary'), false);
    const titleStart = today.indexOf('tomorrowCardText: {');
    const title = today.slice(titleStart, hintStart);
    assert.ok(title.includes('color: SoftPopColors.text'), title);
  });

  it('keeps a quiet sealed line and a lock-off settings row', () => {
    const today = read('src/screens/TodayScreen.tsx');
    const profile = read('src/screens/ProfileScreen.tsx');
    assert.ok(today.includes('testID="today-tomorrow-sealed-line"'));
    assert.ok(today.includes('tomorrowPrepSurface'));
    assert.ok(today.includes('REWARD_COPY.sealedLine(lineCount)'));
    assert.equal(today.includes('tomorrowSealedLine'), true);
    const lineStart = today.indexOf('tomorrowSealedLineText: {');
    const lineEnd = today.indexOf('\n});', lineStart);
    const line = today.slice(lineStart, lineEnd);
    assert.ok(line.includes('color: SoftPopColors.textSecondary'), line);
    assert.equal(line.includes('SoftPopColors.primary'), false);
    assert.ok(today.includes('minHeight: MIN_TOUCH_TARGET'));
    assert.ok(profile.includes('testID="settings-enable-lock"'));
    assert.ok(profile.includes('REWARD_COPY.enableLock'));
    assert.ok(profile.includes("setPinModal('set')"));
    assert.ok(profile.includes('storedPin ? null : ('));
  });
});
