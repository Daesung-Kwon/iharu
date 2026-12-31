import React, { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import ActivityIcon from '../ActivityIcon';
import { HaruSun } from '../icons/HaruSun';
import { categoryColor, categoryTileColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { playSelectionTick } from '../../utils/feedback';
import {
  FOCUS_POP_OUT_PX,
  clampMinute,
  dialHapticCrossed,
  dialLabelMode,
  dialAngle,
  donutSlicePath,
  formatHourTick,
  polarPoint,
  sliceFill,
  slotArcAngles,
  verticalDialGeometry,
  verticalDialVisibleHours,
  verticalDialVisibleSlots,
  verticalHourTickLeft,
  verticalSunLayout,
  wedgeLabelPlacement,
  type DialItem,
} from '../../utils/todayDial';
import type { ClockSide } from '../../utils/clockPosition';

type Props = {
  width: number;
  height: number;
  items: DialItem[];
  focusMin: number;
  nowMin: number;
  side: ClockSide;
  viewingToday: boolean;
  onFocusMin: (minute: number) => void;
};

export default function VerticalRotatingDial({
  width,
  height,
  items,
  focusMin,
  nowMin,
  side,
  viewingToday,
  onFocusMin,
}: Props) {
  const { tokens } = useDesignTheme();
  const geo = verticalDialGeometry({ width, height, side, focusMin });
  const slots = useMemo(() => verticalDialVisibleSlots(items, focusMin), [items, focusMin]);
  const hours = useMemo(() => verticalDialVisibleHours(focusMin), [focusMin]);
  const focusRef = useRef(focusMin);
  focusRef.current = focusMin;
  const startFocus = useRef(focusMin);
  const lastHaptic = useRef(focusMin);
  const pxPerMin = Math.max(1, (geo.radius * Math.PI) / 180 * 0.25);
  const sun = verticalSunLayout({ geo, nowMin, focusMin, side, width, height });

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        startFocus.current = focusRef.current;
        lastHaptic.current = focusRef.current;
      },
      onPanResponderMove: (_, g) => {
        const next = clampMinute(startFocus.current - g.dy / pxPerMin);
        if (dialHapticCrossed(lastHaptic.current, next, items)) {
          playSelectionTick();
          lastHaptic.current = next;
        }
        onFocusMin(next);
      },
    }),
  ).current;

  return (
    <View style={[styles.host, { width, height }]} {...pan.panHandlers} testID="today-vertical-dial">
      <View pointerEvents="none" style={styles.topPad} />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {slots.map((slot) => {
          const arc = slotArcAngles(slot.startMin, slot.endMin, geo.rotationDeg, side);
          const fill = slot.kind === 'empty'
            ? '#F4F6F7'
            : sliceFill(
              slot.item.category,
              categoryTileColor(slot.item.category, tokens) ?? categoryColor(slot.item.category).tile,
            );
          const focused = slot.kind === 'item' && focusMin >= slot.item.startMin && focusMin < slot.item.endMin;
          const outer = focused ? geo.radius + FOCUS_POP_OUT_PX : geo.radius;
          return (
            <Path
              key={`${slot.kind}-${slot.startMin}-${slot.kind === 'item' ? slot.item.id : 'gap'}`}
              d={donutSlicePath(geo.cx, geo.cy, outer, geo.innerRadius, arc.start, arc.start + arc.sweep)}
              fill={fill}
              stroke={focused ? tokens.text.primary : '#FFFFFF'}
              strokeWidth={focused ? 2 : 1}
            />
          );
        })}
      </Svg>

      {hours.map((hour) => {
        const angle = dialAngle(hour * 60, geo.rotationDeg, side);
        const point = polarPoint(geo.cx, geo.cy, geo.radius, angle);
        if (point.y < 0 || point.y > height) return null;
        if (side === 'right' && point.x > geo.cx) return null;
        if (side === 'left' && point.x < geo.cx) return null;
        const left = side === 'right'
          ? Math.min(width - 40, point.x + 4)
          : Math.max(4, point.x - 4 - 36);
        return (
          <Text
            key={`h-${hour}`}
            testID={`vertical-hour-${hour}`}
            style={[
              styles.hour,
              {
                top: point.y - 8,
                left,
                color: tokens.text.muted,
                zIndex: 3,
              },
            ]}
          >
            {formatHourTick(hour)}
          </Text>
        );
      })}

      {slots.map((slot) => {
        if (slot.kind !== 'item') return null;
        const mid = (slot.startMin + slot.endMin) / 2;
        const focused = focusMin >= slot.item.startMin && focusMin < slot.item.endMin;
        const mode = dialLabelMode(slot.item.endMin - slot.item.startMin, focused);
        const labelH = mode === 'full' ? 48 : 28;
        const placed = wedgeLabelPlacement({
          geo,
          side,
          width,
          height,
          midMin: mid,
          focused,
          labelHeight: labelH,
        });
        if (!placed) return null;
        if (sun.visible && Math.hypot(placed.x - (sun.left + 16), placed.y - (sun.top + 16)) < 36) return null;
        const ink = categoryColor(slot.item.category).ink;
        return (
          <View
            key={slot.item.id}
            pointerEvents="none"
            style={[styles.mark, { top: placed.y - (mode === 'full' ? 24 : 12), left: placed.x - 36 }]}
          >
            {slot.item.status === 'completed' ? (
              <View style={styles.doneDot}>
                <Text style={styles.doneCheck}>✓</Text>
              </View>
            ) : (
              <ActivityIcon
                activity={{ emojiKey: slot.item.category ?? 'rest', category: slot.item.category as never }}
                size={24}
                flat
                color={ink}
              />
            )}
            {mode === 'full' ? (
              <Text
                testID={`vertical-wedge-label-${slot.item.id}`}
                style={[styles.markLabel, { color: tokens.text.primary }]}
                numberOfLines={2}
              >
                {slot.item.name}
              </Text>
            ) : null}
          </View>
        );
      })}

      {viewingToday && sun.visible ? (
        <View pointerEvents="none" style={[styles.sunHalo, { top: sun.top - 4, left: sun.left - 4 }]}>
          <View style={styles.sun}>
            <HaruSun mood="happy" size={32} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    overflow: 'visible',
    backgroundColor: 'transparent',
  },
  topPad: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 16,
    backgroundColor: '#FFFFFF',
    zIndex: 6,
  },
  hour: {
    position: 'absolute',
    minWidth: 36,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  mark: {
    position: 'absolute',
    alignItems: 'center',
    width: 96,
  },
  markLabel: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  doneDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0F1419',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneCheck: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sunHalo: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  sun: {
    width: 32,
    height: 32,
  },
});
