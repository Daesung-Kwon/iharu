/**
 * Pure rules for the phase-1 reward UI.
 * Seal visibility and the "내일 준비 끝" gate. Amounts use formatAllowanceWon.
 */

import { findNextFreeStart, sortByStart, type SpanItem } from './planList';
import { toMinutes } from './timelineLayout';
import { ALLOWANCE_TITLE, formatAllowanceWon, PAYOUT_STEP } from './allowancePoints';

/** Local hour at which the tomorrow card appears even if today is unfinished. */
export const TOMORROW_CARD_HOUR = 18;

/** "내일 준비 끝" stays disabled until this many items sit on tomorrow. */
export const MIN_PLACED_TO_SEAL = 2;

export const REWARD_COPY = {
  tomorrowCard: '내일 준비하기',
  seal: '내일 준비 끝',
  changeTime: '시간 바꾸기',
  createActivity: '활동 만들기',
  payout: '지급했어요',
  noMoneyMoves: '앱에서 돈이 오가지 않아요',
  balancePrefix: `모은 ${ALLOWANCE_TITLE}`,
  needTwo: '2개 이상 고르면 끝낼 수 있어요',
  pickZero: '2개 이상 골라요',
  pickOne: '1개 더 골라요',
  pickTwo: '좋아요, 1개 더 넣을 수 있어요',
  pickThree: '다 골랐어요',
  sealFailed: '지금은 끝낼 수 없어요',
  dayFull: '내일은 더 못 넣어요',
  historyTitle: '최근 기록',
  historyEmpty: '아직 없어요',
  payoutAmount: '금액',
  payoutMemo: '메모',
  payoutSave: '저장',
  payoutAmountHint: '50원 단위로 적어 주세요',
  payoutMemoHint: '메모를 적어 주세요',
  payoutFailed: '지금은 지급할 수 없어요',
  close: '닫기',
  reedit: '다시 고치기',
} as const;

/** Small label on a tomorrow card, e.g. "+100원". */
export function formatRateBadge(rate: number): string {
  return `+${formatAllowanceWon(rate)}`;
}

/** Header line, e.g. "모은 용돈 4,200원". */
export function balanceLine(amount: number): string {
  return `${REWARD_COPY.balancePrefix} ${formatAllowanceWon(amount)}`;
}

export function isEveningOrLater(now: Date, hour = TOMORROW_CARD_HOUR): boolean {
  return now.getHours() >= hour;
}

/**
 * Every item completed. An empty day is not "all done":
 * the card then waits until 18:00. Skipped is not done.
 */
export function allTodayItemsDone(items: readonly { status: string }[]): boolean {
  return items.length > 0 && items.every(item => item.status === 'completed');
}

/**
 * Show the single "내일 준비하기" card when it is 18:00 or later,
 * or today is fully completed, and tomorrow is not sealed.
 * A sealed tomorrow hides the card. There is no empty stand-in.
 */
export function shouldShowTomorrowCard(input: {
  now: Date;
  todayItems: readonly { status: string }[];
  tomorrowSealed: boolean;
}): boolean {
  if (input.tomorrowSealed) return false;
  return isEveningOrLater(input.now) || allTodayItemsDone(input.todayItems);
}

/** Seal control is enabled only at 2 or more distinct activities. */
export function canFinishTomorrow(placedCount: number): boolean {
  return Number.isInteger(placedCount) && placedCount >= MIN_PLACED_TO_SEAL;
}

/** One line under the cards. `count` is distinct activities already placed. */
export function placedProgressCopy(count: number): string {
  if (count <= 0) return REWARD_COPY.pickZero;
  if (count === 1) return REWARD_COPY.pickOne;
  if (count === 2) return REWARD_COPY.pickTwo;
  return REWARD_COPY.pickThree;
}

/** Chip accessibility label. The full name is kept so a long name is still announced. */
export function placedChipLabel(name: string): string {
  return `${name}, 누르면 빼기`;
}

/** Sealed-sheet title. N is the number of distinct activities still placed. */
export function sealedSummaryCopy(count: number): string {
  const n = Number.isInteger(count) && count > 0 ? count : 0;
  return `내일 준비 끝, ${n}개`;
}

/** The seal control is only for a date that is not sealed yet. */
export function showSealControl(sealed: boolean): boolean {
  return !sealed;
}

/** Whole won, a multiple of 50. Null when empty, zero, or off-step. */
export function parsePayoutAmount(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return null;
  const amount = Number(digits);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 99_999_999) return null;
  if (amount % PAYOUT_STEP !== 0) return null;
  return amount;
}

/**
 * Start of the next block after the last item (time order).
 * An empty day starts at 07:00. Null when nothing fits before midnight.
 */
export function nextAppendStart(
  items: readonly { startTime: string; endTime: string }[],
  durationMin: number,
): number | null {
  const spans: SpanItem[] = items.map(item => ({
    id: `${item.startTime}-${item.endTime}`,
    startTime: item.startTime,
    endTime: item.endTime,
  }));
  const sorted = sortByStart(spans);
  const from = sorted.length > 0 ? toMinutes(sorted[sorted.length - 1].endTime) : 7 * 60;
  return findNextFreeStart(spans, durationMin, from);
}
