import '../../test/rn-mock';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import DayClockOverviewModule from './DayClockOverview';
import {
  PHONE_OVERVIEW_CLOCK,
  PHONE_WEDGE_DOT,
  overviewClockSize,
  phoneBoxAnnulusGaps,
  phoneBoxBoundaryGap,
  phoneClockGeometry,
  phoneClockViewSize,
  layoutPhoneDayClockMarks,
  formatHourTick,
  type DialItem,
} from '../../utils/todayDial';

const DayClockOverview = (
  typeof DayClockOverviewModule === 'function'
    ? DayClockOverviewModule
    : (DayClockOverviewModule as unknown as { default: typeof DayClockOverviewModule }).default
) as typeof DayClockOverviewModule;

const PHONE_DAY_SEED: DialItem[] = [
  { id: 'math', name: '수학 문제집', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'snack', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'meal' },
  { id: 'dinner', name: '저녁', startMin: 19 * 60, endMin: 20 * 60, status: 'planned', category: 'meal' },
];

type RenderNode = {
  props?: { testID?: string; style?: unknown };
  children?: Array<RenderNode | string> | null;
};

function flattenStyle(style: unknown): Record<string, number> {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  if (typeof style === 'object') return style as Record<string, number>;
  return {};
}

function collect(node: RenderNode | string | null | undefined, testID: string, found: RenderNode[] = []): RenderNode[] {
  if (!node || typeof node === 'string') return found;
  if (node.props?.testID === testID) found.push(node);
  for (const child of node.children ?? []) collect(child, testID, found);
  return found;
}

function boundsOf(node: RenderNode): { x: number; y: number; width: number; height: number } {
  const style = flattenStyle(node.props?.style);
  return {
    x: Number(style.left ?? 0),
    y: Number(style.top ?? 0),
    width: Number(style.width ?? 0),
    height: Number(style.height ?? 0),
  };
}

function renderedGlyphBox(
  mark: { showCheck: boolean; checkX?: number; checkY?: number; iconSize: number; boxes: Array<{ x: number; y: number; width: number; height: number }> },
): { x: number; y: number; width: number; height: number } {
  if (mark.showCheck && mark.checkX != null && mark.checkY != null) {
    return {
      x: mark.checkX - mark.iconSize / 2,
      y: mark.checkY - mark.iconSize / 2,
      width: mark.iconSize,
      height: mark.iconSize,
    };
  }
  return mark.boxes[0];
}

describe('DayClockOverview snack wedge render', () => {
  for (const [width, height] of [[375, 667], [393, 852], [430, 932]] as const) {
    it(`draws a 14pt snack dot and no icon at ${width}pt`, () => {
      const size = overviewClockSize('phone', width, height);
      let tree: TestRenderer.ReactTestRenderer | undefined;
      act(() => {
        tree = TestRenderer.create(
          React.createElement(DayClockOverview, {
            size: size || PHONE_OVERVIEW_CLOCK,
            fitWidth: width,
            items: PHONE_DAY_SEED,
            nowMin: 11 * 60 + 10,
            focusId: 'tkd',
            viewingToday: true,
          }),
        );
      });
      assert.ok(tree);
      const root = tree!.toJSON() as RenderNode;
      const dots = collect(root, 'phone-wedge-dot-snack');
      const icons = collect(root, 'phone-wedge-icon-snack');
      assert.equal(dots.length, 1, `${width} snack dot count`);
      assert.equal(icons.length, 0, `${width} snack icon count`);
      const box = boundsOf(dots[0]);
      assert.equal(box.width, PHONE_WEDGE_DOT);
      assert.equal(box.height, PHONE_WEDGE_DOT);
      const viewSize = phoneClockViewSize(size || PHONE_OVERVIEW_CLOCK, width);
      const gap = phoneBoxBoundaryGap(box, viewSize / 2, viewSize / 2, 17 * 60 + 30, 18 * 60);
      assert.ok(gap >= 2, `${width} snack dot gap ${gap}`);
      act(() => { tree!.unmount(); });
    });
  }

  it('keeps the check on a completed snack wedge', () => {
    const done = PHONE_DAY_SEED.map(item => ({ ...item, status: 'completed' as const }));
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(
        React.createElement(DayClockOverview, {
          size: PHONE_OVERVIEW_CLOCK,
          fitWidth: 375,
          items: done,
          nowMin: 20 * 60,
          focusId: 'dinner',
          viewingToday: true,
        }),
      );
    });
    const root = tree!.toJSON() as RenderNode;
    assert.equal(collect(root, 'phone-wedge-check-snack').length, 1);
    assert.equal(collect(root, 'phone-wedge-icon-snack').length, 0);
    assert.equal(collect(root, 'phone-wedge-dot-snack').length, 0);
    const box = boundsOf(collect(root, 'phone-wedge-check-snack')[0]);
    const viewSize = phoneClockViewSize(PHONE_OVERVIEW_CLOCK, 375);
    const gap = phoneBoxBoundaryGap(box, viewSize / 2, viewSize / 2, 17 * 60 + 30, 18 * 60);
    assert.ok(gap >= 2, `done snack check gap ${gap}`);
    act(() => { tree!.unmount(); });
  });
});

