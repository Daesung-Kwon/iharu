/**
 * Mon–Sun completion strip for the week of the selected date.
 *
 * - variant "full" (phones): the only date UI on the Today screen. Each day
 *   shows weekday + date number + completion dot (>=44pt tap target), and
 *   44pt chevrons move a week back/forward within the same range as
 *   HorizontalDatePicker (past 30 / future 90 days).
 * - variant "summary" (tablet): compact dots under HorizontalDatePicker.
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { UiIcon } from './icons/UiIcon';
import { Schedule } from '../types';
import { useDesignTheme } from '../contexts/ThemeContext';
import { SoftPopColors } from '../constants/theme';
import {
  formatWeekRangeKo,
  getShiftedWeekDate,
  getWeekDatesInWeek,
  toLocalDateString,
} from '../utils/dateUtils';
import { countCompleteDays, getWeekOverview } from '../utils/statsUtils';
import { weekKeptLine, weekKeptSummary } from '../utils/weekStripCopy';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';

const WEEKDAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

interface WeekStripProps {
  selectedDate: Date;
  schedules: Schedule[];
  onDateSelect: (date: Date) => void;
  variant?: 'full' | 'summary';
  /** Tighter vertical rhythm (iPhone SE class). */
  dense?: boolean;
}

export default function WeekStrip({
  selectedDate,
  schedules,
  onDateSelect,
  variant = 'summary',
  dense = false,
}: WeekStripProps) {
  const { tokens } = useDesignTheme();
  const weekDates = getWeekDatesInWeek(selectedDate);
  const overview = getWeekOverview(weekDates, schedules);
  const kept = countCompleteDays(overview);
  const todayString = toLocalDateString(new Date());
  const selectedString = toLocalDateString(selectedDate);
  const summaryText = weekKeptSummary(kept);
  const isFull = variant === 'full';

  const prevDate = isFull ? getShiftedWeekDate(selectedDate, -1) : null;
  const nextDate = isFull ? getShiftedWeekDate(selectedDate, 1) : null;
  const containsToday = overview.some(day => day.dateString === todayString);
  const keptLine = weekKeptLine(kept, containsToday);
  const range = formatWeekRangeKo(weekDates);

  return (
    <View style={isFull ? (dense ? styles.containerFullDense : styles.containerFull) : styles.container}>
      {isFull ? (
        <View style={styles.navRow}>
          <Pressable
            style={({ pressed }) => [
              styles.navButton,
              !prevDate && styles.navButtonDisabled,
              pressed && styles.navButtonPressed,
            ]}
            onPress={() => prevDate && onDateSelect(prevDate)}
            disabled={!prevDate}
            accessibilityRole="button"
            accessibilityLabel="지난 주"
            accessibilityState={{ disabled: !prevDate }}
          >
            <UiIcon name="chevron-left" size={28} color={SoftPopColors.text} />
          </Pressable>
          <View style={styles.navCenter} accessible accessibilityLabel={summaryText ? `${range}, ${summaryText}` : range}>
            <Text style={styles.rangeText} numberOfLines={1}>
              {formatWeekRangeKo(weekDates)}
            </Text>
            {keptLine ? (
              <Text style={styles.summaryFull} numberOfLines={1}>
                {keptLine}
              </Text>
            ) : null}
          </View>
          <Pressable
            style={({ pressed }) => [
              styles.navButton,
              !nextDate && styles.navButtonDisabled,
              pressed && styles.navButtonPressed,
            ]}
            onPress={() => nextDate && onDateSelect(nextDate)}
            disabled={!nextDate}
            accessibilityRole="button"
            accessibilityLabel="다음 주"
            accessibilityState={{ disabled: !nextDate }}
          >
            <UiIcon name="chevron-right" size={28} color={SoftPopColors.text} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.headerRow}>
          <Text style={styles.title}>이번 주</Text>
          {summaryText ? <Text style={styles.summary}>{summaryText}</Text> : null}
        </View>
      )}
      <View style={styles.days}>
        {overview.map((day, index) => {
          const isSelected = day.dateString === selectedString;
          const isToday = day.dateString === todayString;
          const statusLabel = day.status === 'complete'
            ? '모두 완료'
            : day.status === 'partial'
              ? '일부 완료'
              : '';
          return (
            <Pressable
              key={day.dateString}
              style={[
                styles.day,
                isFull && styles.dayFull,
                isFull && dense && styles.dayFullDense,
                isSelected && styles.daySelected,
                isSelected && {
                  backgroundColor: tokens.id === 'kids' ? tokens.bg.canvas : '#FFFFFF',
                  borderWidth: 1,
                  borderColor: '#0F1419',
                },
                isToday && !isSelected && styles.dayToday,
              ]}
              onPress={() => onDateSelect(day.date)}
              // dayFull has a 1pt side margin; give it back to the touch area so
              // the whole column (>= 44pt wide even on SE) is tappable.
              hitSlop={isFull ? { left: 2, right: 2 } : undefined}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${day.date.getMonth() + 1}월 ${day.date.getDate()}일 ${WEEKDAY_LABELS[index]}요일${isToday ? ', 오늘' : ''}${statusLabel ? `, ${statusLabel}` : ''}`}
            >
              <Text
                style={[
                  styles.weekday,
                  isSelected && styles.weekdaySelected,
                  isSelected && { color: tokens.text.primary, fontWeight: '700' },
                  !isSelected && index === 5 && styles.weekendSaturday,
                  !isSelected && index === 6 && styles.weekendSunday,
                ]}
              >
                {WEEKDAY_LABELS[index]}
              </Text>
              {isFull && (
                <Text
                  style={[
                    styles.dayNumber,
                    isToday && styles.dayNumberToday,
                    isSelected && styles.dayNumberSelected,
                    isSelected && { color: tokens.text.primary, fontWeight: '700' },
                    !isSelected && index === 5 && styles.weekendSaturday,
                    !isSelected && index === 6 && styles.weekendSunday,
                  ]}
                >
                  {day.date.getDate()}
                </Text>
              )}
              <View
                style={[
                  styles.dot,
                  isFull && styles.dotFull,
                  day.status === 'empty' && styles.dotEmpty,
                  day.status === 'partial' && styles.dotPartial,
                  day.status === 'complete' && styles.dotComplete,
                ]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: SoftPopColors.background,
  },
  containerFull: {
    marginTop: 8,
  },
  containerFullDense: {
    marginTop: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 14,
    color: SoftPopColors.text,
      },
  summary: {
    fontSize: 13,
    color: SoftPopColors.textSecondary,
      },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SoftPopColors.background,
  },
  navButtonDisabled: {
    opacity: 0.3,
  },
  navButtonPressed: {
    transform: [{ scale: 0.94 }],
  },
  navCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  rangeText: {
    fontSize: 15,
    lineHeight: 20,
    color: SoftPopColors.text,
      },
  summaryFull: {
    fontSize: 13,
    lineHeight: 17,
    color: SoftPopColors.textSecondary,
      },
  days: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  dayFull: {
    minHeight: 56,
    paddingVertical: 4,
    gap: 4,
    marginHorizontal: 2,
    justifyContent: 'center',
  },
  dayFullDense: {
    minHeight: 52,
    paddingVertical: 4,
    gap: 2,
  },
  daySelected: {
    backgroundColor: SoftPopColors.todaySurface,
  },
  dayToday: {
    borderWidth: 1,
    borderColor: SoftPopColors.today,
  },
  weekday: {
    fontSize: 12,
    color: SoftPopColors.textSecondary,
      },
  weekdaySelected: {
    color: SoftPopColors.today,
  },
  dayNumber: {
    fontSize: 17,
    lineHeight: 20,
    color: SoftPopColors.text,
      },
  dayNumberToday: {
    color: SoftPopColors.today,
  },
  dayNumberSelected: {
    color: SoftPopColors.today,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotFull: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotEmpty: {
    backgroundColor: SoftPopColors.background,
    borderWidth: 1,
    borderColor: SoftPopColors.textSecondary,
  },
  dotPartial: {
    backgroundColor: SoftPopColors.partial,
  },
  dotComplete: {
    backgroundColor: SoftPopColors.complete,
  },
  // Weekend labels match the iPad portrait date strip (Sat #1565C0, Sun #C62828).
  weekendSaturday: {
    color: '#1565C0',
  },
  weekendSunday: {
    color: '#C62828',
  },
});
