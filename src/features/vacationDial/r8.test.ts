import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dialCircleFitsViewport, focusCamera, overviewCamera } from './camera';
import {
  FOCAL_POP_OUT,
  NIGHT_END_MIN,
  NIGHT_START_MIN,
  dialRadii,
  focalOuterRadius,
  freeTimeProgress,
  minuteInFocalWindow,
  nightArcPath,
  nightArcRadius,
  splitSpanAtMinute,
} from './geometry';
import {
  clockFitForAvailable,
  clockShowsNextBar,
  clockShowsScheduleSummary,
  clockSummaryLineCount,
  focusClipHeight,
} from './layout';
import { FOCUS_TITLE_WIDTH, needleStartRadius, needleTipRadius, separateTitleBoxes } from './labels';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('r8 remaining-time wedge and free-time arc', () => {
  it('splits an active slice at now into elapsed and remaining', () => {
    const split = splitSpanAtMinute(11 * 60 + 30, 12 * 60 + 10, 11 * 60 + 50);
    assert.deepEqual(split.elapsed, { startMin: 11 * 60 + 30, endMin: 11 * 60 + 50 });
    assert.deepEqual(split.remaining, { startMin: 11 * 60 + 50, endMin: 12 * 60 + 10 });
  });

  it('draws a free-time arc from now to the next activity', () => {
    assert.deepEqual(freeTimeProgress(12 * 60 + 37, 13 * 60), {
      startMin: 12 * 60 + 37,
      endMin: 13 * 60,
    });
    assert.equal(freeTimeProgress(12 * 60, 12 * 60), null);
  });
});

describe('r8 focal window and unclipped circle', () => {
  it('pops the current window by 16pt and leaves distant hours flat', () => {
    const { outerR } = dialRadii(300);
    assert.equal(FOCAL_POP_OUT, 16);
    assert.equal(minuteInFocalWindow(12 * 60, 12 * 60 + 20), true);
    assert.equal(minuteInFocalWindow(6 * 60, 12 * 60), false);
    assert.equal(focalOuterRadius(outerR, true, true), outerR + 16);
    assert.equal(focalOuterRadius(outerR, false, true), outerR);
    assert.equal(focalOuterRadius(outerR, true, false), outerR);
  });

  it('keeps the full circle inside SE, 390, and iPad viewports', () => {
    const cases = [
      { width: 343, height: 240, dialSize: 220 },
      { width: 358, height: 346, dialSize: 320 },
      { width: 772, height: 432, dialSize: 400 },
      { width: 640, height: 540, dialSize: 460 },
    ];
    for (const item of cases) {
      const frame = { viewport: { width: item.width, height: item.height }, dialSize: item.dialSize };
      const focus = focusCamera(frame, 12 * 60 + 37, 40);
      const overview = overviewCamera(frame, 12 * 60 + 37);
      assert.equal(dialCircleFitsViewport(focus, frame.viewport), true, `focus ${item.dialSize}`);
      assert.equal(dialCircleFitsViewport(overview, frame.viewport), true, `overview ${item.dialSize}`);
      assert.equal(focusClipHeight(item.dialSize), Math.ceil(item.dialSize * 1.08));
    }
  });
});

describe('r8 night arc and layout modes', () => {
  it('spans the night arc from 21:00 to 06:00 outside the ring', () => {
    assert.equal(NIGHT_START_MIN, 21 * 60);
    assert.equal(NIGHT_END_MIN, 6 * 60);
    const { cx, cy, outerR } = dialRadii(300);
    const radius = nightArcRadius(outerR, true);
    assert.ok(radius > outerR + FOCAL_POP_OUT);
    const path = nightArcPath(cx, cy, radius);
    assert.ok(path.startsWith('M '));
    assert.ok(path.includes(' A '));
  });

  it('keeps SE on the next bar and shows a portrait summary on 390 and iPad portrait', () => {
    assert.equal(clockShowsNextBar(375, 667, 4), true);
    assert.equal(clockShowsScheduleSummary(375, 667, false), false);
    assert.equal(clockShowsScheduleSummary(390, 844, false), true);
    assert.equal(clockShowsNextBar(390, 844, 4), false);
    assert.equal(clockShowsScheduleSummary(820, 1180, false), true);
    assert.equal(clockShowsScheduleSummary(1180, 820, true), false);
    assert.equal(clockSummaryLineCount(390, 844, false), 2);
    assert.equal(clockSummaryLineCount(820, 1180, false), 3);
    assert.equal(clockSummaryLineCount(375, 667, false), 0);
    const se = clockFitForAvailable(375, 667 - 200 - 68, false, 667);
    assert.equal(se.clipHeight, focusClipHeight(se.dialSize));
    assert.ok(se.clipHeight + se.reservedHeight <= 667 - 200 - 68 + 0.5);
  });
});

describe('r9 needle and focal labels', () => {
  it('starts the needle on the inner donut edge, not the center', () => {
    const { innerR, outerR } = dialRadii(300);
    assert.equal(needleStartRadius(innerR), innerR);
    assert.ok(needleStartRadius(innerR) > 0);
    assert.equal(needleTipRadius(outerR, 16), outerR + 16 + 4);
    const dial = readFileSync(join(__dirname, 'VacationDial.tsx'), 'utf8');
    assert.ok(dial.includes('needleStartRadius(innerR)'));
    assert.equal(dial.includes('x1={cx}'), false);
    assert.equal(dial.includes('y1={cy}'), false);
  });

  it('shows outer titles only for slices inside the focal window', () => {
    const now = 13 * 60 + 16;
    assert.equal(minuteInFocalWindow(13 * 60 + 20, now), true);
    assert.equal(minuteInFocalWindow(16 * 60 + 30, now), false);
    const dial = readFileSync(join(__dirname, 'VacationDial.tsx'), 'utf8');
    assert.ok(dial.includes('spanOverlapsFocalWindow(row.slice.startMin, row.slice.endMin, camera.focusMinute)'));
    assert.ok(dial.includes('radii.outerR + pop + 14'));
  });
});

describe('r10 empty center and unclipped focal labels', () => {
  it('hides the donut center label when the day has no activities', () => {
    const dial = readFileSync(join(__dirname, 'VacationDial.tsx'), 'utf8');
    assert.ok(dial.includes('model.activities.length === 0 ? null'));
  });

  it('gives 390 focal labels enough width for six Korean characters and separates neighbors', () => {
    assert.ok(FOCUS_TITLE_WIDTH >= 96);
    const dial = readFileSync(join(__dirname, 'VacationDial.tsx'), 'utf8');
    assert.ok(dial.includes('FOCUS_TITLE_WIDTH'));
    assert.equal(/focusTitleText:[\s\S]*maxWidth: FOCUS_TITLE_WIDTH/.test(dial), false);
    const separated = separateTitleBoxes([
      { id: 'draw', point: { x: 160, y: 280 } },
      { id: 'play', point: { x: 200, y: 280 } },
    ]);
    const draw = separated.find(row => row.id === 'draw');
    const play = separated.find(row => row.id === 'play');
    assert.ok(draw && play);
    assert.ok(play.point.x - draw.point.x >= FOCUS_TITLE_WIDTH + 8);
  });
});
