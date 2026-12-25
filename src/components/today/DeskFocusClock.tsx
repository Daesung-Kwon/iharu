import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import DayClockOverview from './DayClockOverview';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import { deskFocusCopy, nextSlotAfter, type DialItem } from '../../utils/todayDial';

type Props = {
  size: number;
  items: DialItem[];
  nowMin: number;
  viewingToday: boolean;
  onComplete: () => void;
  onBack: () => void;
};

export default function DeskFocusClock({
  size,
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
        <View />
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="일정 보기"
          style={[styles.back, { borderColor: tokens.border.subtle }]}
        >
          <Text style={[styles.backText, { color: tokens.text.primary }]}>일정 보기</Text>
        </Pressable>
      </View>
      <DayClockOverview
        size={size}
        items={items}
        nowMin={nowMin}
        focusId={copy.item?.id}
        viewingToday={viewingToday}
        center={(
          <View style={styles.centerCopy}>
            <Text style={[styles.title, { color: tokens.text.primary }]}>{copy.title}</Text>
            {copy.range ? (
              <Text style={[styles.range, { color: tokens.text.secondary }]}>{copy.range}</Text>
            ) : null}
            {copy.remaining ? (
              <Text style={[styles.remaining, { color: tokens.text.primary }]}>{copy.remaining}</Text>
            ) : null}
            {copy.item && copy.item.status !== 'completed' ? (
              <Pressable
                onPress={onComplete}
                accessibilityRole="button"
                accessibilityLabel="완료했어요"
                style={[styles.cta, { backgroundColor: tokens.action.primary }]}
              >
                <Text style={[styles.ctaText, { color: tokens.action.onPrimary }]}>완료했어요</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      />
      {next ? (
        <View style={[styles.next, { backgroundColor: tokens.bg.surface }]}>
          <Text style={[styles.nextText, { color: tokens.text.secondary }]}>
            {`다음 ${next.startTime ?? ''} ${next.name}`}
          </Text>
        </View>
      ) : null}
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
    paddingHorizontal: 24,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    minHeight: MIN_TOUCH_TARGET,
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
  centerCopy: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  title: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    textAlign: 'center',
  },
  range: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  remaining: {
    marginTop: 8,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  cta: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '600',
  },
  next: {
    marginTop: 16,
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
