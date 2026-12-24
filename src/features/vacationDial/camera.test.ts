import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DIAL_VIEWPORTS,
  FOCUS_SCALE_MAX,
  FOCUS_SCALE_MIN,
  applyCameraPoint,
  cameraForSlice,
  defaultCameraMode,
  fitDialSize,
  focusCamera,
  focusScaleForSlice,
  focusedPointInGoldenZone,
  focusedPointInViewport,
  goldenZonePoint,
  invertCameraPoint,
  overviewCamera,
} from './camera';
import { buildDialModel, dialRadii, minuteToAngle, polarPoint } from './geometry';
import { hitTestDial, pointToMinute } from './hitTest';
import { clockFitForAvailable, clockFitsAvailable, dialLayoutForWindow } from './layout';
import {
  ICON_MIN,
  OVERVIEW_TEXT_MIN,
  FOCUS_TITLE_FONT,
  FOCUS_TITLE_LINE,
  NEEDLE_TITLE_CLEARANCE,
  SLICE_ICON_SIZE,
  focusTitleAnchorId,
  focusTitleCandidateIds,
  nudgeTitleFromNeedle,
  hourLabelRadius,
  iconOverlayOrigin,
  overviewIconFits,
  overviewShowsText,
  sliceChordWidth,
  sliceIconSizeForChord,
  sliceLabelMode,
  sliceSweepDegrees,
} from './labels';
import { clockPortraitSingleColumn, clockShowsBottomBar } from './layout';
import {
  CLOCK_TOGGLE_CLOCK_ICON,
  CLOCK_TOGGLE_LIST_ICON,
  CLOCK_TOGGLE_TO_CLOCK,
  CLOCK_TOGGLE_TO_LIST,
} from './focus';

const frames = Object.entries(DIAL_VIEWPORTS).map(([name, viewport]) => ({
  name,
  viewport,
  dialSize: fitDialSize(viewport),
}));

describe('default camera mode', () => {
  it('zooms in on today and opens overview on other days', () => {
    assert.equal(defaultCameraMode(true), 'focus');
    assert.equal(defaultCameraMode(false), 'overview');
  });
});

describe('overview camera', () => {
  it('keeps scale 1 and no translation', () => {
    for (const frame of frames) {
      const camera = overviewCamera(frame, 9 * 60);
      assert.equal(camera.mode, 'overview');
      assert.equal(camera.scale, 1);
      assert.equal(camera.translateX, 0);
      assert.equal(camera.translateY, 0);
      assert.equal(camera.rotation, 0);
    }
  });
});

describe('Focus Arc camera pan and scale', () => {
  it('keeps focus scale inside 1.65x to 1.85x', () => {
    assert.equal(focusScaleForSlice(30), FOCUS_SCALE_MAX);
    assert.equal(focusScaleForSlice(60), 1.75);
    assert.equal(focusScaleForSlice(240), FOCUS_SCALE_MIN);
  });

  for (const minute of [0, 9 * 60, 12 * 60, 23 * 60 + 55]) {
    it(`pans ${minute} into the upper-center golden zone on every viewport`, () => {
      for (const frame of frames) {
        const camera = focusCamera(frame, minute, 40);
        assert.equal(camera.mode, 'focus');
        assert.ok(camera.scale >= FOCUS_SCALE_MIN && camera.scale <= FOCUS_SCALE_MAX, `${camera.scale}`);
        assert.equal(camera.focusMinute, minute);
        assert.equal(focusedPointInViewport(camera, frame.viewport), true, `${frame.name} @ ${minute}`);
        assert.equal(focusedPointInGoldenZone(camera, frame.viewport), true, `${frame.name} golden @ ${minute}`);
        const zone = goldenZonePoint(frame.viewport);
        assert.equal(camera.frameX, zone.x);
        assert.equal(camera.frameY, zone.y);
        assert.ok(camera.visibleEndMin !== camera.visibleStartMin);
      }
    });
  }

  it('does not leave the focused sector in a corner', () => {
    const frame = frames[0];
    const camera = focusCamera(frame, 9 * 60, 40);
    const naive = overviewCamera(frame, 9 * 60);
    assert.notEqual(camera.translateX, naive.translateX);
    assert.ok(Math.abs(camera.translateX) > 1 || Math.abs(camera.translateY) > 1);
  });
});

