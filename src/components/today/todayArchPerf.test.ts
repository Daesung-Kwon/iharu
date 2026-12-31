import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { performance } from 'node:perf_hooks';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function host(name: string) {
  const Comp = (props: Record<string, unknown>) =>
    React.createElement(name, props, props.children as React.ReactNode);
  Comp.displayName = name;
  return Comp;
}

type PanConfig = {
  onPanResponderGrant?: (evt: unknown, gesture: { dx: number; dy?: number }) => void;
  onPanResponderMove?: (evt: unknown, gesture: { dx: number; dy?: number }) => void;
  onPanResponderRelease?: (evt: unknown, gesture: { dx: number; dy?: number }) => void;
  onPanResponderTerminate?: (evt: unknown, gesture: { dx: number; dy?: number }) => void;
};

let lastPanConfig: PanConfig | null = null;

const rnExports: Record<string, unknown> = {
  __esModule: true,
  View: host('View'),
  Text: host('Text'),
  Pressable: host('Pressable'),
  ScrollView: host('ScrollView'),
  PanResponder: {
    create: (cfg: PanConfig) => {
      lastPanConfig = cfg;
      return { panHandlers: { __panConfig: cfg } };
    },
  },
  StyleSheet: {
    create: <T,>(styles: T): T => styles,
    absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
    absoluteFillObject: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
    flatten: <T,>(style: T): T => style,
  },
  Platform: {
    OS: 'ios',
    select: <T,>(spec: { ios?: T; default?: T }): T | undefined => spec.ios ?? spec.default,
  },
  Animated: {
    View: host('Animated.View'),
    Value: class {
      v: number;
      constructor(v: number) {
        this.v = v;
      }
      interpolate() {
        return '0%';
      }
      setValue(n: number) {
        this.v = n;
      }
    },
    timing: () => ({ start: () => {}, stop: () => {} }),
  },
  Easing: {
    out: <T,>(fn: T): T => fn,
    cubic: (t: number) => t,
    quad: (t: number) => t,
    ease: (t: number) => t,
  },
  AccessibilityInfo: {
    isReduceMotionEnabled: async () => false,
    addEventListener: () => ({ remove: () => {} }),
  },
};
rnExports.default = rnExports;

const SvgComp = host('Svg');
const svgExports: Record<string, unknown> = {
  __esModule: true,
  default: SvgComp,
  Svg: SvgComp,
  Path: host('Path'),
  Line: host('Line'),
  Polygon: host('Polygon'),
  Circle: host('Circle'),
  Rect: host('Rect'),
  G: host('G'),
  Text: host('SvgText'),
  TSpan: host('TSpan'),
  Defs: host('Defs'),
  LinearGradient: host('LinearGradient'),
  Stop: host('Stop'),
  Ellipse: host('Ellipse'),
};

const hapticsMock = {
  __esModule: true,
  selectionAsync: async () => {},
  impactAsync: async () => {},
  notificationAsync: async () => {},
  ImpactFeedbackStyle: { Light: 'Light', Medium: 'Medium', Heavy: 'Heavy' },
  NotificationFeedbackType: { Success: 'Success' },
};

