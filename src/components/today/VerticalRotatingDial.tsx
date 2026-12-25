import React, { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import ActivityIcon from '../ActivityIcon';
import { HaruSun } from '../icons/HaruSun';
import { categoryColor, categoryTileColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { playSelectionTick } from '../../utils/feedback';
import {
  MINUTES_PER_DAY,
  buildDaySlots,
  clampMinute,
  dialHapticCrossed,
  dialLabelMode,
  dialAngle,
  donutSlicePath,
  formatHourTick,
  polarPoint,
  sliceFill,
  sunClearancePx,
  verticalDialGeometry,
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
  const slots = useMemo(() => buildDaySlots(items), [items]);
  const focusRef = useRef(focusMin);
  focusRef.current = focusMin;
  const startFocus = useRef(focusMin);
  const lastHaptic = useRef(focusMin);
  const pxPerMin = Math.max(1, (geo.radius * Math.PI) / 180 * 0.25);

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

  const hours = [];
  for (let hour = 0; hour < 24; hour += 1) hours.push(hour);

  return (
    <View style={[styles.host, { width, height }]} {...pan.panHandlers} testID="today-vertical-dial">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {slots.map((slot) => {
          const start = dialAngle(slot.startMin, geo.rotationDeg);
          const fill = slot.kind === 'empty'
            ? '#F4F6F7'
            : sliceFill(
              slot.item.category,
              categoryTileColor(slot.item.category, tokens) ?? categoryColor(slot.item.category).tile,
            );
          const focused = focusMin >= slot.startMin && focusMin < slot.endMin;
          return (
            <Path
              key={`${slot.kind}-${slot.startMin}`}
              d={donutSlicePath(geo.cx, geo.cy, geo.radius, geo.innerRadius, start, start + ((slot.endMin - slot.startMin) / MINUTES_PER_DAY) * 360)}
              fill={fill}
              stroke={focused && slot.kind === 'item' ? tokens.text.primary : '#FFFFFF'}
              strokeWidth={focused && slot.kind === 'item' ? 2 : 1}
            />
          );
        })}
      </Svg>

      {hours.map((hour) => {
        const angle = dialAngle(hour * 60, geo.rotationDeg);
        const point = polarPoint(geo.cx, geo.cy, geo.radius - 20, angle);
        if (point.y < -8 || point.y > height + 8) return null;
        if (side === 'right' && point.x < width * 0.5) return null;
        if (side === 'left' && point.x > width * 0.5) return null;
        return (
          <Text
            key={`h-${hour}`}
            style={[
              styles.hour,
              {
                top: point.y - 8,
                left: side === 'right' ? width * 0.58 : 8,
                color: tokens.text.muted,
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
        const angle = dialAngle(mid, geo.rotationDeg);
        const point = polarPoint(geo.cx, geo.cy, (geo.radius + geo.innerRadius) / 2, angle);
        if (point.y < 0 || point.y > height) return null;
        const focused = focusMin >= slot.startMin && focusMin < slot.endMin;
        const mode = dialLabelMode(slot.endMin - slot.startMin, focused);
        const ink = categoryColor(slot.item.category).ink;
        const left = side === 'right'
          ? Math.max(width * 0.64, Math.min(point.x - 28, width - 72))
          : Math.max(8, Math.min(point.x - 28, width * 0.28));
        return (
          <View
            key={slot.item.id}
            pointerEvents="none"
            style={[styles.mark, { top: point.y - (mode === 'full' ? 24 : 12), left }]}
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
              <Text style={[styles.markLabel, { color: tokens.text.primary }]} numberOfLines={1}>
                {slot.item.name}
              </Text>
            ) : null}
          </View>
        );
      })}

      {viewingToday ? (
        <View
          pointerEvents="none"
          style={[
            styles.sun,
            {
              top: polarPoint(geo.cx, geo.cy, geo.radius + sunClearancePx(), dialAngle(nowMin, geo.rotationDeg)).y - 16,
              left: polarPoint(geo.cx, geo.cy, geo.radius + sunClearancePx(), dialAngle(nowMin, geo.rotationDeg)).x - 16,
            },
          ]}
        >
          <HaruSun mood="happy" size={32} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  hour: {
    position: 'absolute',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  mark: {
    position: 'absolute',
    alignItems: 'center',
    width: 64,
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
  sun: {
    position: 'absolute',
    width: 32,
    height: 32,
  },
});