describe('camera invert and hit test', () => {
  it('round-trips a dial point through the focus transform', () => {
    const frame = frames[0];
    const camera = focusCamera(frame, 9 * 60, 40);
    const originX = (frame.viewport.width - frame.dialSize) / 2;
    const originY = (frame.viewport.height - frame.dialSize) / 2;
    const { cx, cy, outerR, innerR } = dialRadii(frame.dialSize);
    const point = polarPoint(cx, cy, (outerR + innerR) / 2, minuteToAngle(9 * 60));
    const screen = applyCameraPoint(originX + point.x, originY + point.y, camera, frame.viewport);
    const back = invertCameraPoint(screen.x, screen.y, camera, frame.viewport);
    assert.ok(Math.abs(back.x - (originX + point.x)) < 0.01);
    assert.ok(Math.abs(back.y - (originY + point.y)) < 0.01);
  });

  it('hits the focused activity after zoom', () => {
    const frame = frames[1];
    const model = buildDialModel([
      { id: 'hw', startTime: '09:00', endTime: '09:40', name: '숙제하기', category: 'study' },
    ]);
    const slice = model.activities[0];
    const camera = cameraForSlice(frame, slice);
    const originX = (frame.viewport.width - frame.dialSize) / 2;
    const originY = (frame.viewport.height - frame.dialSize) / 2;
    const { cx, cy, outerR, innerR } = dialRadii(frame.dialSize);
    const point = polarPoint(cx, cy, (outerR + innerR) / 2, slice.midAngle);
    const screen = applyCameraPoint(originX + point.x, originY + point.y, camera, frame.viewport);
    const hit = hitTestDial({
      x: screen.x,
      y: screen.y,
      model,
      camera,
      viewport: frame.viewport,
    });
    assert.equal(hit?.sourceId, 'hw');
  });

  it('reads 00:00 from the top of an untransformed dial', () => {
    const size = 280;
    const { cx, cy, outerR, innerR } = dialRadii(size);
    const top = polarPoint(cx, cy, (outerR + innerR) / 2, 0);
    const hit = pointToMinute(top.x, top.y, size);
    assert.ok(hit);
    assert.ok(Math.abs((hit?.minute ?? 99) - 0) < 1 || Math.abs((hit?.minute ?? 0) - 1440) < 1);
  });
});

