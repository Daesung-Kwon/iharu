import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import ActivityIcon from '../ActivityIcon';
import { HaruSun } from '../icons/HaruSun';
import { categoryColor, categoryTileColor } from '../../constants/designTokens';
import { useDesignTheme } from '../../contexts/ThemeContext';
import {
  HERO_SUN_SIZE,
  MINUTES_PER_DAY,
  SLEEP_LABEL,
  SLEEP_SLICE_FILL,
  clockRenderSlots,
  clockWedgeShowsLabel,
  fitClockWedgeLabel,
  focusedLabelRadius,
  heroClockGeometry,
  resolveClockMarkCollisions,
  heroShortWedgeGlyph,
  shortWedgeShowsIcon,
  SHORT_WEDGE_DOT,
  heroSunLayout,
  hourLabelRadiusForSun,
  layoutPhoneDayClockMarks,
  overnightSleepLabelMinute,
  donutSlicePath,
  formatHourTick,
  minuteToAngleDeg,
  phoneClockMarkStackHeight,
  phoneClockGeometry,
  phoneClockViewSize,
  phoneMarkLineBoxesInReadingOrder,
  phoneWedgeShowsDot,
  phoneWedgeShowsIcon,
  PHONE_WEDGE_DOT,
  PHONE_HOUR_LABEL_WIDTH,
  phoneHourTickLabelLayout,
  PHONE_MARK_LABEL_HEIGHT,
  phoneRenderedLabelWidth,
  polarPoint,
  sliceFill,
  sunClearancePx,
  tabletClockType,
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
  heroDiameter?: number;
  fitWidth?: number;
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
  heroDiameter,
  fitWidth,
}: Props) {
  const { tokens } = useDesignTheme();
  const hero = heroDiameter != null && heroDiameter > 0;
  const geometry = hero ? heroClockGeometry(heroDiameter) : null;
  const type = hero ? tabletClockType(heroDiameter) : null;
  const phoneView = hero ? size : phoneClockViewSize(size, fitWidth);
  const phoneGeometry = hero ? null : phoneClockGeometry(size, fitWidth);
  const viewSize = hero ? heroDiameter + 72 : phoneView;
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const radius = geometry ? geometry.radius : phoneGeometry!.radius;
  const inner = geometry ? geometry.inner : phoneGeometry!.inner;
  const slots = useMemo(() => clockRenderSlots(items), [items]);
  const sunAngle = minuteToAngleDeg(nowMin);
  const heroSun = hero && heroDiameter ? heroSunLayout(heroDiameter, nowMin) : null;
  const sunRadius = heroSun ? heroSun.centerRadius : radius + sunClearancePx() + 10;
  const sun = polarPoint(cx, cy, sunRadius, sunAngle);
  const sunSize = hero ? HERO_SUN_SIZE : 32;
  const iconSize = hero ? 24 : 20;
  const markWidth = hero ? 78 : 56;
  const baseFont = hero ? 15 : (size <= 330 ? 12 : 13);
  const minFont = hero ? 13 : 11;
  const phoneMarks = hero ? [] : layoutPhoneDayClockMarks(size, items, focusId, nowMin, fitWidth);
  const phoneMarkById = new Map(phoneMarks.map(mark => [mark.id, mark]));
  const marks = hero ? resolveClockMarkCollisions(slots.flatMap((slot) => {
    if (slot.kind !== 'item') return [];
    const duration = slot.endMin - slot.startMin;
    const mid = (slot.startMin + slot.endMin) / 2;
    const compactClock = !hero && size <= 330;
    const focused = slot.item.id === focusId;
    const labelRadius = focusedLabelRadius(
      (radius + inner) / 2 + (compactClock ? 4 : 0),
      radius,
      focused && !hero,
    );
    const point = polarPoint(cx, cy, labelRadius, minuteToAngleDeg(mid));
    const wantsLabel = clockWedgeShowsLabel(duration);
    const fitted = wantsLabel ? fitClockWedgeLabel(slot.item.name, markWidth - 4, baseFont, minFont) : null;
    const lines = fitted?.lines ?? [];
    const completed = slot.item.status === 'completed';
    const showCheck = completed;
    const shortGlyph = duration < 60 && !completed
      ? heroShortWedgeGlyph(duration, shortWedgeShowsIcon(duration, labelRadius, iconSize) ? labelRadius : labelRadius)
      : null;
    const showIcon = !completed && (duration >= 60 || (!!shortGlyph && !shortGlyph.showDot));
    const showDot = !!shortGlyph?.showDot;
    const markIcon = shortGlyph?.iconSize ?? iconSize;
    const lineHeight = hero ? 18 : 16;
    return [{
      id: slot.item.id,
      durationMin: duration,
      completed,
      showCheck,
      showIcon,
      showDot,
      iconSize: markIcon,
      lines,
      fontSize: fitted?.fontSize ?? baseFont,
      x: point.x,
      y: point.y,
      width: showCheck || showIcon || showDot || lines.length > 0 ? markWidth : 0,
      height: (showCheck || showIcon || showDot ? markIcon : 0) + lines.length * lineHeight,
    }];
  })) : [];
  for (const mark of marks) {
    if (!mark.showCheck && !mark.showIcon && mark.lines.length === 0 && (mark.durationMin ?? 60) < 60) {
      mark.showDot = true;
      mark.iconSize = SHORT_WEDGE_DOT;
      mark.width = 24;
      mark.height = SHORT_WEDGE_DOT;
    }
  }
  const markById = new Map(marks.map(mark => [mark.id, mark]));

  return (
    <View style={{ width: viewSize, height: viewSize, overflow: 'visible' }} testID="today-day-clock">
      <Svg width={viewSize} height={viewSize}>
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
        const angle = minuteToAngleDeg(hour * 60);
        const labelRadius = hero
          ? hourLabelRadiusForSun(radius, sunSize, angle, sunAngle)
          : radius + 12;
        const point = polarPoint(cx, cy, labelRadius, angle);
        const phoneLabel = hero ? null : phoneHourTickLabelLayout(hour, size, fitWidth);
        return (
          <Text
            key={hour}
            testID={hero ? undefined : `phone-hour-${hour}`}
            style={[
              styles.hour,
              hero && styles.hourHero,
              phoneLabel
                ? {
                  left: phoneLabel.x,
                  top: phoneLabel.y,
                  width: phoneLabel.width,
                  height: phoneLabel.height,
                  color: tokens.text.muted,
                  backgroundColor: phoneLabel.aboveRing ? tokens.bg.canvas : 'transparent',
                }
                : { left: point.x - 18, top: point.y - 10, width: 36, height: 16, color: tokens.text.secondary },
            ]}
          >
            {formatHourTick(hour)}
          </Text>
        );
      })}

      {(() => {
        const sleepMin = overnightSleepLabelMinute(slots);
        if (sleepMin == null) return null;
        const point = polarPoint(cx, cy, (radius + inner) / 2, minuteToAngleDeg(sleepMin));
        return (
          <Text
            key="sleep-once"
            style={[styles.sleepLabel, { left: point.x - 28, top: point.y - 8, color: tokens.text.secondary }]}
          >
            {SLEEP_LABEL}
          </Text>
        );
      })()}
      {slots.map((slot) => {
        if (slot.kind !== 'item') return null;
        if (!hero) {
          const phoneMark = phoneMarkById.get(slot.item.id);
          if (!phoneMark || (!phoneMark.showCheck && !phoneMark.showIcon && !phoneMark.showDot && phoneMark.lines.length === 0)) return null;
          const compactClock = size <= 330;
          const ink = categoryColor(slot.item.category).ink;
          const splitCheck = phoneMark.showCheck && phoneMark.checkX != null && phoneMark.checkY != null;
          const glyphBox = splitCheck
            ? { x: phoneMark.checkX! - phoneMark.iconSize / 2, y: phoneMark.checkY! - phoneMark.iconSize / 2, width: phoneMark.iconSize, height: phoneMark.iconSize }
            : phoneMark.boxes[0];
          const labelBoxes = phoneMarkLineBoxesInReadingOrder(phoneMark);
          const drawDot = phoneWedgeShowsDot(phoneMark);
          const drawIcon = phoneWedgeShowsIcon(phoneMark);
          const dotSize = phoneMark.iconSize > 0 ? phoneMark.iconSize : PHONE_WEDGE_DOT;
          const dotLeft = glyphBox ? glyphBox.x + (glyphBox.width - dotSize) / 2 : 0;
          const dotTop = glyphBox ? glyphBox.y + (glyphBox.height - dotSize) / 2 : 0;
          return (
            <Pressable
              key={slot.item.id}
              onPress={() => onPressItem?.(slot.item.id)}
              accessibilityRole="button"
              accessibilityLabel={slot.item.name}
              style={styles.markHost}
              pointerEvents="box-none"
            >
              {phoneMark.showCheck && glyphBox ? (
                <View
                  testID={`phone-wedge-check-${slot.item.id}`}
                  style={[styles.doneDot, { position: 'absolute', left: glyphBox.x, top: glyphBox.y, width: phoneMark.iconSize, height: phoneMark.iconSize, borderRadius: phoneMark.iconSize / 2 }]}
                >
                  <Text style={[styles.doneCheck, phoneMark.iconSize < 20 && styles.doneCheckCompact]}>✓</Text>
                </View>
              ) : drawDot && glyphBox ? (
                <View
                  testID={`phone-wedge-dot-${slot.item.id}`}
                  style={{
                    position: 'absolute',
                    left: dotLeft,
                    top: dotTop,
                    width: dotSize,
                    height: dotSize,
                    borderRadius: dotSize / 2,
                    backgroundColor: ink,
                  }}
                />
              ) : drawIcon && glyphBox ? (
                <View
                  testID={`phone-wedge-icon-${slot.item.id}`}
                  style={{ position: 'absolute', left: glyphBox.x, top: glyphBox.y, width: phoneMark.iconSize, height: phoneMark.iconSize }}
                >
                  <ActivityIcon
                    activity={{ emojiKey: slot.item.category ?? 'rest', category: slot.item.category as never }}
                    size={phoneMark.iconSize}
                    flat
                    exact
                    color={ink}
                  />
                </View>
              ) : null}
              {phoneMark.lines.map((line, index) => {
                const box = labelBoxes[index];
                if (!box) return null;
                const width = phoneRenderedLabelWidth(line, phoneMark.fontSize);
                const left = box.x + box.width / 2 - width / 2;
                return (
                  <Text
                    key={line}
                    testID={`phone-wedge-label-${slot.item.id}-${index}`}
                    style={[
                      styles.markLabel,
                      compactClock && styles.markLabelCompact,
                      styles.markLabelPhone,
                      { position: 'absolute', left, top: box.y, width, height: PHONE_MARK_LABEL_HEIGHT, color: tokens.text.primary, fontSize: phoneMark.fontSize },
                    ]}
                    numberOfLines={1}
                  >
                    {line}
                  </Text>
                );
              })}
            </Pressable>
          );
        }
        const mid = (slot.startMin + slot.endMin) / 2;
        const compactClock = !hero && size <= 330;
        const focused = slot.item.id === focusId;
        const labelRadius = focusedLabelRadius(
          (radius + inner) / 2 + (compactClock ? 4 : 0),
          radius,
          focused && !hero,
        );
        const point = markById.get(slot.item.id) ?? polarPoint(cx, cy, labelRadius, minuteToAngleDeg(mid));
        const mark = markById.get(slot.item.id);
        if (!mark || (!mark.showCheck && !mark.showIcon && !mark.showDot && mark.lines.length === 0)) return null;
        const ink = categoryColor(slot.item.category).ink;
        const glyph = mark.iconSize ?? iconSize;
        const iconOnly = !mark.showCheck && (mark.showIcon || mark.showDot) && mark.lines.length === 0;
        return (
          <Pressable
            key={slot.item.id}
            onPress={() => onPressItem?.(slot.item.id)}
            accessibilityRole="button"
            accessibilityLabel={slot.item.name}
            style={[styles.mark, { width: markWidth, left: mark.x - markWidth / 2, top: iconOnly ? mark.y - glyph / 2 : mark.y - (hero ? 24 : 20) }]}
          >
            {mark.showCheck ? (
              <View style={[styles.doneDot, hero && styles.doneDotHero]}>
                <Text style={styles.doneCheck}>✓</Text>
              </View>
            ) : mark.showDot && !mark.showCheck ? (
              <View
                testID={`hero-wedge-dot-${slot.item.id}`}
                style={{ width: SHORT_WEDGE_DOT, height: SHORT_WEDGE_DOT, borderRadius: SHORT_WEDGE_DOT / 2, backgroundColor: ink }}
              />
            ) : mark.showIcon && !mark.showDot ? (
              <ActivityIcon
                activity={{ emojiKey: slot.item.category ?? 'rest', category: slot.item.category as never }}
                size={glyph}
                flat
                color={ink}
              />
            ) : null}
            {mark.lines.map((line) => (
              <Text
                key={line}
                style={[
                  styles.markLabel,
                  compactClock && styles.markLabelCompact,
                  hero && styles.markLabelHero,
                  { color: tokens.text.primary, fontSize: mark.fontSize },
                ]}
                numberOfLines={1}
              >
                {line}
              </Text>
            ))}
          </Pressable>
        );
      })}

      {viewingToday ? (
        <View
          testID="phone-sun"
          pointerEvents="none"
          style={[
            styles.sun,
            hero && styles.sunHero,
            { left: sun.x - sunSize / 2 - (hero ? 4 : 0), top: sun.y - sunSize / 2 - (hero ? 4 : 0), width: sunSize + (hero ? 8 : 0), height: sunSize + (hero ? 8 : 0) },
          ]}
        >
          <HaruSun mood="happy" size={sunSize} />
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
    width: PHONE_HOUR_LABEL_WIDTH,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  hourHero: {
    width: 36,
    fontSize: 15,
    lineHeight: 20,
  },
  mark: {
    position: 'absolute',
    width: 56,
    alignItems: 'center',
    minHeight: 44,
  },
  markHost: {
    ...StyleSheet.absoluteFillObject,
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
  markLabelHero: {
    marginTop: 2,
    fontSize: 15,
    lineHeight: 18,
  },
  markLabelPhone: {
    marginTop: 1,
    lineHeight: 12,
  },
  markBeside: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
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
  doneDotHero: {
    width: 24,
    height: 24,
  },
  doneCheck: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  doneCheckCompact: {
    fontSize: 12,
  },
  sun: {
    position: 'absolute',
    width: 32,
    height: 32,
  },
  sunHero: {
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