const originalLoad = (
  Module as unknown as { _load: (request: string, parent: unknown, isMain: boolean) => unknown }
)._load;
(Module as unknown as { _load: (request: string, parent: unknown, isMain: boolean) => unknown })._load =
  function load(request: string, parent: unknown, isMain: boolean) {
    if (request === 'react-native') return rnExports;
    if (request === 'react-native-svg') return svgExports;
    if (request === 'expo-haptics') return hapticsMock;
    if (request === '@expo/vector-icons') {
      const Icon = host('Icon');
      return { __esModule: true, Ionicons: Icon, MaterialIcons: Icon, Feather: Icon, default: Icon };
    }
    if (request === '@react-native-async-storage/async-storage') {
      return { __esModule: true, default: { getItem: async () => null, setItem: async () => {} } };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

import { archLayoutInsideScreen, layoutTodayArch } from '../../utils/todayArch';
import type { DialItem } from '../../utils/todayDial';

const DAY: DialItem[] = [
  { id: 'math', name: '수학 문제집', startMin: 9 * 60, endMin: 10 * 60, status: 'completed', category: 'study' },
  { id: 'tkd', name: '태권도', startMin: 10 * 60 + 30, endMin: 12 * 60, status: 'planned', category: 'exercise' },
  { id: 'lunch', name: '점심', startMin: 12 * 60, endMin: 13 * 60, status: 'planned', category: 'meal' },
  { id: 'read', name: '독서', startMin: 14 * 60, endMin: 15 * 60, status: 'planned', category: 'reading' },
  { id: 'play', name: '자유놀이', startMin: 16 * 60, endMin: 17 * 60 + 30, status: 'planned', category: 'play' },
  { id: 'snack', name: '간식', startMin: 17 * 60 + 30, endMin: 18 * 60, status: 'planned', category: 'snack' },
  { id: 'dinner', name: '저녁', startMin: 19 * 60, endMin: 20 * 60, status: 'planned', category: 'meal' },
];

const R28_SHORTS: DialItem[] = [
  { id: 'math', name: '수학', startMin: 10 * 60, endMin: 10 * 60 + 30, status: 'planned', category: 'study' },
  { id: 'read', name: '독서', startMin: 10 * 60 + 30, endMin: 11 * 60, status: 'planned', category: 'reading' },
  { id: 'snack', name: '간식', startMin: 11 * 60, endMin: 11 * 60 + 30, status: 'planned', category: 'snack' },
];

const DAY_SCHEDULES = DAY.map(d => ({
  id: d.id,
  startTime: `${String(Math.floor(d.startMin / 60)).padStart(2, '0')}:${String(d.startMin % 60).padStart(2, '0')}`,
  endTime: `${String(Math.floor(d.endMin / 60)).padStart(2, '0')}:${String(d.endMin % 60).padStart(2, '0')}`,
  status: d.status,
  activity: { name: d.name, category: d.category },
}));

describe('TodayArchDial & TodayDialBoard performance (PR #83)', () => {
  it('computes layoutTodayArch within 16ms per call for r28 and DAY at 375, 393, and 430', () => {
    // Warm up JIT
    layoutTodayArch({
      width: 375,
      items: R28_SHORTS,
      centerMin: 10 * 60 + 40,
      nowMin: 10 * 60 + 40,
      viewingToday: true,
    });

    const cases: Array<{ label: string; width: number; items: DialItem[]; centerMin: number; nowMin: number }> = [
      { label: 'R28 SE 375', width: 375, items: R28_SHORTS, centerMin: 10 * 60 + 40, nowMin: 10 * 60 + 40 },
      { label: 'R28 16 393', width: 393, items: R28_SHORTS, centerMin: 10 * 60 + 40, nowMin: 10 * 60 + 40 },
      { label: 'R28 ProMax 430', width: 430, items: R28_SHORTS, centerMin: 10 * 60 + 40, nowMin: 10 * 60 + 40 },
      { label: 'DAY SE 375', width: 375, items: DAY, centerMin: 11 * 60 + 10, nowMin: 11 * 60 + 10 },
      { label: 'DAY 16 393', width: 393, items: DAY, centerMin: 11 * 60 + 10, nowMin: 11 * 60 + 10 },
      { label: 'DAY ProMax 430', width: 430, items: DAY, centerMin: 11 * 60 + 10, nowMin: 11 * 60 + 10 },
    ];

    for (const c of cases) {
      // Pass a fresh array copy so cold-path layout cost is measured (not just cache hits)
      const freshItems = c.items.map(item => ({ ...item }));
      const t0 = performance.now();
      const layout = layoutTodayArch({
        width: c.width,
        items: freshItems,
        centerMin: c.centerMin,
        nowMin: c.nowMin,
        viewingToday: true,
      });
      const elapsed = performance.now() - t0;
      assert.equal(archLayoutInsideScreen(layout), true, `${c.label} stays inside screen`);
      assert.ok(
        elapsed <= 16,
        `${c.label} layoutTodayArch took ${elapsed.toFixed(2)}ms (budget <= 16ms)`,
      );
    }
  });

  it('completes a 30-frame drag sequence within 150ms total while keeping geometry valid', () => {
    const t0 = performance.now();
    for (let i = 0; i < 30; i += 1) {
      const layout = layoutTodayArch({
        width: 375,
        items: DAY,
        centerMin: 11 * 60 + 10 + i * 2,
        nowMin: 11 * 60 + 10,
        viewingToday: true,
        dragging: true,
      });
      assert.equal(archLayoutInsideScreen(layout), true, `frame ${i} inside screen`);
      assert.ok(layout.slices.length > 0, `frame ${i} has slices`);
    }
    const elapsed = performance.now() - t0;
    assert.ok(
      elapsed <= 150,
      `30-frame drag layoutTodayArch took ${elapsed.toFixed(2)}ms (budget <= 150ms)`,
    );
  });

  it('returns a memoized layoutTodayArch result in under 1ms for identical inputs', () => {
    const first = layoutTodayArch({
      width: 375,
      items: DAY,
      centerMin: 11 * 60 + 10,
      nowMin: 11 * 60 + 10,
      viewingToday: true,
    });
    const t0 = performance.now();
    const second = layoutTodayArch({
      width: 375,
      items: DAY,
      centerMin: 11 * 60 + 10,
      nowMin: 11 * 60 + 10,
      viewingToday: true,
    });
    const elapsed = performance.now() - t0;
    assert.strictEqual(second, first, 'identical inputs should return the memoized ArchLayout reference');
    assert.ok(elapsed < 1, `memoized layoutTodayArch took ${elapsed.toFixed(2)}ms (budget < 1ms)`);
  });

  it('limits TodayDialBoard re-renders and completes a 20-move drag gesture within 100ms', async () => {
    const TodayDialBoardMod = await import('./TodayDialBoard');
    const TodayDialBoard = (
      typeof TodayDialBoardMod.default === 'function'
        ? TodayDialBoardMod.default
        : (TodayDialBoardMod.default as unknown as { default: typeof TodayDialBoardMod.default }).default
    ) as typeof TodayDialBoardMod.default;

    let parentRenders = 0;
    let boardRenders = 0;

    function ParentWrapper() {
      parentRenders += 1;
      return React.createElement(
        React.Profiler,
        {
          id: 'TodayDialBoard',
          onRender: () => {
            boardRenders += 1;
          },
        },
        React.createElement(TodayDialBoard, {
          width: 375,
          height: 600,
          selectedDate: new Date('2026-12-31T11:10:00'),
          items: DAY_SCHEDULES,
          now: new Date('2026-12-31T11:10:00'),
          viewingToday: true,
          completedCount: 1,
          totalCount: DAY_SCHEDULES.length,
          bottomInset: 68,
          onComplete: () => {},
          onUndo: () => {},
          onEdit: () => {},
          onAdd: () => {},
          onOpenDate: () => {},
          tomorrowLabel: '내일 준비하기',
          tomorrowHint: '100별',
          onTomorrow: () => {},
        }),
      );
    }

    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(React.createElement(ParentWrapper));
    });
    assert.ok(tree, 'TodayDialBoard rendered');
    assert.ok(lastPanConfig, 'PanResponder registered');

    const parentBefore = parentRenders;
    const boardBefore = boardRenders;

    const t0 = performance.now();
    act(() => {
      lastPanConfig!.onPanResponderGrant?.({}, { dx: 0 });
    });
    // 20 small pan moves within the same 90-minute slot (태권도 10:30-12:00)
    for (let i = 1; i <= 20; i += 1) {
      act(() => {
        lastPanConfig!.onPanResponderMove?.({}, { dx: -i * 2 });
      });
    }
    act(() => {
      lastPanConfig!.onPanResponderRelease?.({}, { dx: -40 });
    });
    const elapsed = performance.now() - t0;

    const parentDelta = parentRenders - parentBefore;
    const boardDelta = boardRenders - boardBefore;

    assert.equal(parentDelta, 0, `parent (TodayScreen) should not re-render during drag (got ${parentDelta})`);
    assert.ok(
      boardDelta <= 4,
      `TodayDialBoard re-rendered ${boardDelta} times for 20 same-slot pan moves (budget <= 4)`,
    );
    assert.ok(
      elapsed <= 100,
      `20-move drag gesture took ${elapsed.toFixed(2)}ms (budget <= 100ms)`,
    );
  });

  it('switches from 24h overview back to 크게 보기 within 16ms at 375 and 430', async () => {
    const TodayDialBoardMod = await import('./TodayDialBoard');
    const TodayDialBoard = (
      typeof TodayDialBoardMod.default === 'function'
        ? TodayDialBoardMod.default
        : (TodayDialBoardMod.default as unknown as { default: typeof TodayDialBoardMod.default }).default
    ) as typeof TodayDialBoardMod.default;

    for (const width of [375, 430] as const) {
      let tree: TestRenderer.ReactTestRenderer | undefined;
      act(() => {
        tree = TestRenderer.create(
          React.createElement(TodayDialBoard, {
            width,
            height: width === 375 ? 600 : 840,
            selectedDate: new Date('2026-12-31T11:10:00'),
            items: DAY_SCHEDULES,
            now: new Date('2026-12-31T11:10:00'),
            viewingToday: true,
            completedCount: 1,
            totalCount: DAY_SCHEDULES.length,
            bottomInset: 68,
            onComplete: () => {},
            onUndo: () => {},
            onEdit: () => {},
            onAdd: () => {},
            onOpenDate: () => {},
            tomorrowLabel: '내일 준비하기',
            tomorrowHint: '100별',
            onTomorrow: () => {},
          }),
        );
      });

      const findToggleBtn = () =>
        tree!.root.findAll(
          node =>
            node.props?.accessibilityLabel === '24시간' ||
            node.props?.accessibilityLabel === '크게 보기',
        )[0];

      // Switch to 24h overview
      act(() => {
        findToggleBtn().props.onPress();
      });

      // Measure switching back to 크게 보기 (large view)
      const t0 = performance.now();
      act(() => {
        findToggleBtn().props.onPress();
      });
      const elapsed = performance.now() - t0;

      const archNodes = tree!.root.findAll(node => node.props?.testID === 'today-arch-dial');
      assert.ok(archNodes.length > 0, `width ${width}: today-arch-dial rendered after returning to 크게 보기`);
      assert.ok(
        elapsed <= 16,
        `width ${width}: 24h -> 크게 보기 switch took ${elapsed.toFixed(2)}ms (budget <= 16ms)`,
      );
    }
  });
});

