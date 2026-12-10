/**
 * In-app digits. iPad's system number-pad is the symbol keyboard, so PIN,
 * the parent check, and payout amounts use this pad instead.
 * Digits go into the caller's existing state. This component stores nothing.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SoftPopColors } from '../constants/theme';
import { Fonts } from '../constants/fonts';
import { MIN_TOUCH_TARGET } from '../hooks/layoutMetrics';

type Props = {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  disabled?: boolean;
  /** Prefix for stable ids: `${testID}-digit-1`, `${testID}-delete`. */
  testID?: string;
};

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'del'],
] as const;

export default function NumericKeypad({ onDigit, onDelete, disabled = false, testID = 'numeric-keypad' }: Props) {
  const { width, height } = useWindowDimensions();
  const large = Math.min(width, height) >= 700;
  const keyHeight = large ? 64 : Math.max(MIN_TOUCH_TARGET, 52);

  return (
    <View testID={testID} style={styles.pad} accessibilityRole="none">
      {ROWS.map(row => (
        <View key={row.join('-')} style={styles.row}>
          {row.map(key => {
            if (key === '') {
              return <View key="spacer" style={[styles.key, { minHeight: keyHeight }]} importantForAccessibility="no" />;
            }
            const isDelete = key === 'del';
            const label = isDelete ? '지우기' : key;
            return (
              <Pressable
                key={key}
                testID={isDelete ? `${testID}-delete` : `${testID}-digit-${key}`}
                disabled={disabled}
                onPress={() => (isDelete ? onDelete() : onDigit(key))}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled }}
                style={({ pressed }) => [
                  styles.key,
                  { minHeight: keyHeight },
                  isDelete && styles.deleteKey,
                  pressed && !disabled && styles.pressed,
                  disabled && styles.disabled,
                ]}
              >
                <Text style={[styles.label, large && styles.labelLarge]}>{isDelete ? '지우기' : key}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    gap: 8,
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  key: {
    flex: 1,
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 16,
    backgroundColor: SoftPopColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  deleteKey: {
    backgroundColor: SoftPopColors.white,
    borderWidth: 2,
    borderColor: SoftPopColors.background,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    backgroundColor: SoftPopColors.background,
  },
  label: {
    fontFamily: Fonts.jua,
    fontSize: 22,
    lineHeight: 28,
    color: SoftPopColors.text,
  },
  labelLarge: {
    fontSize: 28,
    lineHeight: 34,
  },
});
