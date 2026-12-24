/**
 * 일정 만들기 화면
 * 길게 눌러 활동을 선택한 뒤 타임라인 슬롯을 탭해 배치
 * Soft Pop 3D (Claymorphism) 디자인 적용
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Pressable, Platform, Animated } from 'react-native';
import ScreenContainer from '../components/ScreenContainer';
import { UiIcon as MaterialIcons } from '../components/icons/UiIcon';
import NowMarker from '../components/NowMarker';
import { useDesignTheme } from '../contexts/ThemeContext';
import { useActivity } from '../contexts/ActivityContext';
import { useSchedule } from '../contexts/ScheduleContext';
import DraggableActivityCard from '../components/DraggableActivityCard';
import IconTile from '../components/IconTile';
import { uiGlyph } from '../constants/activityIcons';
import ScheduleItemCard from '../components/ScheduleItemCard';
import TimelineViewV2, { TIMELINE_TOP_PADDING } from '../components/TimelineViewV2';
import { Activity, ScheduleItem } from '../types';
import { BrandAccent, SoftPopColors } from '../constants/theme';
import { getClayShadow, MIN_TOUCH_TARGET, useLayout } from '../hooks/useLayout';
import { useCollapsingHeader } from '../hooks/useCollapsingHeader';
import CollapsingHeaderBar, { HEADER_ELEVATION } from '../components/CollapsingHeaderBar';
import {
  PLAN_ACCESSORY_FADE_AT,
  PLAN_LARGE_TITLE,
  PLAN_TOMORROW_PREP_GAP,
  planCollapseDistance,
  planDragToastTop,
  planHeaderMetrics,
  planTitleLine,
} from './planHeader';
import { isToday } from '../utils/statsUtils';
import { toLocalDateString } from '../utils/dateUtils';
import {
  confirmCopyToToday,
  confirmDeleteAllSchedule,
  isPlanDayEditable,
  PAST_DAY_NOTICE,
  WEEKDAYS_ADDED_MESSAGE,
} from '../utils/planActions';
import { fromMinutes, sortByStart, timeEditSeed, timeEditUnchanged } from '../utils/planList';
import PlanClockToggle from '../features/vacationDial/PlanClockToggle';
import VacationDialPanel from '../features/vacationDial/VacationDialPanel';
import { planPresetApplication, type VacationPreset } from '../features/vacationDial/presets';
import { playSelectionTick } from '../utils/feedback';
import { orderByUsage } from '../utils/activityPicker';
import AddActivitySheet from '../components/AddActivitySheet';
import { useNavigation } from '@react-navigation/native';
import { openTomorrow } from '../utils/openTomorrow';

const SELECT_INSTRUCTION = '시간을 탭하거나, 활동을 길게 눌러 골라요';
const COMPACT_SELECT_INSTRUCTION = '활동을 탭한 뒤 시간을 탭하세요';
const PAST_EMPTY_TITLE = '일정이 없었어요';
const PAST_EMPTY_MESSAGE = '지난 날은 바꿀 수 없어요';
const OPEN_EMPTY_TITLE = '아직 일정이 없어요';
const OPEN_EMPTY_MESSAGE = '활동을 추가해 보세요';

function PhoneEmpty({
  icon,
  title,
  message,
  isSmallPhone,
  children,
}: {
  icon: string;
  title: string;
  message: string;
  isSmallPhone: boolean;
  children?: React.ReactNode;
}) {
  return (
    <View style={[styles.phoneEmpty, isSmallPhone && styles.phoneEmptySmall]}>
      <MaterialIcons
        name={icon}
        size={isSmallPhone ? 40 : 48}
        color={SoftPopColors.textSecondary}
      />
      <Text style={[styles.phoneEmptyTitle, isSmallPhone && styles.phoneEmptyTitleSmall]}>
        {title}
      </Text>
      <Text style={[styles.phoneEmptyMessage, isSmallPhone && styles.phoneEmptyMessageSmall]}>
        {message}
      </Text>
      {children}
    </View>
  );
}

/** 「내일 준비」 action. Its own row under the date navigation, so it never reads as a date chip. */
function PlanTomorrowPrepButton({ onPress, align }: { onPress: () => void; align?: 'end' | 'inline' }) {
  return (
    <View style={[
      styles.tomorrowPrepRow,
      align === 'end' && styles.tomorrowPrepRowEnd,
      align === 'inline' && styles.tomorrowPrepRowInline,
    ]}>
      <Pressable
        testID="plan-tomorrow-chip"
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="내일 준비 열기"
        style={({ pressed }) => [styles.tomorrowPrepButton, pressed && styles.dateButtonPressed]}
      >
        <MaterialIcons name="event-available" size={18} color={BrandAccent.text} />
        <Text style={styles.tomorrowPrepText}>내일 준비</Text>
      </Pressable>
    </View>
  );
}