function collectPrefix(node: RenderNode | string | null | undefined, prefix: string, found: RenderNode[] = []): RenderNode[] {
  if (!node || typeof node === 'string') return found;
  if (node.props?.testID?.startsWith(prefix)) found.push(node);
  for (const child of node.children ?? []) collectPrefix(child, prefix, found);
  return found;
}

describe('DayClockOverview glyph annulus render', () => {
  const states = [
    { name: 'now', nowMin: 11 * 60 + 10, focusId: 'tkd', items: PHONE_DAY_SEED },
    { name: 'gap', nowMin: 10 * 60 + 15, focusId: 'tkd', items: PHONE_DAY_SEED },
    {
      name: 'done',
      nowMin: 20 * 60,
      focusId: 'dinner',
      items: PHONE_DAY_SEED.map(item => ({ ...item, status: 'completed' as const })),
    },
  ] as const;

  for (const [width, height] of [[375, 667], [393, 852], [430, 932]] as const) {
    for (const state of states) {
      it(`keeps every ${state.name} glyph 2pt inside the ${width}pt annulus`, () => {
        const size = overviewClockSize('phone', width, height);
        let tree: TestRenderer.ReactTestRenderer | undefined;
        act(() => {
          tree = TestRenderer.create(
            React.createElement(DayClockOverview, {
              size: size || PHONE_OVERVIEW_CLOCK,
              fitWidth: width,
              items: state.items,
              nowMin: state.nowMin,
              focusId: state.focusId,
              viewingToday: true,
            }),
          );
        });
        const root = tree!.toJSON() as RenderNode;
        const glyphs = [
          ...collectPrefix(root, 'phone-wedge-check-'),
          ...collectPrefix(root, 'phone-wedge-icon-'),
          ...collectPrefix(root, 'phone-wedge-dot-'),
        ];
        const labels = collectPrefix(root, 'phone-wedge-label-');
        assert.ok(glyphs.length > 0, `${width} ${state.name} glyphs`);
        assert.ok(labels.length > 0, `${width} ${state.name} labels`);
        const viewSize = phoneClockViewSize(size || PHONE_OVERVIEW_CLOCK, width);
        const geo = phoneClockGeometry(size || PHONE_OVERVIEW_CLOCK, width);
        const marks = layoutPhoneDayClockMarks(size || PHONE_OVERVIEW_CLOCK, state.items, state.focusId, state.nowMin, width);
        const elements: Array<{ id: string; kind: 'mark' | 'text'; box: { x: number; y: number; width: number; height: number }; startMin: number; endMin: number }> = [];
        for (const glyph of glyphs) {
          const id = glyph.props?.testID ?? '';
          const item = state.items.find(entry => id.endsWith(`-${entry.id}`));
          assert.ok(item, id);
          const box = boundsOf(glyph);
          const mark = marks.find(entry => entry.id === item!.id);
          assert.ok(mark, id);
          const rendered = renderedGlyphBox(mark!);
          assert.equal(box.x, rendered.x, `${id} left`);
          assert.equal(box.y, rendered.y, `${id} top`);
          assert.equal(box.width, rendered.width, `${id} width`);
          assert.equal(box.height, rendered.height, `${id} height`);
          elements.push({ id, kind: 'mark', box, startMin: item!.startMin, endMin: item!.endMin });
        }
        for (const label of labels) {
          const id = label.props?.testID ?? '';
          const item = state.items.find(entry => id.includes(`-${entry.id}-`));
          assert.ok(item, id);
          elements.push({ id, kind: 'text', box: boundsOf(label), startMin: item!.startMin, endMin: item!.endMin });
        }
        for (const element of elements) {
          const gaps = phoneBoxAnnulusGaps(element.box, viewSize / 2, viewSize / 2, geo.inner, geo.radius, element.startMin, element.endMin);
          const need = element.kind === 'mark' ? 2 : 0;
          assert.ok(gaps.inner >= need, `${width} ${state.name} ${element.id} inner ${gaps.inner}`);
          assert.ok(gaps.outer >= need, `${width} ${state.name} ${element.id} outer ${gaps.outer}`);
          assert.ok(gaps.boundary >= need, `${width} ${state.name} ${element.id} boundary ${gaps.boundary}`);
          if (element.kind === 'text') {
            assert.ok(gaps.inner > 0 && gaps.outer > 0 && gaps.boundary > 0, `${width} ${state.name} ${element.id} left the wedge`);
          }
        }
        const others = [
          ...collectPrefix(root, 'phone-hour-').map(node => ({ id: node.props?.testID ?? 'hour', kind: 'text' as const, box: boundsOf(node) })),
          ...collect(root, 'phone-sun').map(node => ({ id: 'phone-sun', kind: 'mark' as const, box: boundsOf(node) })),
        ];
        const all = [...elements, ...others];
        for (let i = 0; i < all.length; i += 1) {
          for (let j = i + 1; j < all.length; j += 1) {
            const a = all[i];
            const b = all[j];
            const dx = Math.max(0, Math.max(a.box.x - (b.box.x + b.box.width), b.box.x - (a.box.x + a.box.width)));
            const dy = Math.max(0, Math.max(a.box.y - (b.box.y + b.box.height), b.box.y - (a.box.y + a.box.height)));
            const overlap = dx === 0 && dy === 0 && a.box.x < b.box.x + b.box.width && a.box.x + a.box.width > b.box.x && a.box.y < b.box.y + b.box.height && a.box.y + a.box.height > b.box.y;
            const gap = overlap ? 0 : Math.hypot(dx, dy);
            const need = (a.kind === 'mark') !== (b.kind === 'mark') ? 4 : 2;
            assert.ok(!overlap && gap >= need, `${width} ${state.name} ${a.id} vs ${b.id} gap ${gap}`);
          }
        }
        if (state.name !== 'done') {
          assert.equal(collect(root, 'phone-wedge-dot-snack').length, 1);
          assert.equal(collect(root, 'phone-wedge-icon-snack').length, 0);
        }
        assert.ok(
          collect(root, 'phone-wedge-check-math').length + collect(root, 'phone-wedge-dot-math').length === 1,
          `${width} ${state.name} math mark`,
        );
        act(() => { tree!.unmount(); });
      });
    }
  }

  it('keeps the SE 수학 문제집 check inside the 09:00 start boundary', () => {
    const size = overviewClockSize('phone', 375, 667);
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(
        React.createElement(DayClockOverview, {
          size,
          fitWidth: 375,
          items: PHONE_DAY_SEED,
          nowMin: 11 * 60 + 10,
          focusId: 'tkd',
          viewingToday: true,
        }),
      );
    });
    const root = tree!.toJSON() as RenderNode;
    const checks = [...collect(root, 'phone-wedge-check-math'), ...collect(root, 'phone-wedge-dot-math')];
    assert.equal(checks.length, 1);
    const box = boundsOf(checks[0]);
    assert.ok(box.width > 0 && box.height > 0);
    const viewSize = phoneClockViewSize(size, 375);
    const geo = phoneClockGeometry(size, 375);
    const gaps = phoneBoxAnnulusGaps(box, viewSize / 2, viewSize / 2, geo.inner, geo.radius, 9 * 60, 10 * 60);
    assert.ok(gaps.boundary >= 2, `SE math check crossed the 09:00 boundary by ${gaps.boundary}`);
    assert.ok(gaps.inner >= 2, `SE math check inner ${gaps.inner}`);
    assert.ok(gaps.outer >= 2, `SE math check outer ${gaps.outer}`);
    const labels = collectPrefix(root, 'phone-wedge-label-math-');
    assert.equal(labels.length, 2);
    for (const label of labels) {
      const labelBox = boundsOf(label);
      const labelGaps = phoneBoxAnnulusGaps(labelBox, viewSize / 2, viewSize / 2, geo.inner, geo.radius, 9 * 60, 10 * 60);
      assert.ok(labelGaps.inner > 0, `SE ${label.props?.testID} inner ${labelGaps.inner}`);
      assert.ok(labelGaps.outer > 0, `SE ${label.props?.testID} outer ${labelGaps.outer}`);
      assert.ok(labelGaps.boundary > 0, `SE ${label.props?.testID} boundary ${labelGaps.boundary}`);
      const dx = Math.max(0, Math.max(box.x - (labelBox.x + labelBox.width), labelBox.x - (box.x + box.width)));
      const dy = Math.max(0, Math.max(box.y - (labelBox.y + labelBox.height), labelBox.y - (box.y + box.height)));
      const separated = dx > 0 || dy > 0;
      assert.ok(separated && Math.hypot(dx, dy) >= 4, `SE math check overlaps label`);
    }
    act(() => { tree!.unmount(); });
  });
});

