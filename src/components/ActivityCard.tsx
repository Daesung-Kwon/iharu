/**
 * Activity tab card. One flat surface, a 4px category bar, and a monochrome
 * (or kids-tinted) ih-* glyph. No nested tile and no card shadow.
 */

import React from 'react';
import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import { Activity } from '../types';
import { UiIcon } from './icons/UiIcon';
import { IhIcon } from './icons/IhIcon';
import { resolveActivityIcon } from '../constants/activityIcons';
import { activityCardFill, activityIconColor, activityMarker } from '../constants/designTokens';
import { useDesignTheme } from '../contexts/ThemeContext';
import { SoftPopColors } from '../constants/theme';
import { ACTIVITY_CARD_MIN_WIDTH } from '../hooks/layoutMetrics';

export const ACTIVITY_CARD_RADIUS = 16;
export const ACTIVITY_CARD_GLYPH = 24;
export const ACTIVITY_CARD_MIN_HEIGHT = 120;

const systemFont = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

interface ActivityCardProps {
  activity: Activity;
  onEdit: () => void;
  onDelete?: () => void;
  width?: number;
}

export default function ActivityCard({ activity, onEdit, onDelete, width }: ActivityCardProps) {
  const { tokens } = useDesignTheme();
  const marker = activityMarker(activity.category, tokens);
  const icon = resolveActivityIcon(activity.emojiKey).icon;
  const cardWidth = width !== undefined ? Math.max(width, ACTIVITY_CARD_MIN_WIDTH) : undefined;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: activityCardFill(activity.category, tokens),
          borderColor: tokens.border.subtle,
        },
        cardWidth !== undefined && { width: cardWidth },
        pressed && styles.cardPressed,
      ]}
      onPress={onEdit}
      onLongPress={onDelete}
      delayLongPress={500}
      accessibilityRole="button"
      accessibilityLabel={`${activity.name}, ${activity.durationMinutes}분`}
      accessibilityHint="눌러서 수정"
    >
      <View style={[styles.bar, { backgroundColor: marker.ink }]} />
      <IhIcon name={icon} size={ACTIVITY_CARD_GLYPH} color={activityIconColor(activity.category, tokens)} />

      <View style={styles.info}>
        <Text
          style={[styles.name, { color: tokens.text.primary }]}
          numberOfLines={2}
          lineBreakStrategyIOS="hangul-word"
        >
          {activity.name}
        </Text>
        <View style={styles.duration}>
          <UiIcon name="time-outline" size={16} color={tokens.text.secondary} />
          <Text style={[styles.durationText, { color: tokens.text.secondary }]}>{activity.durationMinutes}분</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 180,
    minHeight: ACTIVITY_CARD_MIN_HEIGHT,
    borderRadius: ACTIVITY_CARD_RADIUS,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: SoftPopColors.white,
    alignItems: 'flex-start',
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0,
    elevation: 0,
  },
  bar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 4,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  cardPressed: {
    opacity: 0.92,
  },
  info: {
    marginTop: 12,
    alignSelf: 'stretch',
  },
  name: {
    fontFamily: systemFont,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
  },
  duration: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  durationText: {
    fontFamily: systemFont,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