describe('label thresholds', () => {
  it('treats 90 minutes as 22.5 degrees', () => {
    assert.equal(OVERVIEW_TEXT_MIN, 90);
    assert.equal(sliceSweepDegrees(90), 22.5);
    assert.equal(ICON_MIN, 30);
  });

  it('shows icon and text in overview only at 90 minutes or longer', () => {
    assert.equal(overviewShowsText(90), true);
    assert.equal(overviewShowsText(89), false);
    assert.equal(sliceLabelMode({ durationMin: 90, scale: 1, isFocused: false }), 'icon-text');
    assert.equal(sliceLabelMode({ durationMin: 45, scale: 1, isFocused: false }), 'icon');
    assert.equal(sliceLabelMode({ durationMin: 20, scale: 1, isFocused: false }), 'none');
  });

  it('shows labels down to 30 minutes when zoomed to 1.7x or more', () => {
    assert.equal(sliceLabelMode({ durationMin: 30, scale: 1.75, isFocused: true }), 'callout');
    assert.equal(sliceLabelMode({ durationMin: 30, scale: 1.75, isFocused: false }), 'callout');
    assert.equal(sliceLabelMode({ durationMin: 20, scale: 1.75, isFocused: false }), 'none');
    assert.equal(sliceLabelMode({ durationMin: 90, scale: 1.75, isFocused: true, iconRadius: 160 }), 'icon-text');
  });

  it('keeps the 12 hour label outside a popped-out slice', () => {
    const { outerR, labelR } = dialRadii(300);
    const cleared = hourLabelRadius(outerR, labelR, 8, 300);
    assert.ok(cleared >= outerR + 8 + 18);
    assert.ok(cleared - (outerR + 8 + 2 + 3.5) >= 8);
    assert.ok(cleared + 8 <= 150);
  });

  it('keeps 12 clear of the needle dot and inside the dial on phone and iPad sizes', () => {
    for (const size of [175, 200, 280, 300, 320, 480]) {
      const { outerR, labelR } = dialRadii(size);
      const hourR = hourLabelRadius(outerR, labelR, 8, size);
      const needleOuter = outerR + 8 + 2 + 3.5;
      assert.ok(hourR - needleOuter >= 8, `size ${size}`);
      assert.ok(hourR + 8 <= size / 2 + 0.01, `size ${size} clips 12`);
    }
  });

  it('centers a 16px icon on the polar point', () => {
    const origin = iconOverlayOrigin({ x: 100, y: 80 }, SLICE_ICON_SIZE);
    assert.equal(origin.left, 92);
    assert.equal(origin.top, 72);
    assert.equal(origin.left + SLICE_ICON_SIZE / 2, 100);
    assert.equal(origin.top + SLICE_ICON_SIZE / 2, 80);
  });

  it('hides an overview icon when the slice chord is not wider than icon plus 8pt', () => {
    const { outerR, innerR } = dialRadii(300);
    const midR = (outerR + innerR) / 2;
    assert.ok(sliceChordWidth(midR, 30) <= SLICE_ICON_SIZE + 8);
    assert.equal(overviewIconFits(midR, 30), false);
    assert.equal(sliceLabelMode({ durationMin: 30, scale: 1, isFocused: false, iconRadius: midR }), 'none');
    assert.equal(overviewIconFits(midR, 90), true);
    assert.equal(sliceLabelMode({ durationMin: 90, scale: 1, isFocused: false, iconRadius: midR }), 'icon-text');
  });

  it('clamps a compact SE icon so it stays inside the slice chord', () => {
    const { outerR, innerR } = dialRadii(175);
    const midR = (outerR + innerR) / 2;
    const scale = 1.75;
    const chord60 = sliceChordWidth(midR, 60);
    const size60 = sliceIconSizeForChord(chord60, scale);
    assert.ok(chord60 * scale >= 12);
    assert.ok(size60 != null);
    assert.ok(size60 <= chord60 - 4 / scale);
    assert.ok(size60 * scale <= chord60 * scale - 4);
    assert.ok(size60 * scale <= SLICE_ICON_SIZE);
    const chord40 = sliceChordWidth(midR, 40);
    assert.equal(sliceIconSizeForChord(chord40, scale), null);
    const wide = sliceChordWidth(((dialRadii(320).outerR + dialRadii(320).innerR) / 2), 60);
    assert.equal(sliceIconSizeForChord(wide, 1), SLICE_ICON_SIZE);
  });

  it('picks the next activity title when free time leaves focusedId empty', () => {
    const activities = [
      { id: 'move', startMin: 11 * 60 + 30, durationMin: 40 },
      { id: 'draw', startMin: 13 * 60, durationMin: 40 },
      { id: 'play', startMin: 15 * 60, durationMin: 60 },
    ];
    assert.equal(focusTitleAnchorId({ focusedId: null, activities, nowMin: 12 * 60 + 12 }), 'draw');
    assert.equal(focusTitleAnchorId({ focusedId: 'gap-noon', activities, nowMin: 12 * 60 + 12 }), 'draw');
    assert.equal(focusTitleAnchorId({ focusedId: 'move', activities, nowMin: 11 * 60 + 40 }), 'move');
    const titles = focusTitleCandidateIds({
      anchorId: 'draw',
      activities,
      neighborIds: ['play'],
    });
    assert.deepEqual(titles, ['draw', 'play']);
  });

  it('keeps zoom-in titles at a native font size and clear of the needle dot', () => {
    assert.ok(FOCUS_TITLE_FONT >= 11);
    assert.ok(FOCUS_TITLE_LINE >= FOCUS_TITLE_FONT);
    const dial = readFileSync(join(__dirname, 'VacationDial.tsx'), 'utf8');
    assert.ok(dial.includes('testID="vacation-dial-titles"'));
    assert.ok(dial.includes('fontSize: FOCUS_TITLE_FONT'));
    assert.equal(dial.includes('1 / Math.max(1, camera.scale)'), false);
    const nudged = nudgeTitleFromNeedle({ x: 140, y: 100 }, { x: 168, y: 100 });
    const titleRight = nudged.x + 38;
    assert.ok(168 - titleRight >= NEEDLE_TITLE_CLEARANCE);
  });
});

