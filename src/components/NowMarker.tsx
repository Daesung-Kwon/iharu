/**
 * Current-time marker: gutter pill, axis dot, hairline.
 * No floating "지금" label. The row sits between cards so it does not cover a delete control.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useDesignTheme } from '../contexts/ThemeContext';

function formatClock(totalMinutes: number): string {
  const minutes = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function NowMarker({ minutes }: { minutes: number }) {
  const { tokens } = useDesignTheme();
  const label = formatClock(minutes);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.row}
    >
      <View style={[styles.pill, { backgroundColor: tokens.text.primary }]}>
        <Text style={[styles.pillText, { color: tokens.text.inverse }]}>{label}</Text>
      </View>
      <View style={[styles.dot, { backgroundColor: tokens.text.primary }]} />
      <View style={[styles.hair, { backgroundColor: tokens.text.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 24,
    marginBottom: 12,
  },
  pill: {
    minWidth: 52,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pillText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
  },
  hair: {
    flex: 1,
    height: 1.5,
    marginLeft: 4,
    marginRight: 48,
  },
});
