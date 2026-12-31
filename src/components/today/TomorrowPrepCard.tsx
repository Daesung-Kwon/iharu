import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { IhIcon } from '../icons/IhIcon';
import { UiIcon as MaterialIcons } from '../icons/UiIcon';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import {
  TOMORROW_CARD_EMPHASIS,
  TOMORROW_CARD_EMPHASIS_WIDTH,
  TOMORROW_CARD_HEIGHT,
  TOMORROW_CARD_SURFACE,
} from '../../utils/tomorrowCardLayout';

type Props = {
  title: string;
  subtitle?: string | null;
  emphasized?: boolean;
  onPress: () => void;
};

function TomorrowPrepCard({
  title,
  subtitle,
  emphasized = false,
  onPress,
}: Props) {
  return (
    <Pressable
      testID="today-tomorrow-prep-card"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={({ pressed }) => [
        styles.card,
        emphasized ? styles.emphasized : styles.normal,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.icon}>
        <MaterialIcons name="nightlight" size={24} color="#0F1419" />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <IhIcon name="ih-chevron" size={20} color="#536471" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: Math.max(TOMORROW_CARD_HEIGHT, MIN_TOUCH_TARGET),
    marginHorizontal: 16,
    alignSelf: 'stretch',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: TOMORROW_CARD_SURFACE,
  },
  normal: {
    borderWidth: 0,
  },
  emphasized: {
    borderWidth: TOMORROW_CARD_EMPHASIS_WIDTH,
    borderColor: TOMORROW_CARD_EMPHASIS,
    paddingHorizontal: 14.5,
    paddingVertical: 14.5,
  },
  pressed: {
    opacity: 0.9,
  },
  icon: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
    color: '#0F1419',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
    color: '#536471',
  },
});

export default memo(TomorrowPrepCard);
