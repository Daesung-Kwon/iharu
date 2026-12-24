/**
 * T1-D locked tests for 「내일 준비한 하루 돌아보기」.
 * Fixtures use the real PlanSealedFile v1 shape (PLAN_SEALED_VERSION = 1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  emptyPlanSealed,
  parsePlanSealed,
  PLAN_SEALED_VERSION,
  tomorrowKeyFrom,
  unsealDate,
  type PlanSealedFile,
} from './planAhead';
import {
  SEALED_TODAY_CAPTION,
  sealedReviewDateKey,
  sealedReviewFollowsTomorrowKey,
  sealedTodayReview,
  sealedTodayReviewIds,
  sealedTodayReviewReadOnly,
} from './sealedTodayReview';

const ISO = '2026-12-05T11:30:00.000Z';
const LATER = '2026-12-05T18:00:00.000Z';
const TODAY = '2026-12-06';
const YESTERDAY = '2026-12-05';

/** Real v1 file: yesterday sealed today's plan with two snapshot items. */
function sealedTodayFile(): PlanSealedFile {
  return {
    version: PLAN_SEALED_VERSION,
    dates: {
      [TODAY]: {
        sealedAt: ISO,
        itemCount: 2,
        items: [
          { itemId: 'item-read', activityId: 'read' },
          { itemId: 'item-play', activityId: 'play' },
        ],
      },
    },
  };
}

const todayItems = [
  { id: 'item-read' },
  { id: 'item-play' },
  { id: 'item-homework' },
];

test('T1-D fixtures are PlanSealedFile v1', () => {
  const file = sealedTodayFile();
  assert.equal(file.version, 1);
  assert.equal(PLAN_SEALED_VERSION, 1);
  assert.deepEqual(parsePlanSealed(file), file);
  assert.equal(SEALED_TODAY_CAPTION, '어제 내가 고른 일정');
  assert.equal(SEALED_TODAY_CAPTION.includes('·'), false);
  assert.equal(SEALED_TODAY_CAPTION.includes('→'), false);
});

test('D1: yesterday sealed record + items on Today returns sealed ∩ today', () => {
  const file = sealedTodayFile();
  const review = sealedTodayReview({
    sealedRaw: file,
    viewingDateKey: TODAY,
    todayKey: TODAY,
    items: todayItems,
  });
  assert.deepEqual(review.map(item => item.id), ['item-read', 'item-play']);
  assert.equal(review.some(item => item.id === 'item-homework'), false);
  assert.deepEqual(
    [...sealedTodayReviewIds({
      sealedRaw: file,
      viewingDateKey: TODAY,
      todayKey: TODAY,
      items: todayItems,
    })].sort(),
    ['item-play', 'item-read'],
  );
});

test('D2: no sealed record returns empty and leaves Today unchanged', () => {
  assert.deepEqual(sealedTodayReview({
    sealedRaw: emptyPlanSealed(),
    viewingDateKey: TODAY,
    todayKey: TODAY,
    items: todayItems,
  }), []);
  assert.deepEqual(sealedTodayReview({
    sealedRaw: { version: 1, dates: { [YESTERDAY]: { sealedAt: ISO, items: [{ itemId: 'item-read', activityId: 'read' }] } } },
    viewingDateKey: TODAY,
    todayKey: TODAY,
    items: todayItems,
  }), []);

  const today = readFileSync(join(__dirname, '..', 'screens', 'TodayScreen.tsx'), 'utf8');
  assert.ok(today.includes('sealedTodayReview'));
  assert.ok(today.includes('SEALED_TODAY_CAPTION'));
  assert.equal(today.includes('CelebrationModal') && today.includes('sealedTodayReview'), true);
  // Existing celebration stays the only all-done modal.
  assert.equal((today.match(/<CelebrationModal/g) ?? []).length, 1);
});

test('D3: a sealed item later deleted from Today is excluded, no error', () => {
  const remaining = [{ id: 'item-play' }, { id: 'item-homework' }];
  const review = sealedTodayReview({
    sealedRaw: sealedTodayFile(),
    viewingDateKey: TODAY,
    todayKey: TODAY,
    items: remaining,
  });
  assert.deepEqual(review.map(item => item.id), ['item-play']);
  assert.equal(review.some(item => item.id === 'item-read'), false);
});

test('D4: an unsealed record returns empty', () => {
  const unsealed = unsealDate(sealedTodayFile(), TODAY, LATER);
  assert.ok(unsealed.dates[TODAY]?.unsealedAt);
  assert.deepEqual(sealedTodayReview({
    sealedRaw: unsealed,
    viewingDateKey: TODAY,
    todayKey: TODAY,
    items: todayItems,
  }), []);
});

