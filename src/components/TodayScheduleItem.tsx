/**
 * TodayScheduleItem 컴포넌트
 * 오늘의 일정 전용 아이템 카드 (체크박스 + 스와이프 완료/알림)
 * Soft Pop 3D (Claymorphism) 디자인 적용
 */

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, Animated, Easing } from 'react-native';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { Swipeable } from 'react-native-gesture-handler';
import { UiIcon as MaterialIcons } from './icons/UiIcon';
import { ScheduleItem } from '../types';
import ActivityIcon from './ActivityIcon';
import { categoryBarColor, categoryCardSurface, categoryGlyphColor } from '../constants/designTokens';
import { SoftPopColors } from '../constants/theme';
import { useDesignTheme } from '../contexts/ThemeContext';
import { overdueScheduleAppearance } from '../utils/overdueCard';
import { getClayShadow, useLayout } from '../hooks/useLayout';
import { useMinuteClock } from '../hooks/useMinuteClock';
import { getCheckboxState } from '../utils/completionLogic';
import { remainingRingViewModel, scheduleLeadingIconSize } from '../utils/remainingRing';
import RemainingTimeRing from './RemainingTimeRing';

interface TodayScheduleItemProps {
  scheduleItem: ScheduleItem;
  itemStatus: 'upcoming' | 'current' | 'completed' | 'missed' | 'future';
  onToggleComplete: () => void;
  onSwipeComplete?: () => void;
  onToggleNotification?: () => void;
  notificationEnabled?: boolean;
  swipeEnabled?: boolean;
  /** Tap on a dimmed (locked) checkbox: explain why instead of doing nothing. */
  onDisabledPress?: () => void;
  /** Night-before seal caption. Display only; completion stays on the existing path. */
  sealedCaption?: string;
  /** Past-day look-back: caption stays, checks stay locked. */
  sealedCaptionReadOnly?: boolean;
}

