/**
 * Pure rules for the phase-1 reward UI.
 * Seal visibility and the "내일 준비 끝" gate. Amounts use formatAllowanceWon.
 */

import { DATE_ROLLED_TOAST } from './prepSheet';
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
  tomorrowCard: '내일 준비',
  /** Quiet text link on Today when the coral card is not showing. */
  tomorrowLink: '내일 준비',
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
  /** Same sentence as the clock guard. One toast copy. */
  dateChanged: DATE_ROLLED_TOAST,
  /** Empty catalog inside the sheet. No cards, no seal. */
  emptyActivities: '아직 활동이 없어요',
  /** Above the seal control when more than MAX_COUNTING_CARDS distinct activities are placed. */
  countingCap: '용돈은 3개까지 붙어요',
  /** Time-edit title inside the tomorrow sheet. */
  pickTime: '시간 정하기',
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
    `할 일 정하면 용돈 ${formatAllowanceWon(PLAN_CARD_UNITS * rate)}씩 (최대 ${MAX_COUNTING_CARDS}개)`,
  /**
   * Quiet status after a valid seal. N is the sealed card count.
   * A comma, not a middle dot: BMJUA has no U+00B7 glyph.
   */
  sealedLine: (count: number) => `내일 준비 끝, ${count}개`,
  reedit: '다시 고치기',
} as const;

export type TomorrowPrepSurface = 'hidden' | 'card' | 'line' | 'link';

/** How long the date-change toast stays up, including its fade. */
export const PLAN_DATE_CHANGED_TOAST_MS = 3000;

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
 * Coral card, quiet link, sealed line, or nothing.
 * Sealing itself is allowed at any hour (see guardPlanClock). The coral card
 * still waits for evening or a finished today. Outside that gate an unsealed
 * day shows the quiet link. A valid seal is the line at any hour.
 * Null hides every entry until the seal read lands.
 */
export function tomorrowPrepSurface(input: {
  now: Date;
  todayItems: readonly { status: string }[];
  sealedCount: number | null;
}): TomorrowPrepSurface {
  if (input.sealedCount == null) return 'hidden';
  if (canFinishTomorrow(input.sealedCount)) return 'line';
  return tomorrowCardGateOpen(input) ? 'card' : 'link';
}

/** Evening, or today fully done. The coral card's gate. The link is the rest. */
export function tomorrowCardGateOpen(input: {
  now: Date;
  todayItems: readonly { status: string }[];
}): boolean {
  return isEveningOrLater(input.now) || allTodayItemsDone(input.todayItems);
}

/**
 * Quiet "내일 미리 준비하기" link. Shown when the coral card is not shown
 * and tomorrow is not sealed (morning, lunch, first run, empty today).
 */
export function showTomorrowLink(input: {
  now: Date;
  todayItems: readonly { status: string }[];
  tomorrowSealed: boolean;
}): boolean {
  if (input.tomorrowSealed) return false;
  return !shouldShowTomorrowCard({ ...input, tomorrowSealed: false });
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
 * Coral "내일 준비하기" card at 18:00 or later, or when today is fully done,
 * while tomorrow is not sealed. Other hours use the quiet link.
 * Sealing is not gated by this card.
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

/**
 * Today balance row. Hidden only while the ledger has no lines.
 * A real 0원 after a payout still has lines, so it stays.
 * Null (not loaded yet) stays hidden so an empty ledger does not flash 0원.
 */
export function showTodayAllowanceRow(entryCount: number | null): boolean {
  return typeof entryCount === 'number' && Number.isInteger(entryCount) && entryCount > 0;
}

/** Helper above the seal control once more than 3 distinct activities are placed. */
export function showCountingCapHelper(distinctCount: number): boolean {
  return Number.isInteger(distinctCount) && distinctCount > MAX_COUNTING_CARDS;
}

/**
 * Sealed-sheet title. Counts above 3 stay uncapped: "5개 준비, 3개에 +용돈".
 * Three or fewer keep the quiet sealed line.
 */
export function sealedReadSummary(count: number): string {
  const n = Number.isInteger(count) && count > 0 ? count : 0;
  if (n > MAX_COUNTING_CARDS) return `${n}개 준비, ${MAX_COUNTING_CARDS}개에 +용돈`;
  return sealedSummaryCopy(n);
}

export type TomorrowSheetBody = 'empty' | 'edit' | 'read';

/**
 * Empty catalog hides the cards, the progress hint, and the seal control.
 * A sealed read stays a read even when the catalog was deleted later.
 */
export function tomorrowSheetBody(input: {
  catalogCount: number;
  catalogReady: boolean;
  sealed: boolean;
  reedit: boolean;
}): TomorrowSheetBody {
  if (input.sealed && !input.reedit) return 'read';
  if (input.catalogReady && input.catalogCount <= 0) return 'empty';
  return 'edit';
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
