import '../../test/rn-mock';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import TodayDialBoardModule from './TodayDialBoard';
import DayClockOverviewModule from './DayClockOverview';
import {
  PHONE_OVERVIEW_CLOCK,
  layoutTodayMode,
  overviewClockSize,
  phoneBoxAnnulusGaps,
  phoneClockGeometry,
  phoneClockViewSize,
  type DialItem,
} from '../../utils/todayDial';

const TodayDialBoard = (
  typeof TodayDialBoardModule === 'function'
    ? TodayDialBoardModule
    : (TodayDialBoardModule as unknown as { default: typeof TodayDialBoardModule }).default
) as typeof TodayDialBoardModule;

const DayClockOverview = (
  typeof DayClockOverviewModule === 'function'
    ? DayClockOverviewModule
    : (DayClockOverviewModule as unknown as { default: typeof DayClockOverviewModule }).default
) as typeof DayClockOverviewModule;

const LONG_NAME = '쌀뽕하게뚥싸깅';

type RenderNode = {
  props?: { testID?: string; accessibilityLabel?: string; style?: unknown };
  children?: Array<RenderNode | string> | null;
};

function flattenStyle(style: unknown): Record<string, number | string> {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  if (typeof style === 'object') return style as Record<string, number | string>;
  return {};
}

function collectText(node: RenderNode | string | null | undefined, found: string[] = []): string[] {
  if (!node) return found;
  if (typeof node === 'string') {
    found.push(node);
    return found;
  }
  for (const child of node.children ?? []) collectText(child, found);
  return found;
}

function collect(node: RenderNode | string | null | undefined, testID: string, found: RenderNode[] = []): RenderNode[] {
  if (!node || typeof node === 'string') return found;
  if (node.props?.testID === testID) found.push(node);
  for (const child of node.children ?? []) collect(child, testID, found);
  return found;
}

function collectPrefix(node: RenderNode | string | null | undefined, prefix: string, found: RenderNode[] = []): RenderNode[] {
  if (!node || typeof node === 'string') return found;
  if (node.props?.testID?.startsWith(prefix)) found.push(node);
  for (const child of node.children ?? []) collectPrefix(child, prefix, found);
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

function boardProps(width: number, height: number) {
  return {
    width,
    height,
    selectedDate: new Date('2026-12-31T12:22:00+09:00'),
    items: [{
      id: 'rice',
      startTime: '12:20',
      endTime: '14:20',
      status: 'planned',
      activity: { name: LONG_NAME, category: 'meal' },
    }],
    now: new Date('2026-12-31T12:22:00+09:00'),
    viewingToday: true,
    completedCount: 0,
    totalCount: 1,
    clockSide: 'right' as const,
    bottomInset: 83,
    onComplete: () => undefined,
    onUndo: () => undefined,
    onEdit: () => undefined,
    onAdd: () => undefined,
    onOpenDate: () => undefined,
  };
}

describe('phone Today uses the 24h dial', () => {
  for (const [width, height] of [[375, 667], [393, 852], [440, 956]] as const) {
    it(`renders DayClockOverview by default at ${width}pt and has no dial toggle`, () => {
      let tree: TestRenderer.ReactTestRenderer | undefined;
      act(() => {
        tree = TestRenderer.create(React.createElement(TodayDialBoard, boardProps(width, height)));
      });
      const root = tree!.toJSON() as RenderNode;
      assert.equal(collect(root, 'today-day-clock').length, 1, `${width} day clock`);
      assert.equal(collect(root, 'today-vertical-dial').length, 0, `${width} vertical dial`);
      const text = collectText(root).join('');
      assert.equal(text.includes('24시간'), false, `${width} toggle`);
      assert.equal(text.includes('세로 시계'), false, `${width} vertical toggle`);
      assert.ok(text.includes('+ 일정'), `${width} add`);
      act(() => { tree!.unmount(); });
    });
  }
});

describe('single long activity on the 24h ring', () => {
  for (const width of [375, 393, 440] as const) {
    it(`keeps ${LONG_NAME} whole inside the ${width}pt slice`, () => {
      const items: DialItem[] = [{
        id: 'rice',
        name: LONG_NAME,
        startMin: 12 * 60 + 20,
        endMin: 14 * 60 + 20,
        status: 'planned',
        category: 'meal',
      }];
      const size = overviewClockSize('phone', width, width === 375 ? 667 : width === 393 ? 852 : 956);
      let tree: TestRenderer.ReactTestRenderer | undefined;
      act(() => {
        tree = TestRenderer.create(
          React.createElement(DayClockOverview, {
            size: size || PHONE_OVERVIEW_CLOCK,
            fitWidth: width,
            items,
            nowMin: 12 * 60 + 22,
            focusId: 'rice',
            viewingToday: true,
          }),
        );
      });
      const root = tree!.toJSON() as RenderNode;
      const labels = collectPrefix(root, 'phone-wedge-label-rice-');
      const shown = labels.map(label => collectText(label).join('')).join('');
      assert.equal(shown.includes('…'), false);
      assert.equal(shown, LONG_NAME);
      assert.ok(labels.length >= 1 && labels.length <= 2, `${width} lines ${labels.length}`);
      const viewSize = phoneClockViewSize(size || PHONE_OVERVIEW_CLOCK, width);
      const geo = phoneClockGeometry(size || PHONE_OVERVIEW_CLOCK, width);
      const boxes = labels.map(boundsOf);
      for (const box of boxes) {
        const gaps = phoneBoxAnnulusGaps(box, viewSize / 2, viewSize / 2, geo.inner, geo.radius, 12 * 60 + 20, 14 * 60 + 20);
        assert.ok(gaps.inner > 0 && gaps.outer > 0 && gaps.boundary > 0, `${width} label left the slice`);
      }
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i];
          const b = boxes[j];
          const overlap = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
          assert.equal(overlap, false, `${width} label overlap`);
        }
      }
      for (const hour of [0, 6, 12, 18]) {
        assert.equal(collect(root, `phone-hour-${hour}`).length, 1, `${width} hour ${hour}`);
      }
      act(() => { tree!.unmount(); });
    });
  }
});

describe('tomorrow pill clearance', () => {
  it('keeps the 내일 준비 pill 8pt above the tab bar and 16pt from the left edge', () => {
    const source = readFileSync('src/screens/TodayScreen.tsx', 'utf8');
    assert.ok(source.includes('tabBarOffset + 8'), 'pill above tab bar');
    assert.ok(source.includes('marginLeft: 16') || source.includes('paddingHorizontal: 16'), 'pill left inset');
  });
});

describe('tablet Today layout stays put', () => {
  it('keeps 768pt and 834pt on the tablet layouts', () => {
    assert.equal(layoutTodayMode(768, 1024), 'tabletStack');
    assert.equal(layoutTodayMode(834, 1194), 'tabletStack');
    assert.equal(layoutTodayMode(1194, 834), 'tabletSplit');
    const board = readFileSync('src/components/today/TodayDialBoard.tsx', 'utf8');
    assert.ok(board.includes("mode === 'tabletStack'"));
    assert.ok(board.includes("mode === 'tabletSplit'"));
  });
});
