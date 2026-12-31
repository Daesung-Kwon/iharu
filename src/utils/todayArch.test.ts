import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ARCH_ACTIVE_WIDTH,
  ARCH_HOUR_MIN_GAP,
  ARCH_SE_DIAMETER,
  ARCH_SE_ROUT,
  ARCH_SE_THICKNESS,
  ARCH_TEXT_CLEARANCE,
  archGeometry,
  archHourLabelMinGap,
  archLayoutInsideScreen,
  archLeaderLineBlocked,
  archLeaderLineCrossesNowMarker,
  archLeaderLineCrossesOuterRim,
  archMarkTextClearance,
  archRectGap,
  hideNextLineForTomorrowCard,
  hideOverviewStageForTomorrowCard,
  layoutTodayArch,
  phoneTodayTabBarOffset,
  tomorrowCardEmphasized,
  tomorrowCardFirstScreen,
} from './todayArch';
import { overviewClockSize, phoneClockViewSize } from './todayDial';
import type { DialItem } from './todayDial';

const DAY: DialItem[] = [
  { id: 'math', name: '수학 문제집', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'snack', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'snack' },
  { id: 'dinner', name: '저녁', startMin: 19 * 60, endMin: 20 * 60, status: 'planned', category: 'meal' },
];

describe('today arch v2 geometry', () => {
  it('sizes the arch from screen width and keeps the SE cap', () => {
    const se = archGeometry(375);
    assert.equal(se.diameter, ARCH_SE_DIAMETER);
    assert.equal(se.rout, ARCH_SE_ROUT);
    assert.equal(se.thickness, ARCH_SE_THICKNESS);
    assert.equal(archGeometry(393).diameter, 361);
    assert.equal(archGeometry(430).diameter, 398);
    assert.equal(archGeometry(393).cx, 196.5);
  });

  it('keeps every slice and label inside the screen at 375, 393, and 430', () => {
    for (const width of [375, 393, 430]) {
      for (const center of [11 * 60 + 10, 12 * 60 + 22, 17 * 60 + 45, 20 * 60 + 30]) {
        const layout = layoutTodayArch({
          width,
          items: DAY,
          centerMin: center,
          nowMin: 11 * 60 + 10,
          viewingToday: true,
        });
        assert.equal(archLayoutInsideScreen(layout), true, `${width} @ ${center}`);
        for (const slice of layout.slices) {
          assert.ok(slice.path.startsWith('M '), slice.key);
        }
      }
    }
  });

  it('keeps at least 8pt between hour labels and uses even hours on SE when needed', () => {
    for (const width of [375, 393, 430]) {
      const layout = layoutTodayArch({
        width,
        items: DAY,
        centerMin: 11 * 60 + 10,
        nowMin: 11 * 60 + 10,
        viewingToday: true,
      });
      const gap = archHourLabelMinGap(layout);
      if (gap != null) assert.ok(gap >= ARCH_HOUR_MIN_GAP, `${width} gap ${gap}`);
      assert.ok(layout.hours.length >= 4, `${width} ticks`);
      if (width === 375) {
        assert.equal(layout.evenHoursOnly, true);
        assert.deepEqual(layout.hours.filter(hour => hour.box).map(hour => hour.text), ['10시', '12시']);
      }
      const twelve = layout.hours.find(hour => hour.text === '12시');
      if (twelve?.box) {
        const geo = layout.geo;
        const corners = [
          [twelve.box.x, twelve.box.y],
          [twelve.box.x + twelve.box.width, twelve.box.y],
          [twelve.box.x, twelve.box.y + twelve.box.height],
          [twelve.box.x + twelve.box.width, twelve.box.y + twelve.box.height],
        ];
        const farthest = Math.max(...corners.map(([x, y]) => Math.hypot(x - geo.cx, y - geo.cy)));
        assert.ok(geo.rin - farthest - 2 >= 4, `${width} 12시 active gap ${geo.rin - farthest - 2}`);
      }
    }
  });

  it('shows a 30-minute slice name inside the slice or on a leader', () => {
    for (const width of [375, 393, 430]) {
      const layout = layoutTodayArch({
        width,
        items: DAY,
        centerMin: 17 * 60 + 45,
        nowMin: 11 * 60 + 10,
        viewingToday: true,
        dragging: true,
      });
      const snack = layout.marks.find(mark => mark.name === '간식');
      assert.ok(snack, `${width} snack mark`);
      assert.equal(snack!.lines.join(''), '간식');
      assert.ok(snack!.placement === 'inside' || snack!.placement === 'leader');
      assert.equal(layout.time.text, '17:45');
      assert.equal(layout.sun, null);
    }
  });

  it('keeps the emphasized tomorrow card on the first screen, including SE 24h', () => {
    const devices = [
      { width: 375, height: 667 },
      { width: 393, height: 852 },
      { width: 430, height: 932 },
    ];
    for (const device of devices) {
      const tab = phoneTodayTabBarOffset(device.width, device.height);
      const clock = overviewClockSize('phone', device.width, device.height);
      const dialView = phoneClockViewSize(clock, device.width);
      assert.ok(dialView >= clock, `${device.width} dial view`);
      if (device.width === 375) {
        assert.equal(tab, 68);
        assert.equal(dialView, 375);
      }
      for (const view of ['zoom', 'overview'] as const) {
        const hideNextLine = hideNextLineForTomorrowCard({
          emphasized: true,
          view,
          width: device.width,
          height: device.height,
        });
        const layout = tomorrowCardFirstScreen({
          width: device.width,
          height: device.height,
          tabBarOffset: tab,
          view,
          emphasized: true,
          hideNextLine,
          allDone: true,
        });
        assert.equal(
          layout.fullyVisible,
          true,
          `${device.width} ${view} card ${layout.cardBottom} tab ${layout.tabTop} dial ${dialView}`,
        );
      }
    }
    assert.equal(tomorrowCardEmphasized({ now: new Date('2026-12-25T20:30:00'), items: DAY }), true);
    assert.equal(hideNextLineForTomorrowCard({ emphasized: true, view: 'overview', width: 375, height: 667 }), true);
    assert.equal(hideOverviewStageForTomorrowCard({ emphasized: true, allDone: true, width: 375, height: 667 }), true);
  });

  it('keeps three consecutive SE 30-minute labels on screen without overlap', () => {
    const shorts: DialItem[] = [
      { id: 'snack', name: '간식', startMin: 16 * 60, endMin: 16 * 60 + 30, status: 'planned', category: 'snack' },
      { id: 'home', name: '숙제', startMin: 16 * 60 + 30, endMin: 17 * 60, status: 'planned', category: 'study' },
      { id: 'rest', name: '휴식', startMin: 17 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'rest' },
    ];
    const layout = layoutTodayArch({
      width: 375,
      items: shorts,
      centerMin: 16 * 60 + 45,
      nowMin: 11 * 60 + 10,
      viewingToday: true,
      dragging: true,
    });
    assert.equal(archLayoutInsideScreen(layout), true);
    assert.equal(layout.marks.length, 3);
    for (const mark of layout.marks) {
      assert.ok(mark.lines.join('').length > 0, mark.name);
      assert.ok(mark.box.x >= 0 && mark.box.x + mark.box.width <= 375, `${mark.name} on screen`);
      assert.ok(mark.box.y >= 0, `${mark.name} top`);
    }
    for (let i = 0; i < layout.marks.length; i += 1) {
      for (let j = i + 1; j < layout.marks.length; j += 1) {
        assert.ok(
          archRectGap(layout.marks[i].box, layout.marks[j].box) >= 0,
          `${layout.marks[i].name} overlaps ${layout.marks[j].name}`,
        );
      }
      for (const hour of layout.hours) {
        if (!hour.box) continue;
        assert.ok(
          archRectGap(layout.marks[i].box, hour.box) >= 0,
          `${layout.marks[i].name} overlaps ${hour.text}`,
        );
      }
    }
  });

  it('uses even hour labels on SE at 10:40 with three 30-minute activities', () => {
    const shorts: DialItem[] = [
      { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'planned', category: 'study' },
      { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
      { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
    ];
    const layout = layoutTodayArch({
      width: 375,
      items: shorts,
      centerMin: 10 * 60 + 40,
      nowMin: 10 * 60 + 40,
      viewingToday: true,
    });
    assert.equal(layout.evenHoursOnly, true);
    const shown = layout.hours.filter(hour => hour.box).map(hour => hour.text);
    assert.equal(shown.includes('9시'), false);
    assert.equal(shown.includes('13시'), false);
    assert.ok(shown.includes('10시'));
    assert.ok(shown.includes('12시'));
    const baseline = layoutTodayArch({
      width: 375,
      items: DAY,
      centerMin: 11 * 60 + 10,
      nowMin: 11 * 60 + 10,
      viewingToday: true,
    });
    assert.equal(baseline.evenHoursOnly, layout.evenHoursOnly);
  });

  it('keeps inside slice text at least 4pt from the slice boundary at 375, 393, and 430', () => {
    const shorts: DialItem[] = [
      { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'planned', category: 'study' },
      { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
      { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
    ];
    for (const width of [375, 393, 430]) {
      const layout = layoutTodayArch({
        width,
        items: shorts,
        centerMin: 10 * 60 + 40,
        nowMin: 10 * 60 + 40,
        viewingToday: true,
      });
      assert.equal(layout.marks.length, 3, `${width} marks`);
      for (const name of ['수학', '독서', '간식']) {
        const mark = layout.marks.find(item => item.name === name);
        assert.ok(mark, `${width} ${name}`);
        assert.equal(mark!.lines.join(''), name);
        if (name === '독서') {
          assert.equal(mark!.placement, 'inside', `${width} active 독서 stays inside`);
          assert.equal(mark!.lines.join(''), '독서');
        }
        if (mark!.placement === 'inside' && mark!.lines.length > 0) {
          const clearance = archMarkTextClearance(layout, mark!);
          assert.ok(
            clearance != null && clearance >= ARCH_TEXT_CLEARANCE,
            `${width} ${name} text clearance ${clearance}`,
          );
          if (mark!.iconSize > 0) {
            assert.ok(mark!.box.height > mark!.textBox.height, `${width} ${name} stacks icon above name`);
            assert.ok(mark!.textBox.y >= mark!.box.y + mark!.iconSize - 0.01, `${width} ${name} name below icon`);
          }
        } else {
          assert.equal(mark!.placement, 'leader');
        }
      }

      const day = layoutTodayArch({
        width,
        items: DAY,
        centerMin: 11 * 60 + 10,
        nowMin: 11 * 60 + 10,
        viewingToday: true,
      });
      for (const mark of day.marks) {
        if (mark.placement !== 'inside' || mark.lines.length === 0) continue;
        const clearance = archMarkTextClearance(day, mark);
        assert.ok(
          clearance != null && clearance >= ARCH_TEXT_CLEARANCE,
          `${width} ${mark.name} day text clearance ${clearance}`,
        );
      }
    }
  });

  it('keeps the active slice name inside and never on a leader', () => {
    const shorts: DialItem[] = [
      { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'planned', category: 'study' },
      { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
      { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
    ];
    for (const width of [375, 393, 430]) {
      const layout = layoutTodayArch({
        width,
        items: shorts,
        centerMin: 10 * 60 + 40,
        nowMin: 10 * 60 + 40,
        viewingToday: true,
      });
      const active = layout.slices.find(slice => slice.active);
      assert.ok(active, `${width} active slice`);
      const mark = layout.marks.find(item => item.id === active!.key);
      assert.ok(mark, `${width} active mark`);
      assert.equal(mark!.placement, 'inside', `${width} active leader`);
      assert.equal(mark!.leader, undefined);
      assert.equal(mark!.lines.join(''), '독서');
      const clearance = archMarkTextClearance(layout, mark!);
      assert.ok(clearance != null && clearance >= ARCH_TEXT_CLEARANCE, `${width} active clearance ${clearance}`);
    }
    const dial = readFileSync(join(process.cwd(), 'src/components/today/TodayArchDial.tsx'), 'utf8');
    assert.ok(dial.includes('strokeWidth={ARCH_ACTIVE_WIDTH * 2}'));
    assert.ok(dial.includes('active-fill-'));
    assert.equal(dial.includes("mark.placement === 'leader' && mark.showDot"), false);
    assert.equal(ARCH_ACTIVE_WIDTH, 2);
  });

  it('never keeps a leader line that crosses the now marker or the arch outer rim', () => {
    const geo = archGeometry(375);
    const acrossTop = {
      x1: geo.cx - 20,
      y1: geo.topPad + 2,
      x2: geo.cx + 70,
      y2: geo.topPad - 2,
    };
    assert.equal(archLeaderLineCrossesOuterRim(geo, acrossTop), true);
    const throughMarker = {
      x1: geo.cx,
      y1: geo.topPad + 8,
      x2: geo.cx,
      y2: geo.topPad - 10,
    };
    assert.equal(archLeaderLineCrossesNowMarker(geo, throughMarker), true);
    assert.equal(archLeaderLineBlocked(geo, acrossTop, true), true);

    const shorts: DialItem[] = [
      { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'planned', category: 'study' },
      { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
      { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
    ];
    const cases: Array<{ width: number; items: DialItem[]; center: number }> = [];
    for (const width of [375, 393, 430]) {
      cases.push({ width, items: shorts, center: 10 * 60 + 40 });
      cases.push({ width, items: DAY, center: 11 * 60 + 10 });
      cases.push({ width, items: DAY, center: 17 * 60 + 45 });
    }
    for (const item of cases) {
      const layout = layoutTodayArch({
        width: item.width,
        items: item.items,
        centerMin: item.center,
        nowMin: item.center,
        viewingToday: true,
      });
      for (const mark of layout.marks) {
        if (mark.leader) {
          assert.equal(
            archLeaderLineBlocked(layout.geo, mark.leader, true),
            false,
            `${item.width} ${mark.name} leader crosses`,
          );
          assert.equal(mark.placement, 'leader');
          assert.ok(mark.lines.join('').length > 0);
          if (mark.dotBox) {
            assert.ok(archRectGap(mark.dotBox, mark.box) >= 0, `${mark.name} dot stays off the leader label`);
          }
        }
        if (mark.lines.length === 0) {
          assert.equal(mark.leader, undefined, `${mark.name} dropped leader`);
          assert.ok(mark.iconSize > 0 || mark.showDot || mark.dotBox, `${mark.name} keeps an icon or dot`);
        }
      }
    }

    const forced: DialItem[] = [
      { id: 'long', name: '자유놀이시간표', startMin: 11 * 60 + 50, endMin: 12 * 60 + 5, status: 'planned', category: 'play' },
      { id: 'now', name: '점심', startMin: 12 * 60 + 5, endMin: 13 * 60, status: 'planned', category: 'meal' },
    ];
    const tight = layoutTodayArch({
      width: 375,
      items: forced,
      centerMin: 12 * 60 + 10,
      nowMin: 12 * 60 + 10,
      viewingToday: true,
    });
    for (const mark of tight.marks) {
      if (mark.leader) {
        assert.equal(archLeaderLineBlocked(tight.geo, mark.leader, true), false, `${mark.name} tight leader`);
      } else if (mark.lines.join('') !== mark.name) {
        assert.ok(mark.iconSize > 0 || mark.showDot || Boolean(mark.dotBox), `${mark.name} fallback glyph`);
        assert.equal(mark.placement, 'inside');
      }
    }
  });
});