function hourTickGlyphWidth(label: string, fontSize: number): number {
  let width = 0;
  for (const ch of label) width += ch === '시' ? fontSize : fontSize * 0.62;
  return Math.ceil(width);
}

function hourLabelClearance(
  box: { x: number; y: number; width: number; height: number },
  cx: number,
  cy: number,
  radius: number,
): number {
  const corners: Array<[number, number]> = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ];
  return Math.min(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy))) - radius;
}

describe('DayClockOverview hour tick labels', () => {
  for (const [width, height] of [[320, 568], [393, 852]] as const) {
    it(`keeps 0시 6시 12시 18시 outside the ${width}pt ring`, () => {
      const size = overviewClockSize('phone', width, height);
      let tree: TestRenderer.ReactTestRenderer | undefined;
      act(() => {
        tree = TestRenderer.create(
          React.createElement(DayClockOverview, {
            size: size || PHONE_OVERVIEW_CLOCK,
            fitWidth: width,
            items: PHONE_DAY_SEED,
            nowMin: 11 * 60 + 10,
            focusId: 'tkd',
            viewingToday: true,
          }),
        );
      });
      const root = tree!.toJSON() as RenderNode;
      const viewSize = phoneClockViewSize(size || PHONE_OVERVIEW_CLOCK, width);
      const geo = phoneClockGeometry(size || PHONE_OVERVIEW_CLOCK, width);
      for (const hour of [0, 6, 12, 18]) {
        const nodes = collect(root, `phone-hour-${hour}`);
        assert.equal(nodes.length, 1, `${width} hour ${hour}`);
        const style = flattenStyle(nodes[0].props?.style);
        const fontSize = Number(style.fontSize ?? 0);
        assert.ok(fontSize >= 11, `${width} ${formatHourTick(hour)} font ${fontSize}`);
        const text = formatHourTick(hour);
        const glyphWidth = hourTickGlyphWidth(text, fontSize);
        const rendered = boundsOf(nodes[0]);
        assert.ok(rendered.width >= glyphWidth, `${width} ${text} clipped width ${rendered.width} < ${glyphWidth}`);
        const box = {
          x: rendered.x + rendered.width / 2 - glyphWidth / 2,
          y: rendered.y,
          width: glyphWidth,
          height: rendered.height || 16,
        };
        const clearance = hourLabelClearance(box, viewSize / 2, viewSize / 2, geo.radius);
        const background = style.backgroundColor;
        const aboveRing = typeof background === 'string' && background !== 'transparent';
        assert.ok(
          clearance >= 2 || aboveRing,
          `${width} ${text} clearance ${clearance}`,
        );
      }
      act(() => { tree!.unmount(); });
    });
  }
});
