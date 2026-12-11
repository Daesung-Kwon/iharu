import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getLayoutMetrics } from '../hooks/layoutMetrics';
import { resolveCollapseProgress } from '../hooks/collapsingHeader';
import {
  SETTINGS_BAR_TITLE,
  settingsAppHeaderEstimate,
  settingsBarHeight,
  settingsShouldSnap,
  settingsStickyDistance,
  settingsStickyMetrics,
} from './settingsHeader';

describe('settings sticky bar', () => {
  it('is a 56pt bar with a constant height', () => {
    assert.equal(SETTINGS_BAR_TITLE, '설정');
    assert.equal(settingsBarHeight(), 56);
    const layout = getLayoutMetrics(402, 874);
    const metrics = settingsStickyMetrics({ space: layout.space, cardRadius: layout.cardRadius });
    assert.equal(metrics.expandedHeight, 56);
    assert.equal(metrics.compactHeight, 56);
    assert.equal(metrics.insetTop, 0);
  });

  it('phone travel clears the app card and still snaps', () => {
    const space = getLayoutMetrics(402, 874).space;
    const estimate = settingsAppHeaderEstimate(space);
    const distance = settingsStickyDistance(estimate.y, estimate.height, settingsBarHeight());
    assert.equal(estimate.y, 16);
    assert.equal(estimate.height, 16 * 2 + 44);
    assert.ok(distance >= 40);
    assert.equal(settingsShouldSnap(distance), true);
    assert.equal(settingsShouldSnap(39), false);
    assert.equal(settingsShouldSnap(40), true);
  });

  it('tablet travel is longer and the gate would not use a bar', () => {
    const space = getLayoutMetrics(1180, 820).space;
    const estimate = settingsAppHeaderEstimate(space);
    const distance = settingsStickyDistance(estimate.y, estimate.height, settingsBarHeight());
    assert.ok(distance > settingsStickyDistance(
      settingsAppHeaderEstimate(16).y,
      settingsAppHeaderEstimate(16).height,
      settingsBarHeight(),
    ));
    assert.equal(settingsShouldSnap(distance), true);
  });

  it('Reduce Motion snaps the settings fade', () => {
    const distance = settingsStickyDistance(16, 76, 56);
    assert.equal(resolveCollapseProgress(0, { reduceMotion: true, distance }), 0);
    assert.equal(resolveCollapseProgress(distance, { reduceMotion: true, distance }), 1);
    assert.equal(resolveCollapseProgress(distance * 0.49, { reduceMotion: true, distance }), 0);
  });

  it('never returns a zero or negative distance', () => {
    assert.equal(settingsStickyDistance(0, 0, 56), 1);
    assert.equal(settingsStickyDistance(Number.NaN, 10, 56), 1);
  });
});
