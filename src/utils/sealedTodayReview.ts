/**
 * 「내일 준비한 하루 돌아보기」
 *
 * Reuses `@iharu.planSealed` (PlanSealedFile v1). No new storage key.
 * The night-before seal is stored under the planned date. On that date
 * (and when looking back at a past date) the Today list marks items that
 * are still on the schedule and were in the sealed snapshot.
 *
 * Intersection is by schedule item id. A deleted item drops out cleanly.
 * Unsealed, missing, or unreadable files show nothing.
 */
import {
  isDateSealed,
  parsePlanSealed,
  tomorrowKeyFrom,
  type PlanSealedFile,
} from './planAhead';
import { toLocalDateString } from './dateUtils';

/** Caption on a Today card the child sealed the night before. */
export const SEALED_TODAY_CAPTION = '어제 내가 고른 일정';

export interface SealedTodayReviewItem {
  id: string;
}

export interface SealedTodayReviewInput {
  /** Raw storage value or an already-parsed file. Always run through parsePlanSealed. */
  sealedRaw: unknown;
  /** Date the Today screen is showing (YYYY-MM-DD). */
  viewingDateKey: string;
  /** Local calendar today (YYYY-MM-DD). */
  todayKey: string;
  items: readonly { id?: string }[];
}

/** Local YYYY-MM-DD for `now`. Same calendar rule as the rest of the app. */
export function sealedReviewTodayKey(now: Date): string {
  return toLocalDateString(now);
}

/**
 * Date whose seal the review reads for "today".
 * At 23:59 this is still today; at 00:00 it rolls with the local calendar,
 * matching `tomorrowKeyFrom` (yesterday's tomorrow is today).
 */
export function sealedReviewDateKey(now: Date): string {
  return sealedReviewTodayKey(now);
}

/** True when `todayKey` is the day after `yesterdayKey` under `tomorrowKeyFrom`. */
export function sealedReviewFollowsTomorrowKey(yesterdayKey: string, todayKey: string): boolean {
  return tomorrowKeyFrom(yesterdayKey) === todayKey;
}

/** Past dates keep the caption; checks stay locked by the Today screen. */
export function sealedTodayReviewReadOnly(viewingDateKey: string, todayKey: string): boolean {
  return viewingDateKey < todayKey;
}

function snapshotIds(file: PlanSealedFile, date: string): Set<string> {
  const items = file.dates[date]?.items;
  const ids = new Set<string>();
  if (!items) return ids;
  for (const row of items) {
    if (row.itemId) ids.add(row.itemId);
  }
  return ids;
}

/**
 * Today's (or a past day's) items that were in the sealed snapshot.
 * Future dates return [] — look-back starts when the day arrives.
 * Missing, unsealed, or corrupt files return [].
 */
export function sealedTodayReview(input: SealedTodayReviewInput): SealedTodayReviewItem[] {
  const viewingDateKey = input.viewingDateKey;
  const todayKey = input.todayKey;
  if (!viewingDateKey || !todayKey) return [];
  if (viewingDateKey > todayKey) return [];

  const file = parsePlanSealed(input.sealedRaw);
  if (!isDateSealed(file, viewingDateKey)) return [];

  const sealedIds = snapshotIds(file, viewingDateKey);
  if (sealedIds.size === 0) return [];

  const seen = new Set<string>();
  const matched: SealedTodayReviewItem[] = [];
  for (const item of input.items) {
    const id = item.id;
    if (!id || seen.has(id) || !sealedIds.has(id)) continue;
    seen.add(id);
    matched.push({ id });
  }
  return matched;
}

/** Convenience: ids only, for Today card lookup. */
export function sealedTodayReviewIds(input: SealedTodayReviewInput): Set<string> {
  return new Set(sealedTodayReview(input).map(item => item.id));
}
