import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import ActivityIcon from '../ActivityIcon';
import { HaruSun } from '../icons/HaruSun';
import { categoryColor, categoryTileColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import {
  MINUTES_PER_DAY,
  SLEEP_LABEL,
  SLEEP_SLICE_FILL,
  clockRenderSlots,
  dialLabelMode,
  donutSlicePath,
  formatHourTick,
  minuteToAngleDeg,
  polarPoint,
  sliceFill,
  sunClearancePx,
  type DialItem,
} from '../../utils/todayDial';

type Props = {
  size: number;
  items: DialItem[];
  nowMin: number;
  focusId?: string | null;
  viewingToday: boolean;
  center?: React.ReactNode;
  onPressItem?: (id: string) => void;
};

const HOURS = [0, 6, 12, 18];

export default function DayClockOverview({
  size,
  items,
  nowMin,
  focusId,
  viewingToday,
  center,
  onPressItem,
}: Props) {
  const { tokens } = useDesignTheme();
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.38;
  const inner = radius * 0.62;
  const slots = useMemo(() => clockRenderSlots(items), [items]);
  const sun = polarPoint(cx, cy, radius + sunClearancePx() + 10, minuteToAngleDeg(nowMin));

  return (
    <View style={{ width: size, height: size, overflow: 'visible' }} testID="today-day-clock">
      <Svg width={size} height={size}>
        {slots.map((slot) => {
          const start = minuteToAngleDeg(slot.startMin);
          const sweep = ((slot.endMin - slot.startMin) / MINUTES_PER_DAY) * 360;
          const fill = slot.kind === 'empty'
            ? (slot.sleep ? SLEEP_SLICE_FILL : '#F4F6F7')
            : sliceFill(
              slot.item.category,
              categoryTileColor(slot.item.category, tokens) ?? categoryColor(slot.item.category).tile,
            );
          const focused = slot.kind === 'item' && slot.item.id === focusId;
          return (
            <Path
              key={`${slot.kind}-${slot.startMin}`}
              d={donutSlicePath(cx, cy, radius, inner, start, start + sweep)}
              fill={fill}
              stroke={focused ? tokens.text.primary : '#FFFFFF'}
              strokeWidth={focused ? 2 : 1}
              onPress={slot.kind === 'item' ? () => onPressItem?.(slot.item.id) : undefined}
            />
          );
        })}
      </Svg>

      {HOURS.map((hour) => {
        const point = polarPoint(cx, cy, radius + 16, minuteToAngleDeg(hour * 60));
        return (
          <Text
            key={hour}
            style={[styles.hour, { left: point.x - 16, top: point.y - 8, color: tokens.text.muted }]}
          >
            {formatHourTick(hour)}
          </Text>
        );
      })}

      {slots.map((slot) => {
        if (slot.kind === 'empty' && slot.sleep && slot.endMin - slot.startMin >= 60) {
          const mid = (slot.startMin + slot.endMin) / 2;
          const point = polarPoint(cx, cy, (radius + inner) / 2, minuteToAngleDeg(mid > 24 * 60 ? mid - 24 * 60 : mid));
          return (
            <Text
              key={`sleep-${slot.startMin}`}
              style={[styles.sleepLabel, { left: point.x - 28, top: point.y - 8, color: tokens.text.secondary }]}
            >
              {SLEEP_LABEL}
            </Text>
          );
        }
        if (slot.kind !== 'item') return null;
        const mid = (slot.startMin + slot.endMin) / 2;
        const compactClock = size <= 330;
        const labelRadius = (radius + inner) / 2 + (compactClock ? 4 : 0);
        const point = polarPoint(cx, cy, labelRadius, minuteToAngleDeg(mid));
        const focused = slot.item.id === focusId;
        const mode = dialLabelMode(slot.endMin - slot.startMin, focused || slot.endMin - slot.startMin > 30);
        const ink = categoryColor(slot.item.category).ink;
        return (
          <Pressable
            key={slot.item.id}
            onPress={() => onPressItem?.(slot.item.id)}
            accessibilityRole="button"
            accessibilityLabel={slot.item.name}
            style={[styles.mark, { left: point.x - 28, top: point.y - 20 }]}
          >
            {slot.item.status === 'completed' ? (
              <View style={styles.doneDot}>
                <Text style={styles.doneCheck}>✓</Text>
              </View>
            ) : (
              <ActivityIcon
                activity={{ emojiKey: slot.item.category ?? 'rest', category: slot.item.category as never }}
                size={20}
                flat
                color={ink}
              />
            )}
            {mode === 'full' ? (
              <Text
                style={[
                  styles.markLabel,
                  compactClock && styles.markLabelCompact,
                  { color: tokens.text.primary },
                ]}
                numberOfLines={1}
              >
                {slot.item.name}
              </Text>
            ) : null}
          </Pressable>
        );
      })}

      {viewingToday ? (
        <View pointerEvents="none" style={[styles.sun, { left: sun.x - 16, top: sun.y - 16 }]}>
          <HaruSun mood="happy" size={32} />
        </View>
      ) : null}

      <View pointerEvents="box-none" style={[styles.center, { width: inner * 1.85, height: inner * 1.85, left: cx - inner * 0.925, top: cy - inner * 0.925, paddingHorizontal: 8 }]}>
        {center}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hour: {
    position: 'absolute',
    width: 32,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  mark: {
    position: 'absolute',
    width: 56,
    alignItems: 'center',
    minHeight: 44,
  },
  markLabel: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  markLabelCompact: {
    fontSize: 12,
    lineHeight: 16,
  },
  sleepLabel: {
    position: 'absolute',
    width: 56,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
  },
  doneDot: {
    width: 20,
    height: 20,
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
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
