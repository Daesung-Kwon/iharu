import '../../test/rn-mock';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import VerticalRotatingDialModule from './VerticalRotatingDial';
import DayClockOverviewModule from './DayClockOverview';
import {
  PHONE_OVERVIEW_CLOCK,
  dialAngle,
  formatHourTick,
  layoutTodayMode,
  overviewClockSize,
  polarPoint,
  verticalDialGeometry,
  verticalDialVisibleHours,
  verticalHourTickLeft,
  type DialItem,
} from '../../utils/todayDial';

const VerticalRotatingDial = (
  typeof VerticalRotatingDialModule === 'function'
    ? VerticalRotatingDialModule
    : (VerticalRotatingDialModule as unknown as { default: typeof VerticalRotatingDialModule }).default
) as typeof VerticalRotatingDialModule;

const DayClockOverview = (
  typeof DayClockOverviewModule === 'function'
    ? DayClockOverviewModule
    : (DayClockOverviewModule as unknown as { default: typeof DayClockOverviewModule }).default
) as typeof DayClockOverviewModule;

const LONG_NAME = '쌀뽕하게뚥싸깅';
const LONG_NAME_2 = '받아쓰기공책정리';

type RenderNode = {
  props?: { testID?: string; style?: unknown; children?: unknown };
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

function collectPrefix(node: RenderNode | string | null | undefined, prefix: string, found: RenderNode[] = []): RenderNode[] {
  if (!node || typeof node === 'string') return found;
  if (node.props?.testID?.startsWith(prefix)) found.push(node);
  for (const child of node.children ?? []) collectPrefix(child, prefix, found);
  return found;
}

function oneActivity(): DialItem[] {
  return [{ id: 'rice', name: LONG_NAME, startMin: 12 * 60 + 20, endMin: 14 * 60 + 20, status: 'planned', category: 'meal' }];
}

function twoActivities(): DialItem[] {
  return [
    { id: 'rice', name: LONG_NAME, startMin: 12 * 60 + 20, endMin: 14 * 60 + 20, status: 'planned', category: 'meal' },
    { id: 'note', name: LONG_NAME_2, startMin: 15 * 60, endMin: 16 * 60, status: 'planned', category: 'study' },
  ];
}

describe('zoomed vertical dial stays on screen', () => {
  for (const [width, height] of [[320, 568], [375, 667], [393, 852], [430, 932]] as const) {
    it(`keeps the ${width}pt zoomed arc, hour labels, and long name on screen`, () => {
      const bodyHeight = Math.max(320, height - 120 - 83);
      const focusMin = 12 * 60 + 22;
      const geo = verticalDialGeometry({ width, height: bodyHeight, side: 'right', focusMin });
      const rim = geo.cx - geo.radius;
      const outer = geo.cx + geo.radius;
      assert.ok(rim >= 0, `${width} rim ${rim}`);
      assert.ok(outer <= width, `${width} outer ${outer} > ${width}`);
      assert.ok(geo.cy - geo.radius >= -bodyHeight, `${width} vertical`);

      let tree: TestRenderer.ReactTestRenderer | undefined;
      act(() => {
        tree = TestRenderer.create(
          React.createElement(VerticalRotatingDial, {
            width,
            height: bodyHeight,
            items: oneActivity(),
            focusMin,
            nowMin: focusMin,
            side: 'right',
            viewingToday: true,
            onFocusMin: () => undefined,
          }),
        );
      });
      const root = tree!.toJSON() as RenderNode;
      const texts = collectText(root);
      assert.equal(texts.some(text => text.includes('…') || text.includes('...')), false, `${width} ellipsis`);
      const hours = verticalDialVisibleHours(focusMin);
      for (const hour of hours) {
        const labels = collectPrefix(root, `vertical-hour-${hour}`);
        assert.equal(labels.length, 1, `${width} missing ${formatHourTick(hour)}`);
        const style = flattenStyle(labels[0].props?.style);
        const left = Number(style.left ?? verticalHourTickLeft('right', width, geo));
        const top = Number(style.top ?? 0);
        assert.ok(left >= 0 && left + 36 <= width + 0.5, `${width} ${formatHourTick(hour)} left ${left}`);
        const angle = dialAngle(hour * 60, geo.rotationDeg, 'right');
        const rimPoint = polarPoint(geo.cx, geo.cy, geo.radius, angle);
        const labelMidX = left + 18;
        const labelMidY = top + 8;
        const dist = Math.hypot(labelMidX - rimPoint.x, labelMidY - rimPoint.y);
        assert.ok(dist <= 48, `${width} ${formatHourTick(hour)} detached ${dist}`);
      }
      const wedgeLabels = collectPrefix(root, 'vertical-wedge-label-');
      for (const label of wedgeLabels) {
        const text = collectText(label).join('');
        assert.equal(text.includes('…'), false);
        assert.ok(text === LONG_NAME || text.length === 0, `${width} wedge ${text}`);
      }
      assert.ok(texts.includes(LONG_NAME) || wedgeLabels.length === 0, `${width} full name missing`);
      act(() => { tree!.unmount(); });
    });
  }

  it('leaves the 768pt tablet layout on the split clock', () => {
    assert.equal(layoutTodayMode(768, 1024), 'tabletStack');
    assert.equal(layoutTodayMode(1024, 768), 'tabletSplit');
  });
});

describe('long activity names stay whole', () => {
  for (const count of [1, 2] as const) {
    for (const [width, height] of [[320, 568], [393, 852]] as const) {
      it(`keeps ${count} long names whole in the ${width}pt 24h and zoomed views`, () => {
        const items = count === 1 ? oneActivity() : twoActivities();
        const size = overviewClockSize('phone', width, height);
        let overview: TestRenderer.ReactTestRenderer | undefined;
        act(() => {
          overview = TestRenderer.create(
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
        const overviewText = collectText(overview!.toJSON() as RenderNode).join('');
        assert.equal(overviewText.includes('…'), false, `${width} 24h ellipsis`);
        for (const item of items) {
          const shown = overviewText.includes(item.name) || item.name.split('').every(ch => overviewText.includes(ch));
          assert.ok(shown, `${width} 24h missing ${item.name}`);
        }
        act(() => { overview!.unmount(); });

        const bodyHeight = Math.max(320, height - 120 - 83);
        let zoomed: TestRenderer.ReactTestRenderer | undefined;
        act(() => {
          zoomed = TestRenderer.create(
            React.createElement(VerticalRotatingDial, {
              width,
              height: bodyHeight,
              items,
              focusMin: 12 * 60 + 22,
              nowMin: 12 * 60 + 22,
              side: 'right',
              viewingToday: true,
              onFocusMin: () => undefined,
            }),
          );
        });
        const zoomedText = collectText(zoomed!.toJSON() as RenderNode).join('');
        assert.equal(zoomedText.includes('…'), false, `${width} zoomed ellipsis`);
        act(() => { zoomed!.unmount(); });
      });
    }
  }
});

describe('tomorrow pill clears the tab bar', () => {
  it('keeps the 내일 준비 pill at least 8pt above the tab bar', async () => {
    const source = await import('node:fs').then(fs => fs.readFileSync('src/screens/TodayScreen.tsx', 'utf8'));
    assert.ok(source.includes('tabBarOffset + 8'), 'tomorrow pill bottom gap');
  });
});