export default function TodayScheduleItem({
  scheduleItem,
  itemStatus,
  onToggleComplete,
  onSwipeComplete,
  onToggleNotification,
  notificationEnabled = false,
  swipeEnabled = true,
  onDisabledPress,
  sealedCaption,
  sealedCaptionReadOnly = false,
}: TodayScheduleItemProps) {
  const { isCompact, cardRadius } = useLayout();
  const { tokens } = useDesignTheme();
  const swipeRef = useRef<Swipeable>(null);
  const handlingRef = useRef(false);
  const reduceMotion = useReduceMotion();
  const minuteNow = useMinuteClock(itemStatus === 'current');
  const isCompleted = scheduleItem.status === 'completed';
  // Check "pop": the box dips and springs back with the tick growing in;
  // unchecking shrinks the tick away. Only on a change, not on first render.
  const pop = useRef(new Animated.Value(1)).current;
  const tick = useRef(new Animated.Value(isCompleted ? 1 : 0)).current;
  const wasCompleted = useRef(isCompleted);
  useEffect(() => {
    if (wasCompleted.current === isCompleted) return;
    wasCompleted.current = isCompleted;
    if (reduceMotion) {
      pop.setValue(1);
      tick.setValue(isCompleted ? 1 : 0);
      return;
    }
    pop.setValue(1);
    const anim = Animated.timing(tick, {
      toValue: isCompleted ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [isCompleted, reduceMotion, pop, tick]);

  const activity = scheduleItem.activity;
  if (!activity) return null;

  const ring = remainingRingViewModel({
    itemStatus,
    now: minuteNow,
    startTime: scheduleItem.startTime,
    endTime: scheduleItem.endTime,
    reduceMotion,
    isCompact,
  });
  const canComplete = swipeEnabled && itemStatus !== 'future';
  const canNotify = Boolean(onToggleNotification) && (itemStatus === 'upcoming' || itemStatus === 'future');

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    return `${hours}:${minutes}`;
  };

  const barColor = categoryBarColor(activity?.category);
  const cardFill = categoryCardSurface(tokens);
  const iconColor = categoryGlyphColor(activity?.category, tokens);
  const getStatusStyle = () => {
    const flat = {
      backgroundColor: cardFill,
      borderColor: tokens.border.subtle,
      borderWidth: 1,
      opacity: 1,
    };
    switch (itemStatus) {
      case 'current':
        return flat;
      case 'completed':
        return {
          ...flat,
          backgroundColor: tokens.id === 'kids' ? '#FFFFFF' : SoftPopColors.completeSurface,
        };
      case 'missed': {
        // Same card as any other item. Lateness is only the amber tag.
        overdueScheduleAppearance(cardFill);
        return flat;
      }
      case 'future':
        return flat;
      default:
        return flat;
    }
  };

  const getStatusBadge = (): {
    text: string;
    color: string;
    icon?: 'play-circle' | 'schedule' | 'event';
    iconColor?: string;
    backgroundColor?: string;
  } | null => {
    switch (itemStatus) {
      case 'current':
        return {
          text: '지금 할 시간',
          color: SoftPopColors.now,
          icon: 'play-circle' as const,
        };
      case 'missed': {
        const look = overdueScheduleAppearance(SoftPopColors.white);
        return {
          text: look.tag.text,
          color: look.tag.textColor,
          iconColor: look.tag.iconColor,
          backgroundColor: look.tag.backgroundColor,
        };
      }
      case 'future':
        return {
          text: '예정된 일정',
          color: SoftPopColors.textSecondary,
          icon: 'event' as const,
        };
      default:
        return null;
    }
  };

  // swipeEnabled is true only on the editable day (today): there a completed
  // item can be tapped to un-complete; past stays read-only, future disabled.
  const checkbox = getCheckboxState({
    isCompleted,
    itemStatus,
    isEditableDay: swipeEnabled,
  });
  const isDisabled = checkbox.disabled;
  const statusBadge = getStatusBadge();

  const closeSoon = () => {
    requestAnimationFrame(() => swipeRef.current?.close());
  };

  const runOnce = (fn: () => void) => {
    if (handlingRef.current) return;
    handlingRef.current = true;
    fn();
    closeSoon();
    setTimeout(() => {
      handlingRef.current = false;
    }, 400);
  };

  const renderLeftActions = () => {
    if (!canComplete) return null;
    return (
      <View style={[styles.action, styles.completeAction, { borderRadius: cardRadius }]}>
        <MaterialIcons
          name={isCompleted ? 'undo' : 'check-circle'}
          size={28}
          color={SoftPopColors.white}
        />
        <Text style={styles.actionText}>{isCompleted ? '되돌리기' : '완료'}</Text>
      </View>
    );
  };

  const renderRightActions = () => {
    if (!canNotify) return null;
    return (
      <View style={[styles.action, styles.notifyAction, { borderRadius: cardRadius }]}>
        <MaterialIcons
          name={notificationEnabled ? 'notifications-off' : 'notifications-active'}
          size={28}
          color={SoftPopColors.white}
        />
        <Text style={styles.actionText}>{notificationEnabled ? '알림 끄기' : '알림'}</Text>
      </View>
    );
  };

  const showComplete = itemStatus === 'current';
  const card = (
    <View
      style={[
        styles.card,
        getStatusStyle(),
        getClayShadow(isCompact),
        isCompact && styles.cardCompact,
        { borderRadius: cardRadius, overflow: 'hidden' },
        showComplete && styles.cardWithAction,
      ]}
    >
      <View pointerEvents="none" style={[styles.categoryBar, { backgroundColor: barColor }]} />
      <View style={styles.cardRow}>
      <Pressable
        style={({ pressed }) => [
          styles.checkboxContainer,
          isDisabled && styles.checkboxContainerDisabled,
          pressed && !isDisabled && styles.checkboxContainerPressed,
        ]}
        onPress={isDisabled ? onDisabledPress : onToggleComplete}
        disabled={isDisabled && !onDisabledPress}
        hitSlop={4}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isCompleted, disabled: isDisabled }}
        accessibilityLabel={checkbox.accessibilityLabel}
      >
        <Animated.View
          style={[
            styles.checkbox,
            isDisabled && styles.checkboxDisabled,
            {
              borderWidth: 2,
              borderColor: isCompleted ? tokens.status.success : tokens.control.ring,
              backgroundColor: isCompleted ? tokens.status.success : 'transparent',
              transform: [{ scale: pop }],
            },
          ]}
        >
          <Animated.View style={{ opacity: tick, transform: [{ scale: tick }] }}>
            <MaterialIcons
              name="check"
              size={20}
              color={tokens.status.onSuccess}
            />
          </Animated.View>
        </Animated.View>
      </Pressable>

      <View style={styles.infoContainer}>
        <View style={styles.emojiWrapper}>
          {ring.visible ? (
            <RemainingTimeRing model={ring} activity={activity} />
          ) : (
            <ActivityIcon
              activity={activity}
              size={scheduleLeadingIconSize(isCompact)}
              flat={tokens.id !== 'kids'}
              color={iconColor}
            />
          )}
        </View>

        <View style={styles.textInfo}>
          <View style={styles.titleRow}>
            <Text
              style={[
                styles.name,
                isCompact && styles.nameCompact,
                { color: tokens.text.primary, opacity: 1 },
              ]}
              numberOfLines={2}
              ellipsizeMode="tail"
              lineBreakStrategyIOS="hangul-word"
            >
              {activity.name}
            </Text>
            {(itemStatus === 'upcoming' || itemStatus === 'future') && (
              <Pressable
                style={({ pressed }) => [
                  styles.notificationButton,
                  pressed && styles.notificationButtonPressed,
                ]}
                onPress={onToggleNotification}
                accessibilityLabel="알림 설정"
              >
                <MaterialIcons
                  name={notificationEnabled ? 'notifications-active' : 'notifications-none'}
                  size={24}
                  color={notificationEnabled ? SoftPopColors.primary : SoftPopColors.textSecondary}
                />
              </Pressable>
            )}
          </View>

          <View style={styles.timeContainer}>
            <Text style={[styles.time, styles.tabular, { color: tokens.text.secondary }]}>
              {formatTime(scheduleItem.startTime)} - {formatTime(scheduleItem.endTime)}
            </Text>
            <Text style={styles.duration}>
              ({activity.durationMinutes}분)
            </Text>
          </View>

          {sealedCaption ? (
            <Text
              style={[styles.sealedCaption, { color: tokens.text.secondary }]}
              accessibilityLabel={sealedCaptionReadOnly ? `${sealedCaption}, 읽기 전용` : sealedCaption}
            >
              {sealedCaption}
            </Text>
          ) : null}

          {statusBadge && (
            <View style={[styles.statusBadge, {
              backgroundColor: statusBadge.backgroundColor ?? tokens.bg.canvas,
            }]}>
              {statusBadge.icon ? (
                <MaterialIcons
                  name={statusBadge.icon}
                  size={16}
                  color={statusBadge.iconColor ?? statusBadge.color}
                />
              ) : null}
              <Text style={[styles.statusBadgeText, { color: statusBadge.color }]}>
                {statusBadge.text}
              </Text>
            </View>
          )}
        </View>
      </View>
      </View>
      {showComplete ? (
        <Pressable
          style={({ pressed }) => [
            styles.completeButton,
            { backgroundColor: tokens.action.primary },
            pressed && { opacity: 0.85 },
          ]}
          onPress={onToggleComplete}
          accessibilityRole="button"
          accessibilityLabel="지금 활동 완료"
        >
          <Text style={[styles.completeButtonText, { color: tokens.action.onPrimary }]}>완료했어요</Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (!canComplete && !canNotify) {
    return <View style={styles.swipeContainer}>{card}</View>;
  }

  return (
    <Swipeable
      ref={swipeRef}
      containerStyle={styles.swipeContainer}
      friction={2}
      leftThreshold={56}
      rightThreshold={56}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={canComplete ? renderLeftActions : undefined}
      renderRightActions={canNotify ? renderRightActions : undefined}
      onSwipeableOpen={(direction) => {
        if (direction === 'left') {
          runOnce(onSwipeComplete ?? onToggleComplete);
        } else if (canNotify && onToggleNotification) {
          runOnce(onToggleNotification);
        } else {
          closeSoon();
        }
      }}
    >
      {card}
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  swipeContainer: {
    marginBottom: 12,
  },
  card: {
    flexDirection: 'column',
    alignItems: 'stretch',
    borderRadius: 16,
    padding: 20,
    gap: 16,
    backgroundColor: SoftPopColors.white,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    minHeight: 100,
  },
  cardCompact: {
    padding: 12,
    minHeight: 80,
    gap: 8,
  },
  action: {
    width: 96,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  completeAction: {
    backgroundColor: SoftPopColors.complete,
    marginRight: 8,
  },
  notifyAction: {
    backgroundColor: SoftPopColors.primary,
    marginLeft: 8,
  },
  actionText: {
    color: SoftPopColors.white,
    fontSize: 13,
      },
  checkboxContainer: {
    padding: 8,
  },
  checkboxContainerDisabled: {
    opacity: 0.5,
  },
  checkboxContainerPressed: {
    transform: [{ scale: 0.95 }],
  },
  checkbox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: SoftPopColors.textSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SoftPopColors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 3,
    elevation: 0,
  },
  checkboxChecked: {
    backgroundColor: SoftPopColors.complete,
    borderColor: SoftPopColors.complete,
    shadowColor: SoftPopColors.complete,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0,
    shadowRadius: 5,
    elevation: 0,
  },
  checkboxDisabled: {
    opacity: 0.5,
  },
  infoContainer: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  emojiWrapper: {
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textInfo: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  name: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontSize: 18,
    fontWeight: '600',
    color: SoftPopColors.text,
    lineHeight: 24,
      },
  nameCompact: {
    fontSize: 16,
    lineHeight: 22,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  cardWithAction: {
    paddingBottom: 12,
  },
  categoryBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 4,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  completeButton: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  completeButtonText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  nameCompleted: {
    textDecorationLine: 'none',
    color: SoftPopColors.text,
    opacity: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  time: {
    flexShrink: 0,
    fontSize: 15,
    color: SoftPopColors.textSecondary,
    lineHeight: 20,
      },
  duration: {
    flexShrink: 0,
    fontSize: 13,
    color: SoftPopColors.textSecondary,
    lineHeight: 18,
      },
  sealedCaption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignSelf: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 3,
    ...(Platform.OS !== 'android' && {
      elevation: 0,
    }),
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
      },
  notificationButton: {
    flexShrink: 0,
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SoftPopColors.background,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0,
    shadowRadius: 3,
    elevation: 0,
  },
  notificationButtonPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 2,
    elevation: 0,
  },
});
