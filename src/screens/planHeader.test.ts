import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getLayoutMetrics } from '../hooks/layoutMetrics';
import { resolveCollapseProgress } from '../hooks/collapsingHeader';
import {
  PLAN_DATE_ROW,
  PLAN_PAST_NOTICE_HEIGHT,
  planCollapseDistance,
  planDragToastTop,
  planHeaderMetrics,
} from './planHeader';

function inputFor(width: number, height: number, showPastNotice = false) {
  const layout = getLayoutMetrics(width, height);
  return {
    isPhone: layout.isPhone,
    space: layout.space,
    cardPad: layout.cardPad,
    cardRadius: layout.cardRadius,
    titleSize: layout.titleSize,
    showPastNotice,
  };
}

describe('plan header metrics', () => {
  it('phone collapses from about 160pt to the 106pt date + 「내일 준비」 rows', () => {
    const metrics = planHeaderMetrics(inputFor(402, 874));
    assert.equal(metrics.collapses, true);
    assert.equal(metrics.compactHeight, 106);
    assert.equal(metrics.expandedHeight, 160);
    assert.equal(planCollapseDistance(metrics), 54);
    assert.equal(metrics.dateRowHeight, PLAN_DATE_ROW);
    assert.equal(metrics.accessoryHeight, 0);
  });

  it('a past-day notice is accessory height and still leaves the date row', () => {
    const metrics = planHeaderMetrics(inputFor(375, 812, true));
    assert.equal(metrics.accessoryHeight, PLAN_PAST_NOTICE_HEIGHT);
    assert.equal(planCollapseDistance(metrics), planCollapseDistance(planHeaderMetrics(inputFor(375, 812))) + PLAN_PAST_NOTICE_HEIGHT);
    assert.ok(planCollapseDistance(metrics) >= 40);
  });

  it('a tablet keeps a fixed header and does not collapse', () => {
    for (const [width, height] of [[820, 1180], [1180, 820], [744, 1133]] as const) {
      const metrics = planHeaderMetrics(inputFor(width, height, true));
      assert.equal(metrics.collapses, false, `${width}x${height}`);
      assert.equal(metrics.expandedHeight, metrics.compactHeight);
      assert.equal(planCollapseDistance(metrics), 0);
      assert.equal(metrics.accessoryHeight, 0);
      assert.ok(metrics.expandedHeight <= 140, `${width}x${height} header ${metrics.expandedHeight}`);
      // One row: title, date navigation and 내일 준비 share it (no second 내일 준비 row).
      assert.ok(metrics.expandedHeight <= 90, `${width}x${height} one-row header ${metrics.expandedHeight}`);
    }
  });

  it('Reduce Motion snaps a phone plan header the same way as Today', () => {
    const distance = planCollapseDistance(planHeaderMetrics(inputFor(402, 874)));
    assert.equal(resolveCollapseProgress(distance * 0.49, { reduceMotion: true, distance }), 0);
    assert.equal(resolveCollapseProgress(distance * 0.5, { reduceMotion: true, distance }), 1);
  });

  it('places the drag toast under the header instead of a fixed 120', () => {
    assert.equal(planDragToastTop(180), 192);
    assert.equal(planDragToastTop(0), 12);
    assert.equal(planDragToastTop(Number.NaN), 12);
    const tablet = planHeaderMetrics(inputFor(1180, 820));
    const bottom = tablet.insetTop + tablet.expandedHeight;
    assert.ok(planDragToastTop(bottom) >= bottom);
    // Derived from the header bottom (the one-row tablet header can land on 120 by coincidence).
    assert.equal(planDragToastTop(bottom), bottom + 12);
  });
});
