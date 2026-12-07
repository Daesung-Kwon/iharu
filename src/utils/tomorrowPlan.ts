/**
 * Pure rules for the phase-1 reward UI.
 * Seal visibility and the "내일 준비 끝" gate. Amounts use formatAllowanceWon.
 */

import { distinctActivityIds } from './planAhead';
import { findNextFreeStart, sortByStart, type SpanItem } from './planList';
import { toMinutes } from './timelineLayout';
import {
  ALLOWANCE_TITLE,
  MAX_COUNTING_CARDS,
  PLAN_CARD_UNITS,
  formatAllowanceWon,
  PAYOUT_STEP,
} from './allowancePoints';

/**
 * Local hour `isEveningOrLater` uses. The tomorrow card no longer waits for it.
 * Sealing is allowed at any hour; the seal itself still requires a future date.
 */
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
  /** Settings row shown only while the settings lock is off. */
  enableLock: '설정 잠금 켜기',
  /**
   * Today card subtitle. Sealing pays PLAN_CARD_UNITS × rate for each
   * counting card, and at most MAX_COUNTING_CARDS cards count.
   */
  tomorrowReward: (rate: number) =>
    `최대 ${MAX_COUNTING_CARDS}장, 장당 ${formatAllowanceWon(PLAN_CARD_UNITS * rate)}`,
  /**
   * Quiet status after a valid seal. N is the sealed card count.
   * A comma, not a middle dot: BMJUA has no U+00B7 glyph.
   */
  sealedLine: (count: number) => `내일 준비 끝, ${count}개`,
  reedit: '다시 고치기',
} as const;

export type TomorrowPrepSurface = 'hidden' | 'card' | 'line';

type SealCountRecord = {
  /** Row count. Duplicates of one activity are included. */
  itemCount?: number;
  /** Snapshot rows. Today's line counts distinct activities here, matching the sealed sheet. */
  items?: readonly { activityId?: string; activity?: { id?: string } }[];
};

/**
 * Distinct activities shown for one sealed date. A snapshot with activity
 * ids wins, so two rows of the same activity count once. A missing snapshot,
 * or rows with no activity id, falls back to the live distinct-activity count
 * for that date. Display only: stored `itemCount` (the row count) is not
 * used and is not rewritten. A missing record is null so a refresh replaces
 * the previous N instead of keeping it.
 */
export function storedSealItemCount(
  dates: Readonly<Record<string, SealCountRecord | undefined>>,
  date: string,
  liveItems?: readonly { activityId?: string; activity?: { id?: string } }[],
): number | null {
  const record = dates[date];
  if (!record) return null;
  if (record.items && record.items.length > 0) {
    const distinct = distinctActivityIds(record.items).length;
    if (distinct > 0) return distinct;
  }
  if (liveItems) return distinctActivityIds(liveItems).length;
  return null;
}

/** Distinct activities on the live day. The sealed line's fallback, not the row count. */
export function liveSealItemCount(
  items: readonly { activityId?: string; activity?: { id?: string } }[],
): number {
  return distinctActivityIds(items).length;
}

/**
 * Count shown on the sealed line. An unsealed day is 0.
 * A stored distinct count wins; a missing count falls back to the live distinct count.
 */
export function sealedCardCount(
  sealed: boolean,
  storedCount: number | null | undefined,
  liveCount: number,
): number {
  if (!sealed) return 0;
  if (typeof storedCount === 'number' && Number.isInteger(storedCount) && storedCount >= 0) {
    return storedCount;
  }
  if (Number.isInteger(liveCount) && liveCount > 0) return liveCount;
  return 0;
}

/**
 * Card, quiet line, or nothing. The prep sheet can be opened and sealed at
 * any hour. A seal counts only at MIN_PLACED_TO_SEAL distinct activities;
 * fewer, including an unsealed day, keeps the card. Null hides both until
 * the seal read lands.
 */
export function tomorrowPrepSurface(input: {
  now: Date;
  todayItems: readonly { status: string }[];
  sealedCount: number | null;
}): TomorrowPrepSurface {
  if (input.sealedCount == null) return 'hidden';
  return canFinishTomorrow(input.sealedCount) ? 'line' : 'card';
}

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
 * Every item completed. An empty day is not "all done".
 * Skipped is not done. The tomorrow card does not wait on this.
 */
export function allTodayItemsDone(items: readonly { status: string }[]): boolean {
  return items.length > 0 && items.every(item => item.status === 'completed');
}

/**
 * Show the single "내일 준비하기" card any time of day, until tomorrow is sealed.
 * A sealed tomorrow hides the card. There is no empty stand-in.
 * `now` and `todayItems` stay on the input so callers do not change; the hour
 * and "today all done" window no longer gate the card.
 */
export function shouldShowTomorrowCard(input: {
  now: Date;
  todayItems: readonly { status: string }[];
  tomorrowSealed: boolean;
}): boolean {
  void input.now;
  void input.todayItems;
  return !input.tomorrowSealed;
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
