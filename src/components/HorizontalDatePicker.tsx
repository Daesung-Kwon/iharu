/**
 * HorizontalDatePicker 컴포넌트
 * 가로 스크롤 날짜 선택 UI (Material Design)
 */

import React, { useRef, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, useWindowDimensions } from 'react-native';
import { MaterialColors, Typography, Spacing, Elevation, Shape } from '../constants/materialDesign';
import { uiGlyph } from '../constants/activityIcons';
import IconTile from './IconTile';
import { Schedule } from '../types';
import { useDesignTheme } from '../contexts/ThemeContext';
import { calculateDayStats, getDayDotColor, getDayDotStatus } from '../utils/statsUtils';
import { toLocalDateString } from '../utils/dateUtils';

interface HorizontalDatePickerProps {
  selectedDate: Date;
  onDateSelect: (date: Date) => void;
  schedules: Schedule[]; // 모든 일정 데이터
  daysToShow?: number; // 표시할 날짜 수 (기본: 30일)
  cardWidth?: number;
}

export default function HorizontalDatePicker({
  selectedDate,
  onDateSelect,
  schedules,
  daysToShow = 30,
  cardWidth = 80,
}: HorizontalDatePickerProps) {
  const scrollViewRef = useRef<ScrollView>(null);
  const { width: screenWidth } = useWindowDimensions();
  // The picker can sit in a column narrower than the screen (tablet landscape).
  const [viewportWidth, setViewportWidth] = useState<number | null>(null);
  const today = new Date();
  
  // 과거 30일 + 오늘 + 미래 90일 (총 121일)
  const dates: Date[] = [];
  const pastDays = 30;
  const futureDays = 90;
  
  for (let i = -pastDays; i <= futureDays; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    dates.push(date);
  }

  // 선택된 날짜의 인덱스
  const { tokens } = useDesignTheme();
  const selectedIndex = dates.findIndex(
    date => toLocalDateString(date) === toLocalDateString(selectedDate)
  );

  // 특정 날짜의 일정 정보 가져오기
  const getScheduleForDate = (date: Date): Schedule | null => {
    const dateString = toLocalDateString(date);
    return schedules.find(s => s.date === dateString) || null;
  };

  const CARD_WIDTH = cardWidth;
  const SLOT_GAP = 16;
  const SLOT_WIDTH = CARD_WIDTH + SLOT_GAP;
  const isCompact = CARD_WIDTH <= 64;
  const sidePad = Math.max(Spacing.md, ((viewportWidth ?? screenWidth) - CARD_WIDTH) / 2);

  // 선택된 날짜로 자동 스크롤 — 슬롯 너비와 snap 간격을 같게 둬 카드가 반만 잘리지 않게
  useEffect(() => {
    if (selectedIndex !== -1 && scrollViewRef.current) {
      const targetX = selectedIndex * SLOT_WIDTH;
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({
          x: Math.max(0, targetX),
          animated: true,
        });
      }, 100);
    }
  }, [selectedDate, SLOT_WIDTH, selectedIndex, viewportWidth]);

  const isToday = (date: Date): boolean => {
    return toLocalDateString(date) === toLocalDateString(today);
  };

  const isSelected = (date: Date): boolean => {
    return toLocalDateString(date) === toLocalDateString(selectedDate);
  };

  const renderDateCard = (date: Date, index: number) => {
    const schedule = getScheduleForDate(date);
    const stats = calculateDayStats(schedule);
    const hasSchedule = schedule && schedule.items.length > 0;
    const selected = isSelected(date);
    const todayDate = isToday(date);

    // 요일 확인 (0: 일요일, 6: 토요일)
    const dayOfWeek = date.getDay();
    const isSaturday = dayOfWeek === 6;
    const isSunday = dayOfWeek === 0;
    const isWeekend = isSaturday || isSunday;

    // 월이 바뀌는 지점인지 확인
    const isFirstOfMonth = date.getDate() === 1;
    const showMonthLabel = isFirstOfMonth || index === 0;

    // 달성 상태 점: WeekStrip과 같은 규칙과 색 (모두 완료 = complete, 그 외 계획된 날 = partial)
    const dotStatus = getDayDotStatus(stats);
    const statusColor = getDayDotColor(dotStatus) ?? MaterialColors.text.disabled;

    return (
      <View key={index} style={[styles.dateCardWrapper, { width: SLOT_WIDTH }]}>
        {showMonthLabel && !isCompact && (
          <View style={styles.monthDivider}>
            <View style={styles.monthLabelContainer}>
              <Text style={styles.monthLabel}>
                {date.toLocaleDateString('ko-KR', { month: 'long' })}
              </Text>
            </View>
          </View>
        )}
        
        <TouchableOpacity
          style={[
            styles.dateCard,
            { width: CARD_WIDTH },
            isCompact && styles.dateCardCompact,
            todayDate && styles.dateCardToday,
            // Selected wins over the orange 'today' outline.
            selected && styles.dateCardSelected,
            selected && { backgroundColor: tokens.id === 'kids' ? tokens.bg.canvas : '#FFFFFF' },
          ]}
          onPress={() => onDateSelect(date)}
          activeOpacity={0.7}
        >
        {/* 요일 */}
        <Text style={[
          styles.dayText,
          selected && styles.dayTextSelected,
          selected && { color: tokens.text.primary },
          !selected && isSaturday && styles.dayTextSaturday,
          !selected && isSunday && styles.dayTextSunday,
        ]}>
          {date.toLocaleDateString('ko-KR', { weekday: 'short' })}
        </Text>

        {/* 날짜 */}
        <Text style={[
          styles.dateText,
          selected && styles.dateTextSelected,
          selected && { color: tokens.text.primary },
          todayDate && !selected && styles.dateTextToday,
          !selected && isSaturday && styles.dateTextSaturday,
          !selected && isSunday && styles.dateTextSunday,
        ]}>
          {date.getDate()}
        </Text>

        {/* 일정 표시 점 */}
        {hasSchedule && (
          <View style={styles.indicatorContainer}>
            <View style={[
              styles.indicator,
              { backgroundColor: statusColor }
            ]} />
            {dotStatus === 'complete' && (
              <IconTile
                name={uiGlyph('complete').icon}
                size={16}
                tileColor={uiGlyph('complete').tile}
              />
            )}
          </View>
        )}

        {/* 오늘 배지 */}
        {todayDate && !selected && (
          <View style={styles.todayDot}>
            <View style={styles.todayDotInner} />
          </View>
        )}

        {/* 월 표시 (카드 상단) */}
        {showMonthLabel && !isCompact && (
          <View style={styles.monthBadge}>
            <Text style={styles.monthBadgeText}>
              {date.getMonth() + 1}월
            </Text>
          </View>
        )}
      </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={SLOT_WIDTH}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.width);
          setViewportWidth((prev) => (next > 0 && prev !== next ? next : prev));
        }}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: sidePad }]}
        style={styles.scrollView}
      >
        {dates.map((date, index) => renderDateCard(date, index))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: MaterialColors.surface.default,
    paddingVertical: Spacing.md,
    borderRadius: Shape.extraLarge,
    overflow: 'hidden',
    ...Elevation[1],
  },
  scrollView: {
    flexGrow: 0,
  },
  scrollContent: {
    alignItems: 'center',
  },
  dateCardWrapper: {
    position: 'relative',
    alignItems: 'center',
  },
  monthDivider: {
    position: 'absolute',
    left: -8,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: MaterialColors.primary[500],
  },
  monthLabelContainer: {
    position: 'absolute',
    left: -40,
    top: -24,
    backgroundColor: MaterialColors.primary[500],
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Shape.small,
  },
  monthLabel: {
    ...Typography.caption,
    fontSize: 12,
    color: MaterialColors.surface.default,
    fontWeight: '600',
      },
  monthBadge: {
    position: 'absolute',
    top: -8,
    left: '50%',
    marginLeft: -20,
    backgroundColor: MaterialColors.primary[500],
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Shape.small,
    ...Elevation[2],
  },
  monthBadgeText: {
    ...Typography.caption,
    fontSize: 13,
    color: MaterialColors.surface.default,
    fontWeight: 'bold',
      },
  dateCard: {
    width: 80,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: Shape.medium,
    backgroundColor: MaterialColors.surface.variant,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  dateCardCompact: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: 8,
  },
  // Selected day: outline with ink text, same rule as the landscape WeekStrip.
  dateCardSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#0F1419',
    borderWidth: 2,
  },
  dateCardToday: {
    borderColor: MaterialColors.primary[300],
    borderWidth: 2,
  },
  // Weekend cells keep the neutral card background; the blue/red weekday text
  // alone marks the weekend (the tints were 4.03:1 and 4.36:1).

  dayText: {
    ...Typography.caption,
    color: MaterialColors.text.secondary,
    textTransform: 'uppercase',
        fontSize: 12,
  },
  dayTextSelected: {
    color: '#0F1419',
    fontWeight: '600',
      },
  dateText: {
    ...Typography.h5,
    color: MaterialColors.text.primary,
    fontWeight: '600',
        fontSize: 20,
  },
  dateTextSelected: {
    color: '#0F1419',
      },
  dateTextToday: {
    color: MaterialColors.primary[500],
      },
  dateTextSaturday: {
    color: '#1565C0', // 파란색 (토요일), >= 4.5:1 on #F5F5F5
      },
  dateTextSunday: {
    color: '#C62828', // 빨간색 (일요일), >= 4.5:1 on #F5F5F5
      },
  dayTextSaturday: {
    color: '#1565C0',
  },
  dayTextSunday: {
    color: '#C62828',
  },
  indicatorContainer: {
    position: 'absolute',
    bottom: Spacing.xs,
    flexDirection: 'row',
    gap: 2,
  },
  indicator: {
    width: 6,
    height: 6,
    borderRadius: Shape.round,
  },
  todayDot: {
    position: 'absolute',
    top: Spacing.xs,
    right: Spacing.xs,
    width: 8,
    height: 8,
    borderRadius: Shape.round,
    backgroundColor: MaterialColors.primary[500],
  },
  todayDotInner: {
    width: 4,
    height: 4,
    borderRadius: Shape.round,
    backgroundColor: MaterialColors.surface.default,
    position: 'absolute',
    top: 2,
    left: 2,
  },
});
