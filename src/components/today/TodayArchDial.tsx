import React, { memo, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path, Polygon } from 'react-native-svg';
import ActivityIcon from '../ActivityIcon';
import { HaruSun } from '../icons/HaruSun';
import { IhIcon } from '../icons/IhIcon';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import { playSelectionTick } from '../../utils/feedback';
import {
  ARCH_ACTIVE_WIDTH,
  ARCH_EMPTY_DASH,
  ARCH_EMPTY_STROKE,
  ARCH_EMPTY_WIDTH,
  ARCH_HINT_FONT,
  ARCH_HOUR_FONT,
  ARCH_SHORT_DOT,
  ARCH_TICK_WIDTH,
  ARCH_TIME_FONT,
  archNowChipVisible,
  layoutTodayArch,
  snapArchMinute,
  type ArchLayout,
} from '../../utils/todayArch';
import { clampMinute, dialHapticCrossed, formatClock, type DialItem } from '../../utils/todayDial';
import { shouldClaimArchPan } from '../../utils/archGesture';

type Props = {
  width: number;
  items: DialItem[];
  focusMin: number;
  nowMin: number;
  viewingToday: boolean;
  onFocusMin: (minute: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
};

function TodayArchDial({
  width,
  items,
  focusMin,
  nowMin,
  viewingToday,
  onFocusMin,
  onDragStateChange,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const committedMinRef = useRef(focusMin);
  if (!dragging) committedMinRef.current = focusMin;
  const committedMin = committedMinRef.current;

  const layout: ArchLayout = useMemo(
    () => layoutTodayArch({
      width,
      items,
      centerMin: committedMin,
      nowMin,
      viewingToday,
      dragging: dragging || (viewingToday && Math.abs(committedMin - nowMin) >= 1),
    }),
    [width, items, committedMin, nowMin, viewingToday, dragging],
  );
  const focusRef = useRef(focusMin);
  focusRef.current = focusMin;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onFocusMinRef = useRef(onFocusMin);
  onFocusMinRef.current = onFocusMin;
  const onDragStateChangeRef = useRef(onDragStateChange);
  onDragStateChangeRef.current = onDragStateChange;
  const startFocus = useRef(focusMin);
  const dragMinRef = useRef(focusMin);
  const lastHaptic = useRef(focusMin);
  const pxPerMin = Math.max(1, (layout.geo.rout * Math.PI) / 180);
  const pxPerMinRef = useRef(pxPerMin);
  pxPerMinRef.current = pxPerMin;
  const dragShift = useRef(new Animated.Value(0)).current;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) => shouldClaimArchPan(gesture.dx, gesture.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        startFocus.current = focusRef.current;
        dragMinRef.current = focusRef.current;
        lastHaptic.current = focusRef.current;
        dragShift.setValue(0);
        setDragging(true);
        onDragStateChangeRef.current?.(true);
      },
      onPanResponderMove: (_, gesture) => {
        const next = clampMinute(startFocus.current - gesture.dx / pxPerMinRef.current);
        dragMinRef.current = next;
        dragShift.setValue(Math.max(-28, Math.min(28, gesture.dx * 0.15)));
        if (dialHapticCrossed(lastHaptic.current, next, itemsRef.current)) {
          playSelectionTick();
          lastHaptic.current = next;
        }
      },
      onPanResponderRelease: () => {
        dragShift.setValue(0);
        setDragging(false);
        onDragStateChangeRef.current?.(false);
        const snapped = snapArchMinute(dragMinRef.current, itemsRef.current);
        focusRef.current = snapped;
        onFocusMinRef.current(snapped);
      },
      onPanResponderTerminate: () => {
        dragShift.setValue(0);
        setDragging(false);
        onDragStateChangeRef.current?.(false);
      },
    }),
  ).current;

  const showNow = viewingToday && archNowChipVisible(focusMin, nowMin);

  return (
    <View style={[styles.host, { width, height: layout.height }]} testID="today-arch-dial">
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: dragShift }] }]} {...pan.panHandlers}>
        <Svg width={width} height={layout.height}>
          {layout.slices.map(slice => (
            <Path
              key={slice.key}
              d={slice.path}
              fill={slice.fill}
              stroke={slice.dashed ? ARCH_EMPTY_STROKE : '#FFFFFF'}
              strokeWidth={slice.dashed ? ARCH_EMPTY_WIDTH : 1}
              strokeDasharray={slice.dashed ? ARCH_EMPTY_DASH : undefined}
            />
          ))}
          {layout.slices.filter(slice => slice.active).map(slice => (
            <Path
              key={`active-border-${slice.key}`}
              d={slice.path}
              fill="none"
              stroke="#0F1419"
              strokeWidth={ARCH_ACTIVE_WIDTH * 2}
            />
          ))}
          {layout.slices.filter(slice => slice.active).map(slice => (
            <Path
              key={`active-fill-${slice.key}`}
              d={slice.path}
              fill={slice.fill}
            />
          ))}
          {layout.hours.map(hour => (
            <Line
              key={`tick-${hour.hour}-${hour.tick.x1}`}
              x1={hour.tick.x1}
              y1={hour.tick.y1}
              x2={hour.tick.x2}
              y2={hour.tick.y2}
              stroke="#868E96"
              strokeWidth={ARCH_TICK_WIDTH}
            />
          ))}
          {layout.marks.map(mark => mark.leader ? (
            <Line
              key={`leader-${mark.id}`}
              x1={mark.leader.x1}
              y1={mark.leader.y1}
              x2={mark.leader.x2}
              y2={mark.leader.y2}
              stroke="#536471"
              strokeWidth={1}
            />
          ) : null)}
          {viewingToday && !layout.dragging ? (
            <Polygon
              points={`${layout.geo.cx - 5},${layout.geo.topPad - 7} ${layout.geo.cx + 5},${layout.geo.topPad - 7} ${layout.geo.cx},${layout.geo.topPad}`}
              fill="#0F1419"
            />
          ) : null}
        </Svg>
      </Animated.View>

      {layout.marks.map(mark => mark.dotBox ? (
        <View
          key={`dot-${mark.id}`}
          pointerEvents="none"
          style={[
            styles.dot,
            {
              left: mark.dotBox.x,
              top: mark.dotBox.y,
              width: mark.dotBox.width,
              height: mark.dotBox.height,
              borderRadius: mark.dotBox.width / 2,
              backgroundColor: mark.color,
            },
          ]}
        />
      ) : null)}

      {layout.hours.map(hour => hour.box ? (
        <Text
          key={`label-${hour.hour}`}
          pointerEvents="none"
          style={[styles.hour, { left: hour.box.x, top: hour.box.y, width: hour.box.width }]}
        >
          {hour.text}
        </Text>
      ) : null)}

      {layout.marks.map(mark => mark.placement === 'leader' || mark.lines.length > 0 || mark.iconSize > 0 || mark.showCheck ? (
        <View
          key={mark.id}
          pointerEvents="none"
          style={[styles.mark, { left: mark.box.x, top: mark.box.y, width: mark.box.width, height: mark.box.height }]}
        >
          {mark.placement === 'leader' ? null : mark.showCheck ? (
            <View style={styles.check}>
              <Text style={styles.checkText}>✓</Text>
            </View>
          ) : mark.iconSize > 0 ? (
            <ActivityIcon
              activity={{ emojiKey: mark.name === '수면' ? 'nap' : (items.find(item => item.id === mark.id)?.category ?? 'rest'), category: items.find(item => item.id === mark.id)?.category as never }}
              size={mark.iconSize}
              flat
              exact
              color={mark.color}
            />
          ) : null}
          {mark.lines.map(line => (
            <Text key={line} style={[styles.markLabel, { fontSize: mark.fontSize, lineHeight: mark.fontSize, color: '#0F1419' }]}>
              {line}
            </Text>
          ))}
        </View>
      ) : null)}

      {layout.sun ? (
        <View pointerEvents="none" style={[styles.sun, { left: layout.sun.x, top: layout.sun.y, width: layout.sun.size, height: layout.sun.size }]}>
          <HaruSun mood="happy" size={layout.sun.size} />
        </View>
      ) : null}
      <Text pointerEvents="none" style={[styles.time, { top: layout.time.y - 10, width }]}>
        {layout.time.text}
      </Text>

      {layout.hints.map(hint => (
        <Pressable
          key={hint.direction}
          onPress={() => onFocusMin(hint.targetMin)}
          accessibilityRole="button"
          accessibilityLabel={hint.text}
          style={[
            styles.hint,
            {
              left: hint.box.x,
              top: hint.box.y,
              minWidth: Math.max(hint.box.width, MIN_TOUCH_TARGET),
              minHeight: MIN_TOUCH_TARGET,
            },
          ]}
        >
          {hint.direction === 'left' ? (
            <View style={styles.hintFlip}>
              <IhIcon name="ih-chevron" size={16} color="#536471" />
            </View>
          ) : null}
          <Text style={styles.hintText}>{hint.text}</Text>
          {hint.direction === 'right' ? <IhIcon name="ih-chevron" size={16} color="#536471" /> : null}
        </Pressable>
      ))}

      {showNow ? (
        <Pressable
          onPress={() => onFocusMin(nowMin)}
          accessibilityRole="button"
          accessibilityLabel={`지금 ${formatClock(nowMin)}`}
          style={styles.nowChip}
        >
          <Text style={styles.nowChipText}>{`지금 ${formatClock(nowMin)}`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    alignSelf: 'center',
    overflow: 'visible',
  },
  hour: {
    position: 'absolute',
    fontSize: ARCH_HOUR_FONT,
    lineHeight: 16,
    fontWeight: '600',
    color: '#536471',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  mark: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markLabel: {
    fontWeight: '600',
    textAlign: 'center',
  },
  check: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#0F1419',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  dot: {
    position: 'absolute',
    width: ARCH_SHORT_DOT,
    height: ARCH_SHORT_DOT,
    borderRadius: ARCH_SHORT_DOT / 2,
  },
  sun: {
    position: 'absolute',
  },
  time: {
    position: 'absolute',
    left: 0,
    textAlign: 'center',
    fontSize: ARCH_TIME_FONT,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F1419',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#868E96',
    backgroundColor: '#FFFFFF',
  },
  hintFlip: {
    transform: [{ scaleX: -1 }],
  },
  hintText: {
    fontSize: ARCH_HINT_FONT,
    lineHeight: 18,
    fontWeight: '600',
    color: '#0F1419',
  },
  nowChip: {
    position: 'absolute',
    right: 16,
    top: 8,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#0F1419',
    justifyContent: 'center',
  },
  nowChipText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});

export default memo(TodayArchDial);