test('D5: 23:59 / 00:00 KST date boundary matches tomorrowKeyFrom', () => {
  const late = new Date(2026, 11, 5, 23, 59, 0);
  const midnight = new Date(2026, 11, 6, 0, 0, 0);

  assert.equal(sealedReviewDateKey(late), '2026-12-05');
  assert.equal(tomorrowKeyFrom(sealedReviewDateKey(late)), '2026-12-06');
  assert.equal(sealedReviewFollowsTomorrowKey('2026-12-05', '2026-12-06'), true);

  assert.equal(sealedReviewDateKey(midnight), '2026-12-06');
  assert.equal(tomorrowKeyFrom('2026-12-05'), sealedReviewDateKey(midnight));
  assert.notEqual(sealedReviewDateKey(late), sealedReviewDateKey(midnight));

  const file = sealedTodayFile();
  // 23:59 on the 5th: today is still the 5th, so the 6th seal is not today's review.
  assert.deepEqual(sealedTodayReview({
    sealedRaw: file,
    viewingDateKey: sealedReviewDateKey(late),
    todayKey: sealedReviewDateKey(late),
    items: todayItems,
  }), []);
  // 00:00 on the 6th: today rolled; the night-before seal is today's review.
  assert.deepEqual(sealedTodayReview({
    sealedRaw: file,
    viewingDateKey: sealedReviewDateKey(midnight),
    todayKey: sealedReviewDateKey(midnight),
    items: todayItems,
  }).map(item => item.id), ['item-read', 'item-play']);
});

test('D6: corrupted sealed file falls back through parsePlanSealed, no crash', () => {
  const cases: unknown[] = [{}, null, { version: 99 }, { version: 2, dates: {} }, '{oops', []];
  for (const raw of cases) {
    assert.deepEqual(parsePlanSealed(raw), emptyPlanSealed());
    assert.deepEqual(sealedTodayReview({
      sealedRaw: raw,
      viewingDateKey: TODAY,
      todayKey: TODAY,
      items: todayItems,
    }), []);
  }
});

test('D7: viewing a past date is read-only display only', () => {
  const past = '2026-12-06';
  const today = '2026-12-07';
  const review = sealedTodayReview({
    sealedRaw: sealedTodayFile(),
    viewingDateKey: past,
    todayKey: today,
    items: todayItems,
  });
  assert.deepEqual(review.map(item => item.id), ['item-read', 'item-play']);
  assert.equal(sealedTodayReviewReadOnly(past, today), true);
  assert.equal(sealedTodayReviewReadOnly(today, today), false);

  const todayScreen = readFileSync(join(__dirname, '..', 'screens', 'TodayScreen.tsx'), 'utf8');
  assert.ok(todayScreen.includes('sealedTodayReviewReadOnly'));
  assert.ok(todayScreen.includes('swipeEnabled={!isViewingPast && !isViewingFuture}'));
});

test('six today items and four sealed ids leave the two unsealed items unmarked', () => {
  const file: PlanSealedFile = {
    version: PLAN_SEALED_VERSION,
    dates: {
      [TODAY]: {
        sealedAt: ISO,
        itemCount: 4,
        items: [
          { itemId: 'item-1', activityId: 'read' },
          { itemId: 'item-2', activityId: 'play' },
          { itemId: 'item-3', activityId: 'homework' },
          { itemId: 'item-4', activityId: 'draw' },
        ],
      },
    },
  };
  const six = [
    { id: 'item-1' },
    { id: 'item-2' },
    { id: 'item-3' },
    { id: 'item-4' },
    { id: 'item-5' },
    { id: 'item-6' },
  ];
  const ids = sealedTodayReviewIds({
    sealedRaw: file,
    viewingDateKey: TODAY,
    todayKey: TODAY,
    items: six,
  });
  assert.equal(ids.has('item-1'), true);
  assert.equal(ids.has('item-2'), true);
  assert.equal(ids.has('item-3'), true);
  assert.equal(ids.has('item-4'), true);
  assert.equal(ids.has('item-5'), false);
  assert.equal(ids.has('item-6'), false);
  assert.equal(ids.size, 4);

  const today = readFileSync(join(__dirname, '..', 'screens', 'TodayScreen.tsx'), 'utf8');
  assert.ok(today.includes('sealedReviewIds.has(item.id)'));
  assert.equal(today.includes('sealedReviewIds.has(item.activityId)'), false);
});

test('future dates do not show a look-back caption', () => {
  assert.deepEqual(sealedTodayReview({
    sealedRaw: sealedTodayFile(),
    viewingDateKey: TODAY,
    todayKey: YESTERDAY,
    items: todayItems,
  }), []);
});