describe('responsive dial layout', () => {
  it('caps compact phones and uses 16pt padding', () => {
    const se = dialLayoutForWindow(375, 667);
    assert.equal(se.pad, 16);
    assert.equal(se.dialSize, 300);
    assert.equal(se.twoColumn, false);
    const compact = dialLayoutForWindow(390, 844);
    assert.equal(compact.dialSize, 320);
  });

  it('uses a mandatory 2-column split on iPad landscape', () => {
    const land = dialLayoutForWindow(1180, 820);
    assert.equal(land.twoColumn, true);
    assert.equal(land.pad, 24);
    assert.equal(land.dialShare, 0.58);
    assert.equal(land.panelShare, 0.42);
    assert.ok(land.dialSize >= 460 && land.dialSize <= 500);
  });

  it('fits dial, focus block, and bottom bar in the SE height above the tab bar', () => {
    const available = 667 - 200 - 68;
    const fit = clockFitForAvailable(375, available, false, 667);
    assert.equal(clockFitsAvailable(fit, available), true);
    assert.ok(fit.dialSize <= 300);
    assert.ok(fit.clipHeight + fit.reservedHeight <= available);
    assert.ok(available - (fit.clipHeight + fit.reservedHeight) >= 0);
    const roomy = clockFitForAvailable(390, 844 - 220 - 80, false, 844);
    assert.ok(fit.dialSize <= roomy.dialSize);
    const empty = clockFitForAvailable(375, available, true, 667);
    assert.equal(clockFitsAvailable(empty, available), true);
    assert.ok(empty.reservedHeight >= 148 + 44);
  });

  it('uses one clock column on iPad portrait and hides the empty bottom bar', () => {
    assert.equal(clockPortraitSingleColumn(820, true), true);
    assert.equal(clockPortraitSingleColumn(820, false), false);
    assert.equal(clockPortraitSingleColumn(1180, true), false);
    assert.equal(clockShowsBottomBar(0), false);
    assert.equal(clockShowsBottomBar(3), true);
    assert.equal(CLOCK_TOGGLE_LIST_ICON, 'ih-document');
    assert.equal(CLOCK_TOGGLE_CLOCK_ICON, 'ih-today');
    assert.equal(CLOCK_TOGGLE_TO_LIST, '목록으로 보기');
    assert.equal(CLOCK_TOGGLE_TO_CLOCK, '시계로 보기');
  });

  it('fits the iPad landscape dial and bottom bar in the left column height', () => {
    const available = 820 - 88 - 84;
    const fit = clockFitForAvailable(1180, available, false);
    assert.equal(fit.twoColumn, true);
    assert.equal(clockFitsAvailable(fit, available), true);
    assert.ok(fit.clipHeight + fit.reservedHeight <= available);
  });
});
