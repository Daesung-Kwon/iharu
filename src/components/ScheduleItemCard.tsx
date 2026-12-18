/**
 * ScheduleItemCard 컴포넌트
 * 일정 아이템을 카드 형태로 표시 (Soft Pop 3D - Claymorphism)
 * 초등학생(7-9세)을 위한 귀여운 스티커 카드 디자인
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable } from 'react-native';
import { UiIcon as MaterialIcons } from './icons/UiIcon';
import { ScheduleItem } from '../types';
import ActivityIcon from './ActivityIcon';
import { categoryBarColor, categoryCardSurface, categoryGlyphColor } from '../constants/designTokens';
import { useDesignTheme } from '../contexts/ThemeContext';
import { SoftPopColors } from '../constants/theme';

interface ScheduleItemCardProps {
  scheduleItem: ScheduleItem;
  onRemove?: () => void;
  onPress?: () => void;
  compact?: boolean; // 요약 보기용 컴팩트 모드
}

export default function ScheduleItemCard({ 
  scheduleItem, 
  onRemove, 
  onPress,
  compact = false 
}: ScheduleItemCardProps) {
  const { tokens } = useDesignTheme();
  const activity = scheduleItem.activity;
  if (!activity) return null;

  const barColor = categoryBarColor(activity?.category);
  const [isPressed, setIsPressed] = useState(false);

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    return `${hours}:${minutes}`;
  };

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: categoryCardSurface(tokens),
          borderColor: tokens.border.subtle,
          borderWidth: 1,
        },
        compact && styles.cardCompact,
        pressed && { opacity: 0.92 },
      ]}
      onPress={onPress}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
    >
      <View pointerEvents="none" style={[styles.categoryBar, { backgroundColor: barColor }]} />
      <View style={styles.content}>
        <View style={styles.emojiContainer}>
          <ActivityIcon
            activity={activity}
            size={24}
            flat={tokens.id !== 'kids'}
            color={categoryGlyphColor(activity?.category, tokens)}
          />
        </View>

        {/* Center: Info */}
        <View style={styles.infoContainer}>
          <Text
            style={styles.name}
            numberOfLines={2}
            ellipsizeMode="tail"
            lineBreakStrategyIOS="hangul-word"
          >
            {activity.name}
          </Text>
          <View style={styles.timeContainer}>
            <MaterialIcons 
              name="access-time" 
              size={16} 
              color={SoftPopColors.textSecondary} 
            />
            <Text style={[styles.time, { fontVariant: ['tabular-nums'], fontWeight: '700', color: tokens.text.secondary }]}>
              {formatTime(scheduleItem.startTime)} - {formatTime(scheduleItem.endTime)}
            </Text>
          </View>
        </View>

        {/* Right: Status & Remove */}
        <View style={styles.rightContainer}>
          {scheduleItem.status === 'completed' && (
            <View style={styles.statusBadge} accessible accessibilityLabel="완료">
              <MaterialIcons
                name="check-circle"
                size={16}
                color={SoftPopColors.success}
              />
              <Text style={styles.statusBadgeText} numberOfLines={1}>
                완료
              </Text>
            </View>
          )}
          {onRemove && (
            <Pressable
              style={({ pressed }) => [
                styles.removeButton,
                pressed && styles.removeButtonPressed,
              ]}
              onPress={onRemove}
              accessibilityLabel="일정 제거"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialIcons 
                name="close" 
                size={20} 
                color={SoftPopColors.textSecondary} 
              />
            </Pressable>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    backgroundColor: SoftPopColors.white,
    borderWidth: 1,
    borderColor: SoftPopColors.white,
    overflow: 'hidden',
    shadowOpacity: 0,
    elevation: 0,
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
  cardCompact: {
    padding: 20,
  },
  cardPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 4,
    elevation: 0,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emojiContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoContainer: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  name: {
    fontSize: 18,
    fontWeight: '600',
    color: SoftPopColors.text,
    lineHeight: 24,
      },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  time: {
    fontSize: 14,
    color: SoftPopColors.textSecondary,
    lineHeight: 20,
      },
  duration: {
    fontSize: 13,
    color: SoftPopColors.textSecondary,
    lineHeight: 18,
      },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: SoftPopColors.background,
    borderRadius: 12,
    flexShrink: 0,
  },
  statusBadgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: SoftPopColors.success,
  },
  removeButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SoftPopColors.background,
    borderRadius: 20, // rounded-full
    // 3D pressable effect
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0,
    shadowRadius: 3,
    elevation: 0,
  },
  removeButtonPressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 2,
    elevation: 0,
  },
});


