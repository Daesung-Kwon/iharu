import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import DayClockOverview from './DayClockOverview';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import {
  TABLET_FOCUS_BOTTOM,
  TABLET_FOCUS_TOP,
  deskFocusCopy,
  nextSlotAfter,
  tabletClockType,
  type DialItem,
} from '../../utils/todayDial';

type ClockType = ReturnType<typeof tabletClockType>;

type Props = {
  size: number;
  diameter: number;
  screenHeight: number;
  dateLabel: string;
  countLabel: string | null;
  type: ClockType;
  items: DialItem[];
  nowMin: number;
  viewingToday: boolean;
  onComplete: () => void;
  onBack: () => void;
};

export default function DeskFocusClock({
  diameter,
  dateLabel,
  countLabel,
  type,
  items,
  nowMin,
  viewingToday,
  onComplete,
  onBack,
}: Props) {
  const { tokens } = useDesignTheme();
  const copy = deskFocusCopy(items, nowMin);
  const next = copy.item ? nextSlotAfter(items, copy.item.endMin) : nextSlotAfter(items, nowMin);

  return (
    <View style={styles.host} testID="today-desk-focus">
      <View style={styles.top}>
        <View style={styles.dateRow}>
          <Text style={[styles.dateMeta, { color: tokens.text.secondary }]}>{dateLabel}</Text>
          {countLabel ? (
            <Text style={[styles.count, { color: tokens.text.secondary }]}>{countLabel}</Text>
          ) : null}
        </View>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="일정 보기"
          style={[styles.back, { borderColor: tokens.border.subtle }]}
        >
          <Text style={[styles.backText, { color: tokens.text.primary }]}>일정 보기</Text>
        </Pressable>
      </View>
      <View style={styles.stage}>
        <DayClockOverview
          size={diameter}
          heroDiameter={diameter}
          items={items}
          nowMin={nowMin}
          focusId={copy.item?.id}
          viewingToday={viewingToday}
          center={(
            <View style={[styles.centerCopy, { gap: 8 * type.scale }]}>
              <Text style={[styles.title, { color: tokens.text.primary, fontSize: type.title, lineHeight: type.title + 8 }]}>{copy.title}</Text>
              {copy.range ? (
                <Text style={[styles.range, { color: tokens.text.secondary }]}>{copy.range}</Text>
              ) : null}
              {copy.remaining ? (
                <Text style={[styles.remaining, { color: tokens.text.primary, fontSize: type.remaining, lineHeight: type.remaining + 6 }]}>{copy.remaining}</Text>
              ) : null}
              {copy.item && copy.item.status !== 'completed' ? (
                <Pressable
                  onPress={onComplete}
                  accessibilityRole="button"
                  accessibilityLabel="완료했어요"
                  style={[styles.cta, { backgroundColor: tokens.action.primary, minHeight: type.buttonHeight, borderRadius: type.buttonHeight / 2 }]}
                >
                  <Text style={[styles.ctaText, { color: tokens.action.onPrimary, fontSize: type.buttonFont }]}>완료했어요</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        />
      </View>
      <View style={styles.bottom}>
        {next && items.some(item => item.status !== 'completed') ? (
          <View style={[styles.next, { backgroundColor: tokens.bg.surface }]}>
            <Text style={[styles.nextText, { color: tokens.text.secondary }]}>
              {`다음 ${next.startTime ?? ''} ${next.name}`}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  top: {
    width: '100%',
    height: TABLET_FOCUS_TOP,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  dateMeta: {
    fontSize: 15,
    lineHeight: 20,
  },
  count: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
  },
  back: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  backText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCopy: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  title: {
    fontWeight: '700',
    textAlign: 'center',
  },
  range: {
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  remaining: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  cta: {
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    lineHeight: 24,
    fontWeight: '600',
  },
  bottom: {
    height: TABLET_FOCUS_BOTTOM,
    alignItems: 'center',
    justifyContent: 'center',
  },
  next: {
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  nextText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
});