export default function PlanScheduleScreen() {
  const {
    width,
    height,
    isCompact,
    isLandscape,
    space,
    titleSize,
    tabBarOffset,
    tabBarChrome,
    scrollEndPadding,
    cardRadius,
    isSmallPhone,
    cardPad,
  } = useLayout();
  const { tokens } = useDesignTheme();
  const clayShadow = getClayShadow(isCompact);
  const { activities } = useActivity();
  const {
    selectedDate,
    setSelectedDate,
    getScheduleForDate,
    schedules,
    addScheduleItem,
    removeScheduleItem,
    removeAllScheduleItems,
    copyScheduleToDate,
    updateScheduleItem,
    checkTimeConflict,
  } = useSchedule();
  const [viewMode, setViewMode] = useState<'summary' | 'timeline'>('timeline');
  const [clockOpen, setClockOpen] = useState(false);
  const [draggingActivity, setDraggingActivity] = useState<Activity | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  /** Slot time (minutes) the add sheet opens with; null = the sheet's own default. */
  const [sheetStart, setSheetStart] = useState<number | null>(null);
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const navigation = useNavigation();

  const currentSchedule = getScheduleForDate(selectedDate);
  const scheduleItems = currentSchedule?.items || [];
  // Past days are read-only, like the Today tab. Today itself (even items
  // whose time has passed) and future days stay editable.
  const canEdit = isPlanDayEditable(selectedDate);
  const showPastNotice = !canEdit;
  const headerMetrics = planHeaderMetrics({
    isPhone: isCompact,
    space,
    cardPad,
    cardRadius,
    titleSize,
    showPastNotice,
  });
  const collapse = useCollapsingHeader({
    distance: headerMetrics.collapses ? planCollapseDistance(headerMetrics) : 1,
    fadeAt: headerMetrics.accessoryHeight > 0 ? PLAN_ACCESSORY_FADE_AT : undefined,
    snapLayout: false,
  });
  const headerOffset = useMemo(
    () => collapse.heightProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [
        headerMetrics.insetTop + headerMetrics.expandedHeight,
        headerMetrics.insetTop + headerMetrics.compactHeight,
      ],
    }),
    [
      collapse.heightProgress,
      headerMetrics.insetTop,
      headerMetrics.expandedHeight,
      headerMetrics.compactHeight,
    ],
  );
  const [headerBottom, setHeaderBottom] = useState(0);
  const onHeaderLayout = useCallback((height: number, y = 0) => {
    const next = Math.round(y + height);
    setHeaderBottom((prev) => (prev === next ? prev : next));
  }, []);

  useEffect(() => {
    if (!canEdit) {
      setDraggingActivity(null);
      setSheetOpen(false);
    }
  }, [canEdit]);

  const handleCopyToToday = () => {
    const today = new Date();
    confirmCopyToToday({
      alert: Alert.alert,
      date: selectedDate,
      todayHasItems: (getScheduleForDate(today)?.items.length ?? 0) > 0,
      onCopy: (overwrite) => {
        if (copyScheduleToDate(selectedDate, today, { overwrite })) {
          setSelectedDate(today);
        } else {
          Alert.alert('일정을 복사하지 못했어요', '잠시 후 다시 시도해 주세요.');
        }
      },
    });
  };

  const removeItem = canEdit ? removeScheduleItem : undefined;
  const pickerActivities = useMemo(() => orderByUsage(activities, schedules), [activities, schedules]);

  const openTomorrowPrep = () => {
    // Today hosts the sheet (the only seal path) and an inactive tab cannot present
    // a Modal, so focus Today for the sheet; closing it brings the user back to 계획.
    // Do not move the plan tab's selected date, and do not seal from here.
    navigation.navigate('Today' as never);
    openTomorrow({ returnTo: 'PlanSchedule' });
  };

  const handleDateChange = (direction: 'prev' | 'next') => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + (direction === 'next' ? 1 : -1));
    setSelectedDate(newDate);
  };

  const totalMinutes = scheduleItems.reduce((sum, item) => {
    return sum + (item.activity?.durationMinutes || 0);
  }, 0);

  const placeActivity = (activity: Activity, time: string, weekdays: boolean) => {
    const success = addScheduleItem(selectedDate, activity, time, { weekdays });
    if (success) {
      setDraggingActivity(null);
      if (weekdays) {
        Alert.alert('월~금 반복', WEEKDAYS_ADDED_MESSAGE);
      }
    } else {
      const duration = activity.durationMinutes;
      const [hours, minutes] = time.split(':').map(Number);
      const startMinutes = hours * 60 + minutes;
      const endMinutes = startMinutes + duration;
      const endHours = Math.floor(endMinutes / 60);
      const endMins = endMinutes % 60;
      const endTime = `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`;
      Alert.alert(
        '시간 중복',
        `${time}부터 ${endTime}까지 다른 활동과 겹칩니다.\n\n다른 시간을 선택해주세요.`
      );
    }
  };

  const saveFromSheet = (activity: Activity, time: string, weekdays: boolean) => {
    const ok = addScheduleItem(selectedDate, activity, time, { weekdays });
    if (ok && weekdays) {
      Alert.alert('월~금 반복', WEEKDAYS_ADDED_MESSAGE);
    }
    return ok;
  };

  const handleDeleteAll = () => {
    confirmDeleteAllSchedule({
      alert: Alert.alert,
      date: selectedDate,
      count: scheduleItems.length,
      onConfirm: () => removeAllScheduleItems(selectedDate),
    });
  };

  const handleTimeSlotPress = (time: string) => {
    if (!canEdit) return;
    if (draggingActivity) {
      const activity = draggingActivity;
      Alert.alert(
        `${activity.name}, ${time}`,
        '같은 시간에 반복할까요?',
        [
          { text: '취소', style: 'cancel' },
          { text: '오늘만', onPress: () => placeActivity(activity, time, false) },
          { text: '월~금', onPress: () => placeActivity(activity, time, true) },
        ]
      );
    } else {
      // Nothing picked yet: open the activity picker at this slot's time (no dead-end alert).
      const [h, m] = time.split(':').map(Number);
      setSheetStart(h * 60 + m);
      setSheetOpen(true);
    }
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setSheetStart(null);
    setEditItemId(null);
  };

  const toggleClock = () => {
    playSelectionTick();
    setClockOpen(open => !open);
  };

  const saveTimeEdit = (activity: Activity, time: string) => {
    const target = scheduleItems.find(item => item.id === editItemId);
    if (!target) return false;
    const duration = activity.durationMinutes > 0 ? activity.durationMinutes : 30;
    const [hours, minutes] = time.split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return false;
    const endMinutes = hours * 60 + minutes + duration;
    if (endMinutes > 24 * 60) return false;
    const endTime = fromMinutes(endMinutes);
    if (timeEditUnchanged(target, time, endTime)) return true;
    if (checkTimeConflict(selectedDate, time, endTime, target.id)) return false;
    const kept = target.activity ?? activity;
    updateScheduleItem(target.id, {
      startTime: time,
      endTime,
      activity: { ...kept, durationMinutes: duration, id: target.activityId || kept.id },
    });
    return true;
  };

  const applyVacationPreset = (preset: VacationPreset, mode: 'replace' | 'fill') => {
    const plan = planPresetApplication({
      preset,
      activities,
      existing: scheduleItems.map(item => ({ startTime: item.startTime, endTime: item.endTime })),
      mode,
    });
    if (plan.clearExisting) removeAllScheduleItems(selectedDate);
    for (const slot of plan.slots) {
      addScheduleItem(selectedDate, slot.activity, slot.startTime);
    }
  };

  const handleCancelDrag = () => {
    console.log('드래그 취소');
    setDraggingActivity(null);
  };

  const handleSelectActivity = (activity: Activity) => {
    if (!canEdit) return;
    console.log('드래그 모드 시작:', activity.name);
    setDraggingActivity(activity);
  };

  const instructionText = draggingActivity
    ? '원하는 시간을 탭하세요'
    : (isCompact ? COMPACT_SELECT_INSTRUCTION : SELECT_INSTRUCTION);

  const dateButtonSize = isCompact ? 44 : 48;

  const renderActivityCards = (variant: 'list' | 'chip') => (
    activities.map((activity) => (
      <View key={activity.id}>
        <DraggableActivityCard
          activity={activity}
          variant={variant}
          onDragStart={() => handleSelectActivity(activity)}
          onDragEnd={() => {
            // 종료는 타임라인 탭 또는 취소에서만 처리
          }}
          onPress={
            variant === 'chip'
              ? () => handleSelectActivity(activity)
              : undefined
          }
          isDragging={draggingActivity?.id === activity.id}
        />
      </View>
    ))
  );

  const renderScheduleBody = () => (
    viewMode === 'summary' ? (
      <View style={styles.summaryView}>
        <View style={styles.summaryStats}>
          <View style={[styles.statCard, isCompact && styles.statCardCompact]}>
            <Text style={[styles.statNumber, isCompact && styles.statNumberCompact]}>
              {scheduleItems.length}
            </Text>
            <Text style={styles.statLabel}>개 활동</Text>
          </View>
          <View style={[styles.statCard, isCompact && styles.statCardCompact]}>
            <Text style={[styles.statNumber, isCompact && styles.statNumberCompact]}>
              {totalMinutes}
            </Text>
            <Text style={styles.statLabel}>총 시간 (분)</Text>
          </View>
        </View>

        {scheduleItems.length === 0 && !canEdit ? (
          <View style={[styles.dropZone, isCompact && styles.dropZoneCompact]}>
            <Text style={styles.dropZoneTitle}>{PAST_EMPTY_TITLE}</Text>
            <Text style={styles.dropZoneHint}>{PAST_EMPTY_MESSAGE}</Text>
          </View>
        ) : scheduleItems.length === 0 ? (
          <Pressable
            style={({ pressed }) => [
              styles.dropZone,
              isCompact && styles.dropZoneCompact,
              draggingActivity && styles.dropZoneActive,
              pressed && styles.dropZonePressed
            ]}
            onPress={() => {
              if (draggingActivity) {
                addScheduleItem(selectedDate, draggingActivity, '09:00');
                setDraggingActivity(null);
              } else {
                setSheetOpen(true);
              }
            }}
          >
            <MaterialIcons
              name="calendar-today"
              size={isCompact ? 48 : 64}
              color={draggingActivity ? SoftPopColors.primary : SoftPopColors.textSecondary}
            />
            <Text style={[
              styles.dropZoneText,
              draggingActivity && styles.dropZoneTextActive
            ]}>
              {draggingActivity
                ? `「${draggingActivity.name}」 넣으려면 여기를 탭하세요`
                : '+ 활동 추가'
              }
            </Text>
          </Pressable>
        ) : (
          <ScrollView
            style={styles.scheduleItemsList}
            contentContainerStyle={[
              styles.scheduleItemsListContent,
              { paddingBottom: space },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {scheduleItems.map((item) => (
              <ScheduleItemCard
                key={item.id}
                scheduleItem={item}
                onRemove={removeItem && (() => removeItem(item.id))}
                compact={isCompact}
              />
            ))}
          </ScrollView>
        )}
      </View>
    ) : (
      <TimelineViewV2
        scheduleItems={scheduleItems}
        onTimeSlotPress={canEdit ? handleTimeSlotPress : undefined}
        onRemoveItem={removeItem}
        readOnly={!canEdit}
        draggingActivity={draggingActivity}
        contentPaddingBottom={space}
        showNowLine={isToday(toLocalDateString(selectedDate))}
        initialScrollTime={isToday(toLocalDateString(selectedDate)) ? undefined : '07:00'}
      />
    )
  );

  return (
    <ScreenContainer style={isLandscape && styles.containerLandscape}>
      {draggingActivity && !isCompact && (
        <View style={[
          styles.draggingIndicator,
          {
            top: planDragToastTop(headerBottom || headerMetrics.insetTop + headerMetrics.expandedHeight),
            left: Math.max(20, (width - Math.min(width - 40, 400)) / 2),
            width: Math.min(width - 40, 400),
          }
        ]}>
          <Text style={styles.draggingText}>
            「{draggingActivity.name}」 넣을 시간을 탭하세요
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.cancelDragButton,
              pressed && styles.cancelDragButtonPressed
            ]}
            onPress={handleCancelDrag}
          >
            <MaterialIcons
              name="close"
              size={20}
              color={SoftPopColors.white}
            />
          </Pressable>
        </View>
      )}

      {isCompact ? (
        <View style={styles.phoneHeaderHost} pointerEvents="box-none">
        <CollapsingHeaderBar
          testID="plan-header"
          metrics={headerMetrics}
          expandedHeight={headerMetrics.expandedHeight}
          accessoryHeight={headerMetrics.accessoryHeight}
          shadow={clayShadow}
          heightProgress={collapse.heightProgress}
          motionProgress={collapse.motionProgress}
          compactActive={collapse.compactActive}
          faded={collapse.faded}
          onBarLayout={(height) => onHeaderLayout(height)}
          side={() => <PlanClockToggle clockOpen={clockOpen} onToggle={toggleClock} />}
          large={(
            <Text
              testID="plan-header-title"
              accessibilityRole={collapse.compactActive ? undefined : 'header'}
              numberOfLines={1}
              style={[styles.title, styles.titleInline, { fontSize: titleSize, lineHeight: planTitleLine(titleSize) }]}
            >
              {PLAN_LARGE_TITLE}
            </Text>
          )}
          body={(
            <>
            <View style={styles.dateSelector}>
          <Pressable
            style={({ pressed }) => [
              styles.dateButton,
              { width: dateButtonSize, height: dateButtonSize, borderRadius: dateButtonSize / 2 },
              pressed && styles.dateButtonPressed
            ]}
            onPress={() => handleDateChange('prev')}
            accessibilityLabel="이전 날짜"
          >
            <MaterialIcons
              name="chevron-left"
              size={24}
              color={SoftPopColors.text}
            />
          </Pressable>
          <View style={styles.dateLabel}>
            <Text numberOfLines={1} style={[styles.dateText, isCompact && styles.dateTextCompact]}>
              {selectedDate.toLocaleDateString('ko-KR', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [
              styles.dateButton,
              { width: dateButtonSize, height: dateButtonSize, borderRadius: dateButtonSize / 2 },
              pressed && styles.dateButtonPressed
            ]}
            onPress={() => handleDateChange('next')}
            accessibilityLabel="다음 날짜"
          >
            <MaterialIcons
              name="chevron-right"
              size={24}
              color={SoftPopColors.text}
            />
          </Pressable>
        </View>
        <PlanTomorrowPrepButton onPress={openTomorrowPrep} />
          </>
          )}
          accessory={showPastNotice ? (
            <View style={styles.pastNotice}>
              <MaterialIcons name="lock-outline" size={18} color={SoftPopColors.textSecondary} />
              <Text style={styles.pastNoticeText} numberOfLines={1}>{PAST_DAY_NOTICE}</Text>
              {scheduleItems.length > 0 ? (
                <Pressable
                  style={({ pressed }) => [styles.pastNoticeAction, pressed && styles.dateButtonPressed]}
                  onPress={handleCopyToToday}
                  accessibilityLabel="이 일정을 오늘로 복사"
                >
                  <MaterialIcons name="content-copy" size={16} color={SoftPopColors.primary} />
                  <Text style={styles.pastNoticeActionText}>오늘로 복사</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.pastNoticeAction, pressed && styles.dateButtonPressed]}
                  onPress={() => setSelectedDate(new Date())}
                  accessibilityLabel="오늘로 이동"
                >
                  <Text style={styles.pastNoticeActionText}>오늘로 가기</Text>
                </Pressable>
              )}
            </View>
          ) : undefined}
        />
        </View>
      ) : (
        // Full width on purpose: this row spans the two panels, not the 720pt column.
        <View
          testID="plan-header"
          onLayout={(event) => onHeaderLayout(event.nativeEvent.layout.height, event.nativeEvent.layout.y)}
          style={[
            styles.header,
            styles.headerInline,
            clayShadow,
            {
              marginHorizontal: space,
              // iPad area A: 8pt under the status bar (was space 32).
              marginTop: 8,
              paddingHorizontal: space,
              // No vertical padding: the title sits 8 + 2 border = 10pt under the card top,
              // and the panels start right under the header row (about 24pt to 「활동 목록」).
              paddingTop: 0,
              paddingBottom: 0,
              marginBottom: 0,
              borderRadius: cardRadius,
            },
          ]}
        >
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[styles.title, styles.titleInline, { flex: 1, fontSize: titleSize, lineHeight: planTitleLine(titleSize) }]}
          >
            {PLAN_LARGE_TITLE}
          </Text>
          <View style={styles.tabletDateColumn}>
          <View style={styles.dateSelector}>
            <Pressable
              style={({ pressed }) => [
                styles.dateButton,
                { width: dateButtonSize, height: dateButtonSize, borderRadius: dateButtonSize / 2 },
                pressed && styles.dateButtonPressed,
              ]}
              onPress={() => handleDateChange('prev')}
              accessibilityLabel="이전 날짜"
            >
              <MaterialIcons name="chevron-left" size={24} color={SoftPopColors.text} />
            </Pressable>
            <View style={styles.dateLabel}>
              <Text numberOfLines={1} style={[styles.dateText, isCompact && styles.dateTextCompact]}>
                {selectedDate.toLocaleDateString('ko-KR', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </Text>
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.dateButton,
                { width: dateButtonSize, height: dateButtonSize, borderRadius: dateButtonSize / 2 },
                pressed && styles.dateButtonPressed,
              ]}
              onPress={() => handleDateChange('next')}
              accessibilityLabel="다음 날짜"
            >
              <MaterialIcons name="chevron-right" size={24} color={SoftPopColors.text} />
            </Pressable>
          </View>
          <PlanTomorrowPrepButton onPress={openTomorrowPrep} align="inline" />
          </View>
          <PlanClockToggle clockOpen={clockOpen} onToggle={toggleClock} />
        </View>
      )}

      {!isCompact && !canEdit && (
        <View style={[styles.pastNotice, { marginHorizontal: space, marginTop: space }]}>
          <MaterialIcons name="lock-outline" size={18} color={SoftPopColors.textSecondary} />
          <Text style={styles.pastNoticeText} numberOfLines={1}>{PAST_DAY_NOTICE}</Text>
          {scheduleItems.length > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.pastNoticeAction, pressed && styles.dateButtonPressed]}
              onPress={handleCopyToToday}
              accessibilityLabel="이 일정을 오늘로 복사"
            >
              <MaterialIcons name="content-copy" size={16} color={SoftPopColors.primary} />
              <Text style={styles.pastNoticeActionText}>오늘로 복사</Text>
            </Pressable>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.pastNoticeAction, pressed && styles.dateButtonPressed]}
              onPress={() => setSelectedDate(new Date())}
              accessibilityLabel="오늘로 이동"
            >
              <Text style={styles.pastNoticeActionText}>오늘로 가기</Text>
            </Pressable>
          )}
        </View>
      )}

      {isCompact ? (
        // Phones: time-ordered list + "+ 추가" sheet (no slot grid, so no partly covered dead slots).
        // Header with '+ 추가' is pinned above the scroll so it stays reachable with many items.
        <Animated.View style={{ flex: 1, marginTop: headerOffset }}>
            {!clockOpen ? (
            <View style={[styles.panelHeader, styles.phonePinnedHeader, { marginHorizontal: space }]}>
              <Text style={styles.panelTitle}>
                {scheduleItems.length > 0 ? `일정 ${scheduleItems.length}개, ${totalMinutes}분` : '일정표'}
              </Text>
              {canEdit && scheduleItems.length > 0 && (
                <View style={styles.phoneHeaderActions}>
                <Pressable
                  style={({ pressed }) => [
                    styles.deleteAllButton,
                    styles.deleteAllButtonCompact,
                    pressed && styles.deleteAllButtonPressed
                  ]}
                  onPress={handleDeleteAll}
                  accessibilityLabel="모든 일정 삭제"
                >
                  <MaterialIcons name="delete-outline" size={18} color={SoftPopColors.error} />
                  <Text style={styles.deleteAllText}>모두 삭제</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.phoneHeaderAdd, { backgroundColor: tokens.action.primary }, pressed && { opacity: 0.85 }]}
                  onPress={() => setSheetOpen(true)}
                  accessibilityLabel="활동 추가"
                >
                  <MaterialIcons name="add" size={20} color={SoftPopColors.white} />
                  <Text style={styles.phoneHeaderAddText}>추가</Text>
                </Pressable>
                </View>
              )}
            </View>
            ) : null}
        {clockOpen ? (
          <VacationDialPanel
            width={width}
            height={height}
            items={scheduleItems}
            activities={activities}
            isToday={isToday(toLocalDateString(selectedDate))}
            canEdit={canEdit}
            pastEmpty={!canEdit && scheduleItems.length === 0}
            bottomInset={tabBarOffset}
            onAddAt={(startMin) => {
              setSheetStart(startMin);
              setSheetOpen(true);
            }}
            onEditItem={(item: ScheduleItem) => {
              setEditItemId(item.id);
              setSheetOpen(true);
            }}
            onApplyPreset={applyVacationPreset}
          />
        ) : (
        <Animated.ScrollView
          ref={collapse.scrollRef}
          style={styles.contentCompact}
          contentContainerStyle={[
            styles.contentCompactInner,
            { paddingHorizontal: space, gap: 12, paddingBottom: scrollEndPadding },
          ]}
          onScroll={collapse.onScroll}
          onScrollEndDrag={collapse.onScrollEndDrag}
          onMomentumScrollEnd={collapse.onMomentumScrollEnd}
          scrollEventThrottle={collapse.scrollEventThrottle}
        >
          <View style={[styles.schedulePanel, styles.schedulePanelCompact, { padding: 0, backgroundColor: 'transparent', borderWidth: 0, elevation: 0, shadowOpacity: 0 }]}>
            {scheduleItems.length === 0 && !canEdit ? (
              <PhoneEmpty
                icon="event-busy"
                title={PAST_EMPTY_TITLE}
                message={PAST_EMPTY_MESSAGE}
                isSmallPhone={isSmallPhone}
              />
            ) : scheduleItems.length === 0 ? (
              <PhoneEmpty
                icon="event-available"
                title={OPEN_EMPTY_TITLE}
                message={OPEN_EMPTY_MESSAGE}
                isSmallPhone={isSmallPhone}
              >
                <Pressable
                  style={({ pressed }) => [styles.phoneAddButton, { backgroundColor: tokens.action.primary, borderRadius: 12 }, pressed && { opacity: 0.85 }]}
                  onPress={() => setSheetOpen(true)}
                  accessibilityLabel="첫 활동 추가"
                >
                  <MaterialIcons name="add" size={22} color={SoftPopColors.white} />
                  <Text style={styles.phoneAddText}>첫 활동 추가</Text>
                </Pressable>
              </PhoneEmpty>
            ) : (
              <View style={styles.phoneList}>
                {(() => {
                  const ordered = sortByStart(scheduleItems);
                  const nowMin = isToday(toLocalDateString(selectedDate))
                    ? new Date().getHours() * 60 + new Date().getMinutes()
                    : null;
                  let placed = nowMin == null;
                  return ordered.flatMap((item) => {
                    const start = Number(item.startTime.slice(0, 2)) * 60 + Number(item.startTime.slice(3, 5));
                    const nodes = [];
                    if (!placed && nowMin != null && start > nowMin) {
                      placed = true;
                      nodes.push(<NowMarker key="now-marker" minutes={nowMin} />);
                    }
                    nodes.push(
                      <ScheduleItemCard
                        key={item.id}
                        scheduleItem={item}
                        onRemove={removeItem && (() => removeItem(item.id))}
                      />,
                    );
                    return nodes;
                  }).concat(!placed && nowMin != null ? [<NowMarker key="now-marker-end" minutes={nowMin} />] : []);
                })()}
              </View>
            )}
          </View>
        </Animated.ScrollView>
        )}
        </Animated.View>
      ) : clockOpen && width >= 840 ? (
        <View style={[styles.content, { padding: 24, paddingTop: 12, paddingBottom: Math.max(tabBarOffset + 8, tabBarChrome.barHeight + 16) }]}>
          <VacationDialPanel
            width={width}
            height={height}
            items={scheduleItems}
            activities={activities}
            isToday={isToday(toLocalDateString(selectedDate))}
            canEdit={canEdit}
            pastEmpty={!canEdit && scheduleItems.length === 0}
            onAddAt={(startMin) => {
              setSheetStart(startMin);
              setSheetOpen(true);
            }}
            onEditItem={(item: ScheduleItem) => {
              setEditItemId(item.id);
              setSheetOpen(true);
            }}
            onApplyPreset={applyVacationPreset}
          />
        </View>
      ) : (
        // Bottom padding keeps both panels above the floating tab bar.
        <View style={[styles.content, { padding: space, paddingTop: 12, gap: space, paddingBottom: Math.max(tabBarOffset + 8, tabBarChrome.barHeight + 16) }, styles.planBodyTabletTop]}>
          <View style={[styles.activityListPanel, { padding: 24 }, tokens.id === 'kids' && styles.kidsFlatPanel]}>
            <View style={styles.panelHeader}>
              <MaterialIcons
                name="list"
                size={28}
                color={SoftPopColors.primary}
              />
              <Text style={styles.panelTitle}>활동 목록</Text>
            </View>
            <ScrollView
              style={styles.activityList}
              contentContainerStyle={{ paddingBottom: space }}
              showsVerticalScrollIndicator={false}
            >
              {activities.length === 0 ? (
                <View style={styles.emptyListState}>
                  <MaterialIcons
                    name="inbox"
                    size={48}
                    color={SoftPopColors.textSecondary}
                  />
                  <Text style={styles.emptyListTitle}>활동이 없어요</Text>
                  <Text style={styles.emptyListText}>활동을 추가해 보세요</Text>
                </View>
              ) : (
                <View style={styles.activityListContent}>
                  <View style={styles.instructionBanner}>
                    {draggingActivity && canEdit ? (
                      <IconTile
                        name={uiGlyph('planHint').icon}
                        size={32}
                        tileColor={uiGlyph('planHint').tile}
                      />
                    ) : (
                      <MaterialIcons
                        name="info-outline"
                        size={22}
                        color={SoftPopColors.primary}
                      />
                    )}
                    <Text style={styles.instructionText}>
                      {!canEdit
                        ? PAST_DAY_NOTICE
                        : draggingActivity
                        ? '타임라인에서 시간을 탭하세요'
                        : SELECT_INSTRUCTION}
                    </Text>
                  </View>
                  {/* Past day: cards are visibly inactive, not silently dead. */}
                  <View
                    style={[styles.activityCardsWrapper, !canEdit && { opacity: 0.4 }]}
                    pointerEvents={canEdit ? 'auto' : 'none'}
                    accessibilityElementsHidden={!canEdit}
                  >
                    {renderActivityCards('list')}
                  </View>
                </View>
              )}
            </ScrollView>
          </View>

          <View style={[styles.schedulePanel, tokens.id === 'kids' && styles.kidsFlatPanel]}>
            {!clockOpen ? (
            <View style={[styles.panelHeader, { backgroundColor: tokens.bg.canvas, zIndex: 2 }]}>
              <MaterialIcons
                name="calendar-today"
                size={28}
                color={SoftPopColors.secondary}
              />
              <Text style={styles.panelTitle}>일정표</Text>
              {canEdit && scheduleItems.length > 0 && (
                <Pressable
                  style={({ pressed }) => [
                    styles.deleteAllButton,
                    pressed && styles.deleteAllButtonPressed
                  ]}
                  onPress={handleDeleteAll}
                  accessibilityLabel="모든 일정 삭제"
                >
                  <MaterialIcons
                    name="delete-outline"
                    size={20}
                    color={SoftPopColors.error}
                  />
                  <Text style={styles.deleteAllText}>모두 삭제</Text>
                </Pressable>
              )}
              {!clockOpen ? <View style={styles.viewModeButtons}>
                <Pressable
                  style={({ pressed }) => [
                    styles.viewModeButton,
                    viewMode === 'summary' && styles.viewModeButtonActive,
                    pressed && styles.viewModeButtonPressed,
                  ]}
                  onPress={() => setViewMode('summary')}
                  accessibilityLabel="요약 보기"
                >
                  <Text
                    style={[
                      styles.viewModeButtonText,
                      viewMode === 'summary' && styles.viewModeButtonTextActive,
                    ]}
                  >
                    요약
                  </Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.viewModeButton,
                    viewMode === 'timeline' && styles.viewModeButtonActive,
                    pressed && styles.viewModeButtonPressed,
                  ]}
                  onPress={() => setViewMode('timeline')}
                  accessibilityLabel="타임라인 보기"
                >
                  <Text
                    style={[
                      styles.viewModeButtonText,
                      viewMode === 'timeline' && styles.viewModeButtonTextActive,
                    ]}
                  >
                    타임라인
                  </Text>
                </Pressable>
              </View> : null}
            </View>
            ) : null}
            <View style={{ flex: 1, overflow: 'hidden' }}>
              {clockOpen ? (
                <VacationDialPanel
                  width={width}
                  height={height}
                  items={scheduleItems}
                  activities={activities}
                  isToday={isToday(toLocalDateString(selectedDate))}
                  canEdit={canEdit}
                  pastEmpty={!canEdit && scheduleItems.length === 0}
                  onAddAt={(startMin) => {
                    setSheetStart(startMin);
                    setSheetOpen(true);
                  }}
                  onEditItem={(item: ScheduleItem) => {
                    setEditItemId(item.id);
                    setSheetOpen(true);
                  }}
                  onApplyPreset={applyVacationPreset}
                />
              ) : renderScheduleBody()}
              {!clockOpen && viewMode === 'timeline' && (
                <>
                  {/* Fully opaque strip under the 일정표 header, taller than the old 12pt strip plus fade, so scrolled-past rows never show through. */}
                  <View
                    pointerEvents="none"
                    testID="plan-header-mask"
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, height: TIMELINE_TOP_PADDING + 24, backgroundColor: tokens.bg.canvas }}
                  />
                </>
              )}
            </View>
          </View>
        </View>
      )}
      <AddActivitySheet
        visible={sheetOpen}
        activities={editItemId
          ? (() => {
            const editing = scheduleItems.find(item => item.id === editItemId);
            return editing?.activity ? [editing.activity] : pickerActivities;
          })()
          : pickerActivities}
        items={scheduleItems
          .filter(item => item.id !== editItemId)
          .map(i => ({ id: i.id, startTime: i.startTime, endTime: i.endTime, name: i.activity?.name }))}
        nowMin={isToday(toLocalDateString(selectedDate)) ? new Date().getHours() * 60 + new Date().getMinutes() : undefined}
        startSeed={sheetStart}
        timeOnly={!!editItemId}
        timeSeed={(() => {
          const editing = scheduleItems.find(item => item.id === editItemId);
          return editing ? timeEditSeed(editing) : null;
        })()}
        onClose={closeSheet}
        onSave={editItemId ? saveTimeEdit : saveFromSheet}
        onManageActivities={() => { closeSheet(); navigation.navigate('Activities' as never); }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  // In-flow, zero height: the absolute bar then starts below the safe-area padding.
  phoneHeaderHost: {
    height: 0,
    zIndex: 2,
    elevation: HEADER_ELEVATION,
  },
  container: {
    flex: 1,
    backgroundColor: SoftPopColors.background,
  },
  containerLandscape: {
    paddingTop: 0,
  },
  // iPad r2: body starts right under the tablet header (cancels the 12pt top padding above).
  planBodyTabletTop: {
    paddingTop: 0,
  },
  header: {
    padding: 32,
    paddingBottom: 20,
    backgroundColor: SoftPopColors.white,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: SoftPopColors.text,
    marginBottom: 20,
    lineHeight: 40,
      },
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    gap: 12,
  },
  dateButton: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SoftPopColors.white,
    borderRadius: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0,
    shadowRadius: 3,
    elevation: 0,
  },
  dateButtonPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 2,
    elevation: 0,
  },
  dateLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexShrink: 1,
  },
  // Tablet header is one row: title · ‹ date › · 내일 준비.
  tabletDateColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 0,
    paddingVertical: 12,
  },
  titleInline: {
    flexShrink: 1,
    marginBottom: 0,
  },
  tomorrowPrepRow: {
    alignItems: 'center',
    marginTop: PLAN_TOMORROW_PREP_GAP,
  },
  tomorrowPrepRowEnd: {
    alignItems: 'flex-end',
  },
  tomorrowPrepRowInline: {
    marginTop: 0,
  },
  tomorrowPrepButton: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: MIN_TOUCH_TARGET / 2,
    backgroundColor: BrandAccent.soft,
  },
  tomorrowPrepText: {
    fontSize: 15,
    color: BrandAccent.text,
  },
  dateText: {
    fontSize: 18,
    fontWeight: '600',
    color: SoftPopColors.text,
    paddingHorizontal: 12,
        flexShrink: 1,
    textAlign: 'center',
  },
  dateTextCompact: {
    fontSize: 16,
    paddingHorizontal: 4,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    padding: 32,
    gap: 32,
  },
  contentCompact: {
    flex: 1,
    minHeight: 0,
  },
  contentCompactInner: {
    flexGrow: 1,
    flexDirection: 'column',
  },
  activityListPanel: {
    flex: 1,
    backgroundColor: SoftPopColors.white,
    borderRadius: 16,
    padding: 24,
    maxWidth: 400,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
  },
  activityChipsPanel: {
    flexShrink: 0,
    backgroundColor: SoftPopColors.white,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
  },
  activityChipsContent: {
    gap: 8,
    paddingVertical: 4,
    paddingRight: 8,
  },
  emptyChipsText: {
    fontSize: 14,
    color: SoftPopColors.textSecondary,
        paddingVertical: 8,
  },
  selectedChipBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: SoftPopColors.primary,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectedChipInfo: {
    flex: 1,
  },
  selectedChipLabel: {
    fontSize: 12,
    color: SoftPopColors.white,
    opacity: 0.85,
      },
  selectedChipName: {
    fontSize: 16,
    color: SoftPopColors.white,
      },
  schedulePanel: {
    flex: 2,
    backgroundColor: SoftPopColors.white,
    borderRadius: 16,
    padding: 24,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
    minHeight: 0,
  },
  kidsFlatPanel: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  schedulePanelCompact: {
    flex: 1,
    maxWidth: '100%',
    minHeight: 180,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
    flexWrap: 'wrap',
  },
  panelTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: SoftPopColors.text,
    flex: 1,
      },
  viewModeButtons: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: SoftPopColors.background,
    borderRadius: 16,
    padding: 4,
  },
  viewModeButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    ...(Platform.OS === 'ios' && {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0,
      shadowRadius: 2,
    }),
  },
  viewModeButtonCompact: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: MIN_TOUCH_TARGET,
  },
  viewModeButtonActive: {
    backgroundColor: '#0F1419',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0,
    shadowRadius: 3,
    elevation: 0,
  },
  viewModeButtonPressed: {
    transform: [{ translateY: 1 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 1,
    elevation: 0,
  },
  viewModeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: SoftPopColors.textSecondary,
      },
  viewModeButtonTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
      },
  activityList: {
    flex: 1,
  },
  activityListContent: {
    paddingVertical: 8,
  },
  activityCardsWrapper: {
    gap: 12,
    paddingVertical: 8,
  },
  instructionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SoftPopColors.todaySurface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    gap: 8,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 4,
    elevation: 0,
  },
  instructionBannerCompact: {
    padding: 8,
    marginBottom: 8,
  },
  instructionText: {
    fontSize: 14,
    fontWeight: '600',
    color: SoftPopColors.primary,
    flex: 1,
    lineHeight: 20,
      },
  instructionTextCompact: {
    fontSize: 13,
    lineHeight: 18,
  },
  pastNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: SoftPopColors.white,
  },
  pastNoticeText: {
    flex: 1,
        fontSize: 15,
    color: SoftPopColors.textSecondary,
  },
  pastNoticeAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#868E96',
  },
  pastNoticeActionText: {
        fontSize: 14,
    color: SoftPopColors.primary,
  },
  deleteAllButton: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#868E96',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0,
    shadowRadius: 3,
    elevation: 0,
  },
  deleteAllButtonCompact: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 4,
  },
  deleteAllButtonPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 2,
    elevation: 0,
  },
  deleteAllText: {
    fontSize: 16,
    fontWeight: '600',
    color: SoftPopColors.error,
      },
  emptyListState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 48,
  },
  emptyListTitle: {
    fontSize: 18,
    color: SoftPopColors.text,
    textAlign: 'center',
    marginTop: 16,
      },
  emptyListText: {
    fontSize: 15,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
      },
  summaryView: {
    flex: 1,
    minHeight: 0,
  },
  summaryStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 24,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: SoftPopColors.white,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
  },
  statCardCompact: {
    padding: 12,
    borderRadius: 16,
  },
  statNumber: {
    fontSize: 36,
    fontWeight: '700',
    color: SoftPopColors.secondary,
    marginBottom: 8,
      },
  statNumberCompact: {
    fontSize: 28,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 16,
    color: SoftPopColors.textSecondary,
    fontWeight: '600',
      },
  dropZone: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SoftPopColors.background,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: SoftPopColors.textSecondary,
    borderStyle: 'dashed',
    padding: 48,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 4,
    elevation: 0,
  },
  dropZoneCompact: {
    padding: 24,
  },
  dropZonePressed: {
    transform: [{ scale: 0.98 }],
  },
  dropZoneTitle: {
    fontSize: 20,
    color: SoftPopColors.text,
    textAlign: 'center',
      },
  dropZoneHint: {
    fontSize: 16,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
      },
  dropZoneText: {
    fontSize: 18,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
    marginTop: 20,
    fontWeight: '600',
      },
  dropZoneActive: {
    backgroundColor: SoftPopColors.todaySurface,
    borderColor: SoftPopColors.primary,
    borderWidth: 4,
    borderStyle: 'solid',
  },
  dropZoneTextActive: {
    color: SoftPopColors.primary,
    fontWeight: '700',
      },
  phonePinnedHeader: {
    marginTop: 8,
    marginBottom: 8,
  },
  phoneHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  phoneHeaderAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: SoftPopColors.primary,
  },
  phoneHeaderAddText: {
    fontSize: 16,
    color: SoftPopColors.white,
      },
  phoneList: {
    gap: 12,
  },
  phoneEmpty: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 32,
    paddingHorizontal: 8,
  },
  phoneEmptySmall: {
    gap: 8,
    paddingVertical: 24,
  },
  phoneEmptyTitle: {
    fontSize: 20,
    color: SoftPopColors.text,
    textAlign: 'center',
      },
  phoneEmptyTitleSmall: {
    fontSize: 18,
  },
  phoneEmptyMessage: {
    fontSize: 16,
    lineHeight: 22,
    color: SoftPopColors.textSecondary,
    textAlign: 'center',
      },
  phoneEmptyMessageSmall: {
    fontSize: 15,
    lineHeight: 20,
  },
  phoneAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 24,
    borderRadius: 12,
    backgroundColor: SoftPopColors.primary,
    alignSelf: 'stretch',
  },
  phoneAddText: {
    fontSize: 18,
    color: SoftPopColors.white,
      },
  scheduleItemsList: {
    flex: 1,
  },
  scheduleItemsListContent: {
    paddingVertical: 8,
    paddingBottom: 48,
    gap: 12,
  },
  draggingIndicator: {
    position: 'absolute',
    backgroundColor: SoftPopColors.primary,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0,
    shadowRadius: 12,
    elevation: 0,
    zIndex: 1000,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  draggingText: {
    fontSize: 18,
    color: SoftPopColors.white,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
      },
  cancelDragButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 20,
  },
  cancelDragButtonPressed: {
    transform: [{ scale: 0.9 }],
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
});
