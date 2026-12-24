import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useDesignTheme } from '../contexts/ThemeContext';

type SettingsOptionChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
};

/** Shared settings chip for 알림 미리 받기 and 용돈. Selected: surface fill, 2pt ink outline, bold ink text. */
export default function SettingsOptionChip({ label, selected, onPress, accessibilityLabel }: SettingsOptionChipProps) {
  const { tokens } = useDesignTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: tokens.bg.surface, borderWidth: 2, borderColor: '#0F1419' }
          : { backgroundColor: tokens.bg.canvas, borderWidth: 1, borderColor: tokens.border.subtle },
      ]}
    >
      <Text style={[styles.text, selected ? styles.textOn : styles.textOff, { color: tokens.text.primary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  text: {
    fontSize: 16,
  },
  textOn: {
    fontWeight: '700',
  },
  textOff: {
    fontWeight: '500',
  },
});
